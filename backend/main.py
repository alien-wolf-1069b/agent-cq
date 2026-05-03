"""
FastAPI application for the Construction Document Intelligence System.

Exposes the REST API consumed by the React frontend:
  POST   /documents/upload                     — upload one or more PDFs
  GET    /documents                            — list all documents
  DELETE /documents/{document_id}              — delete a document
  POST   /query                                — RAG query
  GET    /documents/{document_id}/pages/{page} — render a PDF page as PNG
  GET    /health                               — health check
"""

from __future__ import annotations

import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import AsyncGenerator

import chromadb
import fitz  # PyMuPDF
import ollama
from fastapi import BackgroundTasks, FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from config import settings
from document_registry import (
    create_document,
    delete_document,
    get_all_documents,
    get_document,
    init_db,
    update_page_count,
    update_status,
)
from indexer import index_document
from models import (
    DeleteResponse,
    DocumentListResponse,
    DocumentRecord,
    DocumentStatus,
    QueryRequest,
    QueryResponse,
    UploadResponse,
)
from pdf_processor import extract_pdf
from rag_agent import RAGDependencies, run_query
from validators import validate_upload


# ---------------------------------------------------------------------------
# Lifespan — startup / shutdown
# ---------------------------------------------------------------------------


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Initialise shared resources on startup and clean up on shutdown."""
    # Ensure storage directories exist
    Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)
    Path(settings.chroma_persist_dir).mkdir(parents=True, exist_ok=True)

    # ChromaDB persistent client + collection
    chroma_client = chromadb.PersistentClient(path=settings.chroma_persist_dir)
    collection = chroma_client.get_or_create_collection(
        "construction_docs",
        metadata={"hnsw:space": "cosine"},
    )

    # SQLite document registry
    await init_db(settings.db_path)

    # Ollama async client
    ollama_client = ollama.AsyncClient(host=settings.ollama_base_url)

    # Store in app state for use by endpoint handlers
    app.state.chroma_collection = collection
    app.state.ollama_client = ollama_client
    app.state.db_path = settings.db_path

    yield
    # Nothing to explicitly clean up for these resources


# ---------------------------------------------------------------------------
# App instance
# ---------------------------------------------------------------------------

app = FastAPI(title="Construction Document Intelligence System", lifespan=lifespan)

# CORS — allow the React dev servers
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Task 9.1 — Health check
# ---------------------------------------------------------------------------


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


# ---------------------------------------------------------------------------
# Task 9.2 — POST /documents/upload
# ---------------------------------------------------------------------------


async def _run_pipeline(
    file_path: Path,
    document_id: str,
    db_path: str,
    chroma_collection: object,
    ollama_client: ollama.AsyncClient,
    vision_model: str,
    embed_model: str,
) -> None:
    """Background task: extract → index → update status."""
    try:
        await update_status(db_path, document_id, DocumentStatus.PROCESSING)

        extraction_result = extract_pdf(file_path, document_id)

        await update_page_count(db_path, document_id, extraction_result.page_count)

        await index_document(
            extraction_result,
            chroma_collection,
            ollama_client,
            vision_model,
            embed_model,
        )

        await update_status(db_path, document_id, DocumentStatus.INDEXED)

    except Exception as exc:  # noqa: BLE001
        await update_status(
            db_path,
            document_id,
            DocumentStatus.FAILED,
            failure_reason=str(exc),
        )


@app.post("/documents/upload", response_model=list[UploadResponse])
async def upload_documents(
    files: list[UploadFile],
    background_tasks: BackgroundTasks,
) -> list[UploadResponse]:
    responses: list[UploadResponse] = []

    for file in files:
        content = await file.read()
        validate_upload(file.filename or "", len(content))

        document_id = str(uuid.uuid4())
        file_path = Path(settings.upload_dir) / f"{document_id}.pdf"

        # Persist the uploaded bytes to disk
        file_path.write_bytes(content)

        # Create registry record with UPLOADING status
        record = DocumentRecord(
            document_id=document_id,
            filename=file.filename or file_path.name,
            file_path=str(file_path),
            status=DocumentStatus.UPLOADING,
            upload_timestamp=datetime.now(tz=timezone.utc),
        )
        await create_document(settings.db_path, record)

        # Schedule the processing pipeline as a background task
        background_tasks.add_task(
            _run_pipeline,
            file_path,
            document_id,
            app.state.db_path,
            app.state.chroma_collection,
            app.state.ollama_client,
            settings.ollama_llm_model,
            settings.ollama_embed_model,
        )

        responses.append(
            UploadResponse(document_id=document_id, filename=record.filename)
        )

    return responses


# ---------------------------------------------------------------------------
# Task 9.3 — GET /documents
# ---------------------------------------------------------------------------


@app.get("/documents", response_model=DocumentListResponse)
async def list_documents() -> DocumentListResponse:
    documents = await get_all_documents(settings.db_path)
    return DocumentListResponse(documents=documents)


# ---------------------------------------------------------------------------
# Task 9.4 — DELETE /documents/{document_id}
# ---------------------------------------------------------------------------


@app.delete("/documents/{document_id}", response_model=DeleteResponse)
async def delete_document_endpoint(document_id: str) -> DeleteResponse:
    record = await get_document(settings.db_path, document_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Document not found")

    # Remove chunks from ChromaDB; return 500 on failure (do not touch registry)
    try:
        app.state.chroma_collection.delete(where={"document_id": document_id})
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=500,
            detail=f"Failed to delete document chunks from vector store: {exc}",
        ) from exc

    # Remove the PDF file if it still exists
    pdf_path = Path(record.file_path)
    if pdf_path.exists():
        pdf_path.unlink()

    # Remove the registry record
    await delete_document(settings.db_path, document_id)

    return DeleteResponse(deleted=True, document_id=document_id)


# ---------------------------------------------------------------------------
# Task 9.5 — POST /query
# ---------------------------------------------------------------------------


@app.post("/query", response_model=QueryResponse)
async def query_endpoint(request: QueryRequest) -> QueryResponse:
    deps = RAGDependencies(
        chroma_collection=app.state.chroma_collection,
        ollama_client=app.state.ollama_client,
        llm_model=settings.ollama_llm_model,
        embed_model=settings.ollama_embed_model,
        top_k=request.top_k,
    )

    try:
        return await run_query(request.query, deps)
    except ollama.ResponseError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Ollama service error: {exc.error}",
        ) from exc
    except Exception as exc:
        error_str = str(exc).lower()
        if "chroma" in error_str or "collection" in error_str:
            raise HTTPException(status_code=500, detail="Vector store error") from exc
        raise HTTPException(
            status_code=500,
            detail=f"Internal server error: {exc}",
        ) from exc


# ---------------------------------------------------------------------------
# Task 9.6 — GET /documents/{document_id}/pages/{page_number}
# ---------------------------------------------------------------------------


@app.get("/documents/{document_id}/pages/{page_number}")
async def get_page_image(document_id: str, page_number: int) -> Response:
    record = await get_document(settings.db_path, document_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Document not found")

    pdf_path = Path(record.file_path)
    if not pdf_path.exists():
        raise HTTPException(status_code=404, detail="PDF file not found on disk")

    try:
        doc = fitz.open(str(pdf_path))
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Failed to open PDF: {exc}"
        ) from exc

    try:
        # page_number is 1-indexed
        if page_number < 1 or page_number > len(doc):
            raise HTTPException(
                status_code=404,
                detail=f"Page {page_number} is out of range (document has {len(doc)} pages)",
            )

        page = doc[page_number - 1]
        png_bytes: bytes = page.get_pixmap(dpi=150).tobytes("png")
    finally:
        doc.close()

    return Response(content=png_bytes, media_type="image/png")
