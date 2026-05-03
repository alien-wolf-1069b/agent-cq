"""
Document Registry — SQLite-backed persistence for document metadata and status.

Uses aiosqlite for async database access. All functions accept a `db_path`
parameter so callers can control which database file is used (useful for
testing with temporary databases).
"""

from __future__ import annotations

from datetime import datetime

import aiosqlite

from models import DocumentRecord, DocumentStatus

# ---------------------------------------------------------------------------
# Schema
# ---------------------------------------------------------------------------

_CREATE_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS documents (
    document_id      TEXT PRIMARY KEY,
    filename         TEXT NOT NULL,
    file_path        TEXT NOT NULL,
    status           TEXT NOT NULL,
    failure_reason   TEXT,
    upload_timestamp TEXT NOT NULL,
    page_count       INTEGER
)
"""


# ---------------------------------------------------------------------------
# Initialisation
# ---------------------------------------------------------------------------


async def init_db(db_path: str) -> None:
    """Create the documents table if it does not already exist."""
    async with aiosqlite.connect(db_path) as db:
        await db.execute(_CREATE_TABLE_SQL)
        await db.commit()


# ---------------------------------------------------------------------------
# CRUD helpers
# ---------------------------------------------------------------------------


async def create_document(db_path: str, record: DocumentRecord) -> None:
    """Insert a new document record into the registry."""
    async with aiosqlite.connect(db_path) as db:
        await db.execute(
            """
            INSERT INTO documents
                (document_id, filename, file_path, status, failure_reason,
                 upload_timestamp, page_count)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record.document_id,
                record.filename,
                record.file_path,
                record.status.value,
                record.failure_reason,
                record.upload_timestamp.isoformat(),
                record.page_count,
            ),
        )
        await db.commit()


async def update_status(
    db_path: str,
    document_id: str,
    status: DocumentStatus,
    failure_reason: str | None = None,
) -> None:
    """Update the status (and optional failure reason) of an existing document."""
    async with aiosqlite.connect(db_path) as db:
        await db.execute(
            """
            UPDATE documents
            SET status = ?, failure_reason = ?
            WHERE document_id = ?
            """,
            (status.value, failure_reason, document_id),
        )
        await db.commit()


async def get_all_documents(db_path: str) -> list[DocumentRecord]:
    """Return all document records ordered by upload timestamp descending."""
    async with aiosqlite.connect(db_path) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT * FROM documents ORDER BY upload_timestamp DESC"
        ) as cursor:
            rows = await cursor.fetchall()
    return [_row_to_record(row) for row in rows]


async def get_document(db_path: str, document_id: str) -> DocumentRecord | None:
    """Return a single document record by ID, or None if not found."""
    async with aiosqlite.connect(db_path) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT * FROM documents WHERE document_id = ?", (document_id,)
        ) as cursor:
            row = await cursor.fetchone()
    if row is None:
        return None
    return _row_to_record(row)


async def delete_document(db_path: str, document_id: str) -> None:
    """Delete a document record by ID."""
    async with aiosqlite.connect(db_path) as db:
        await db.execute(
            "DELETE FROM documents WHERE document_id = ?", (document_id,)
        )
        await db.commit()


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------


def _row_to_record(row: aiosqlite.Row) -> DocumentRecord:
    """Convert a raw SQLite row to a DocumentRecord."""
    return DocumentRecord(
        document_id=row["document_id"],
        filename=row["filename"],
        file_path=row["file_path"],
        status=DocumentStatus(row["status"]),
        failure_reason=row["failure_reason"],
        upload_timestamp=datetime.fromisoformat(row["upload_timestamp"]),
        page_count=row["page_count"],
    )


async def update_page_count(db_path: str, document_id: str, page_count: int) -> None:
    """Update the page_count for an existing document record."""
    async with aiosqlite.connect(db_path) as db:
        await db.execute(
            "UPDATE documents SET page_count = ? WHERE document_id = ?",
            (page_count, document_id),
        )
        await db.commit()
