"""
Indexer for the Construction Document Intelligence System.

Responsibilities:
- Chunk extracted text blocks into ~512-token segments (character-based approximation)
- Describe image chunks via llava (Ollama multimodal model)
- Embed all chunks using nomic-embed-text (Ollama embedding model)
- Store chunks in ChromaDB with metadata
- Re-index support: delete existing chunks for a document before inserting new ones
"""

from __future__ import annotations

import base64
import uuid
from typing import Any

import ollama

from models import Chunk, ExtractionResult, ExtractedTextBlock

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

# 1 token ≈ 4 characters  →  512 tokens ≈ 2048 characters
MAX_CHUNK_CHARS = 2048

IMAGE_DESCRIPTION_PROMPT = (
    "You are an expert construction document analyst. "
    "Describe all construction-domain details visible in this image, "
    "including dimensions, labels, symbols, annotations, materials, and "
    "spatial relationships. Be precise and comprehensive."
)


# ---------------------------------------------------------------------------
# Task 5.1 — Text chunking
# ---------------------------------------------------------------------------


def chunk_text_blocks(
    text_blocks: list[ExtractedTextBlock],
    document_id: str,
    document_name: str,
) -> list[Chunk]:
    """
    Group adjacent text blocks on the same page into chunks of approximately
    512 tokens (≈ 2048 characters).  Page boundaries are never crossed.

    Returns a list of Chunk objects with embedding=[] (filled later).
    """
    chunks: list[Chunk] = []

    # Group blocks by page number, preserving order
    pages: dict[int, list[ExtractedTextBlock]] = {}
    for block in text_blocks:
        pages.setdefault(block.page_number, []).append(block)

    for page_number in sorted(pages.keys()):
        page_blocks = pages[page_number]

        current_texts: list[str] = []
        current_chars = 0

        for block in page_blocks:
            block_text = block.text
            block_chars = len(block_text)

            # If adding this block would exceed the limit AND we already have
            # content, flush the current chunk first.
            if current_chars + block_chars > MAX_CHUNK_CHARS and current_texts:
                chunks.append(
                    Chunk(
                        chunk_id=str(uuid.uuid4()),
                        document_id=document_id,
                        document_name=document_name,
                        page_number=page_number,
                        content_type="text",
                        text_content="\n".join(current_texts),
                        image_bytes=None,
                        embedding=[],
                    )
                )
                current_texts = []
                current_chars = 0

            current_texts.append(block_text)
            current_chars += block_chars

        # Flush any remaining text for this page
        if current_texts:
            chunks.append(
                Chunk(
                    chunk_id=str(uuid.uuid4()),
                    document_id=document_id,
                    document_name=document_name,
                    page_number=page_number,
                    content_type="text",
                    text_content="\n".join(current_texts),
                    image_bytes=None,
                    embedding=[],
                )
            )

    return chunks


# ---------------------------------------------------------------------------
# Task 5.3 — Image description and embedding helpers (Ollama)
# ---------------------------------------------------------------------------


async def describe_image(
    image_bytes: bytes,
    ollama_client: ollama.AsyncClient,
    vision_model: str,
) -> str:
    """
    Call the Ollama vision model (llava) with the image bytes and return a
    construction-domain textual description.
    """
    b64_image = base64.b64encode(image_bytes).decode("utf-8")

    response = await ollama_client.chat(
        model=vision_model,
        messages=[
            {
                "role": "user",
                "content": IMAGE_DESCRIPTION_PROMPT,
                "images": [b64_image],
            }
        ],
    )
    return response.message.content or ""


async def embed_text(
    text: str,
    ollama_client: ollama.AsyncClient,
    embed_model: str,
) -> list[float]:
    """
    Embed *text* using the Ollama embedding model (nomic-embed-text) and
    return the embedding vector.
    """
    response = await ollama_client.embeddings(model=embed_model, prompt=text)
    return response.embedding


# ---------------------------------------------------------------------------
# Task 5.3 + 5.5 — Main indexing function
# ---------------------------------------------------------------------------


async def index_document(
    extraction_result: ExtractionResult,
    chroma_collection: Any,
    ollama_client: ollama.AsyncClient,
    vision_model: str,
    embed_model: str,
) -> None:
    """
    Chunk, embed, and store all content from *extraction_result* into
    *chroma_collection*.

    Re-indexing (Task 5.5): any existing chunks for the same document_id are
    deleted before new chunks are inserted.
    """
    document_id = extraction_result.document_id
    document_name = extraction_result.filename

    # ------------------------------------------------------------------
    # Task 5.5 — Delete existing chunks for this document (re-indexing)
    # ------------------------------------------------------------------
    existing = chroma_collection.get(where={"document_id": document_id})
    if existing and existing.get("ids"):
        chroma_collection.delete(where={"document_id": document_id})

    # ------------------------------------------------------------------
    # Build all chunks
    # ------------------------------------------------------------------
    chunks: list[Chunk] = []

    # 1. Text chunks
    text_chunks = chunk_text_blocks(
        extraction_result.text_blocks,
        document_id=document_id,
        document_name=document_name,
    )
    chunks.extend(text_chunks)

    # 2. Image chunks — describe via llava, then embed the description
    for image in extraction_result.images:
        description = await describe_image(image.image_bytes, ollama_client, vision_model)
        image_chunk = Chunk(
            chunk_id=str(uuid.uuid4()),
            document_id=document_id,
            document_name=document_name,
            page_number=image.page_number,
            content_type="image",
            text_content=description,
            image_bytes=image.image_bytes,
            embedding=[],
        )
        chunks.append(image_chunk)

    # ------------------------------------------------------------------
    # Embed all chunks using nomic-embed-text
    # ------------------------------------------------------------------
    for chunk in chunks:
        if chunk.text_content:
            chunk.embedding = await embed_text(chunk.text_content, ollama_client, embed_model)

    # ------------------------------------------------------------------
    # Store in ChromaDB
    # ------------------------------------------------------------------
    if not chunks:
        return

    chroma_collection.add(
        ids=[chunk.chunk_id for chunk in chunks],
        embeddings=[chunk.embedding for chunk in chunks],
        documents=[chunk.text_content or "" for chunk in chunks],
        metadatas=[
            {
                "document_id": chunk.document_id,
                "document_name": chunk.document_name,
                "page_number": chunk.page_number,
                "content_type": chunk.content_type,
            }
            for chunk in chunks
        ],
    )
