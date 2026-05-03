"""
Shared Pydantic v2 data models for the Construction Document Intelligence System.

This module defines all data models used across the backend components:
- Extraction models (PDF processor output)
- Indexing models (chunked content with embeddings)
- Document management models (registry records and status)
- Query models (request/response for the RAG agent)
- API response models (FastAPI endpoint responses)
"""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Extraction models
# ---------------------------------------------------------------------------


class ExtractedTextBlock(BaseModel):
    """A single text block extracted from a PDF page."""

    page_number: int
    text: str
    bbox: tuple[float, float, float, float]  # (x0, y0, x1, y1)


class ExtractedImage(BaseModel):
    """An image extracted from a PDF page."""

    page_number: int
    image_index: int  # position on page
    image_bytes: bytes  # PNG-encoded image data
    bbox: tuple[float, float, float, float] | None


class ExtractionResult(BaseModel):
    """The complete result of extracting content from a PDF document."""

    document_id: str
    filename: str
    page_count: int
    text_blocks: list[ExtractedTextBlock]
    images: list[ExtractedImage]


# ---------------------------------------------------------------------------
# Indexing models
# ---------------------------------------------------------------------------


class Chunk(BaseModel):
    """A single indexed chunk of content (text or image) with its embedding."""

    chunk_id: str  # UUID
    document_id: str
    document_name: str
    page_number: int
    content_type: Literal["text", "image"]
    text_content: str | None  # raw text for text chunks; LLM description for image chunks
    image_bytes: bytes | None  # original image bytes for image chunks
    embedding: list[float]  # 3072-dimensional vector


# ---------------------------------------------------------------------------
# Document management models
# ---------------------------------------------------------------------------


class DocumentStatus(str, Enum):
    """Lifecycle status of an uploaded document."""

    UPLOADING = "uploading"
    PROCESSING = "processing"
    INDEXED = "indexed"
    FAILED = "failed"


class DocumentRecord(BaseModel):
    """Metadata and status record for an uploaded document."""

    document_id: str
    filename: str
    file_path: str
    status: DocumentStatus
    failure_reason: str | None = None
    upload_timestamp: datetime
    page_count: int | None = None


# ---------------------------------------------------------------------------
# Query models
# ---------------------------------------------------------------------------


class QueryRequest(BaseModel):
    """A natural-language query submitted by the user."""

    query: str = Field(..., min_length=1)
    top_k: int = 5


class Citation(BaseModel):
    """A reference to a specific chunk used to support an answer."""

    document_name: str
    page_number: int
    content_type: Literal["text", "image"]
    chunk_id: str


class QueryResponse(BaseModel):
    """The RAG agent's answer along with supporting citations."""

    answer: str
    citations: list[Citation]


# ---------------------------------------------------------------------------
# API response models
# ---------------------------------------------------------------------------


class UploadResponse(BaseModel):
    """Response returned immediately after a successful file upload."""

    document_id: str
    filename: str


class DocumentListResponse(BaseModel):
    """Response containing all document records."""

    documents: list[DocumentRecord]


class DeleteResponse(BaseModel):
    """Response confirming deletion of a document."""

    deleted: bool
    document_id: str
