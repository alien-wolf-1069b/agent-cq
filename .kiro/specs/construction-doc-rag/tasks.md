# Implementation Plan: Construction Document Intelligence System

## Overview

Implement a full-stack RAG application for construction documents. The backend is a Python/FastAPI service with PyMuPDF extraction, ChromaDB vector storage, and a PydanticAI agent backed by GPT-4o. The frontend is a React/TypeScript SPA with a professional black-and-white design. Tasks are ordered so each step integrates into the previous one — no orphaned code.

## Tasks

- [x] 1. Project scaffolding and shared configuration
  - Create `backend/` directory with `pyproject.toml` (or `requirements.txt`) listing: `fastapi`, `uvicorn`, `pydantic`, `pydanticai`, `pymupdf`, `chromadb`, `aiosqlite`, `openai`, `hypothesis`, `pytest`, `pytest-asyncio`, `httpx`
  - Create `frontend/` directory with `package.json` via `npm create vite@latest` (React + TypeScript template); add `react-testing-library`, `vitest`
  - Create `backend/.env.example` with `OPENAI_API_KEY=`, `CHROMA_PERSIST_DIR=./data/chroma`, `UPLOAD_DIR=./data/uploads`
  - Create `backend/config.py` using `pydantic-settings` to load env vars into a typed `Settings` model
  - Create `data/uploads/` and `data/chroma/` placeholder directories (`.gitkeep`)
  - _Requirements: 1.1, 3.3, 7.1_

- [x] 2. Pydantic data models
  - [x] 2.1 Implement all shared backend Pydantic v2 models in `backend/models.py`
    - `ExtractedTextBlock`, `ExtractedImage`, `ExtractionResult`
    - `Chunk`, `DocumentStatus` enum, `DocumentRecord`
    - `QueryRequest`, `Citation`, `QueryResponse`
    - `UploadResponse`, `DocumentListResponse`, `DeleteResponse`
    - _Requirements: 1.1, 2.3, 3.3, 5.1, 5.2_

  - [ ]* 2.2 Write property test for chunk metadata completeness (Property 5)
    - **Property 5: Chunk metadata completeness**
    - Use `hypothesis.strategies` to generate arbitrary `ExtractionResult` objects (random page counts, text blocks, images)
    - Assert every `Chunk` produced has non-empty `chunk_id`, non-null `document_id`, `page_number >= 1`, and `content_type` in `{"text", "image"}`
    - Tag: `# Feature: construction-doc-rag, Property 5: Chunk metadata completeness`
    - **Validates: Requirements 3.1, 3.2, 3.3**

- [x] 3. PDF Processor
  - [x] 3.1 Implement `backend/pdf_processor.py`
    - `extract_pdf(file_path: Path, document_id: str) -> ExtractionResult` using `fitz.open()`
    - Extract text blocks via `page.get_text("blocks")` preserving `bbox` and `page_number`
    - Extract embedded images via `page.get_images(full=True)`, decode to PNG bytes
    - For pages with no text and no embedded images, render full page via `page.get_pixmap()` as a PNG image chunk
    - Raise `PDFExtractionError` for corrupt/unreadable files
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.7_

  - [ ]* 3.2 Write unit tests for PDF Processor
    - Test text extraction from a sample PDF fixture (at least one multi-page PDF)
    - Test image extraction from a PDF with embedded images
    - Test image-only page fallback (page rendered as PNG)
    - Test `PDFExtractionError` raised for a corrupt file
    - _Requirements: 2.1, 2.2, 2.5, 2.7_

- [x] 4. Document Registry
  - [x] 4.1 Implement `backend/document_registry.py` using `aiosqlite`
    - On startup, create the SQLite table if it does not exist (`document_id`, `filename`, `file_path`, `status`, `failure_reason`, `upload_timestamp`, `page_count`)
    - Implement `create_document`, `update_status`, `get_all_documents`, `get_document`, `delete_document` as async functions
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

  - [ ]* 4.2 Write unit tests for Document Registry
    - Test create, read, update status, and delete operations using an in-memory SQLite database (`:memory:`)
    - Test that `get_document` returns `None` for unknown IDs
    - _Requirements: 8.1, 8.2, 8.4_

- [x] 5. Indexer
  - [x] 5.1 Implement text chunking logic in `backend/indexer.py`
    - Group adjacent text blocks on the same page into chunks of ≤ 512 tokens (use `tiktoken` or character-based approximation)
    - Respect page boundaries — do not merge blocks across pages
    - Assign a UUID `chunk_id` to each chunk
    - _Requirements: 3.1, 3.3_

  - [ ]* 5.2 Write property test for text chunking preserves all source text (Property 6)
    - **Property 6: Text chunking preserves all source text**
    - Generate arbitrary lists of `ExtractedTextBlock` objects with random text content
    - Assert the union of all produced chunk `text_content` values contains every non-whitespace character from the source blocks
    - Tag: `# Feature: construction-doc-rag, Property 6: Text chunking preserves all source text`
    - **Validates: Requirements 2.1, 3.1**

  - [x] 5.3 Implement embedding and ChromaDB storage in `backend/indexer.py`
    - For text chunks: embed `text_content` using `text-embedding-3-large` via `AsyncOpenAI`
    - For image chunks: call GPT-4o with the image bytes and a construction-domain description prompt; embed the resulting description using `text-embedding-3-large`
    - Store each chunk in the ChromaDB collection with metadata: `document_id`, `document_name`, `page_number`, `content_type`
    - Implement `index_document(extraction_result, chroma_collection, openai_client) -> None`
    - _Requirements: 3.2, 3.3, 3.4, 7.1, 7.2, 7.3, 7.4_

  - [ ]* 5.4 Write property test for chunk round-trip metadata (Property 1)
    - **Property 1: Chunk round-trip preserves source metadata**
    - Generate random `ExtractionResult` objects, index into an in-memory ChromaDB collection (mock OpenAI calls)
    - Query each stored chunk by ID and assert `document_id`, `document_name`, `page_number`, `content_type` match what was stored
    - Tag: `# Feature: construction-doc-rag, Property 1: Chunk round-trip preserves source metadata`
    - **Validates: Requirements 3.3**

  - [x] 5.5 Implement re-indexing (delete-before-insert) in `backend/indexer.py`
    - Before inserting new chunks for a `document_id`, delete all existing chunks with that `document_id` from ChromaDB using a metadata filter
    - _Requirements: 3.7_

  - [ ]* 5.6 Write property test for re-indexing replaces all prior chunks (Property 2)
    - **Property 2: Re-indexing replaces all prior chunks**
    - Index a generated document, record all chunk IDs, re-index the same `document_id` with different content, assert none of the original chunk IDs remain in ChromaDB
    - Tag: `# Feature: construction-doc-rag, Property 2: Re-indexing replaces all prior chunks`
    - **Validates: Requirements 3.7**

- [x] 6. Checkpoint — core pipeline
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. File validation utilities
  - [x] 7.1 Implement `backend/validators.py` with `validate_upload(filename: str, size_bytes: int) -> None`
    - Raise `HTTPException(422)` with message `"Only PDF files are accepted"` if filename does not end with `.pdf`
    - Raise `HTTPException(422)` with message `"File size exceeds the 200 MB limit"` if `size_bytes > 200 * 1024 * 1024`
    - _Requirements: 1.4, 1.5_

  - [ ]* 7.2 Write property test for file type validation (Property 7)
    - **Property 7: File type validation rejects non-PDFs**
    - Generate random filenames that do not end with `.pdf` (use `hypothesis.strategies.text` with `alphabet` excluding `.pdf` suffix)
    - Assert `validate_upload` raises an error for every such filename
    - Tag: `# Feature: construction-doc-rag, Property 7: File type validation rejects non-PDFs`
    - **Validates: Requirements 1.4**

  - [ ]* 7.3 Write property test for file size validation (Property 8)
    - **Property 8: File size validation rejects oversized files**
    - Generate random integers above `200 * 1024 * 1024` bytes
    - Assert `validate_upload` raises an error for every such size (with a valid `.pdf` filename)
    - Tag: `# Feature: construction-doc-rag, Property 8: File size validation rejects oversized files`
    - **Validates: Requirements 1.5**

- [x] 8. RAG Agent
  - [x] 8.1 Implement `backend/rag_agent.py` with the PydanticAI agent
    - Define `RAGDependencies` with `chroma_collection`, `openai_client`, `top_k: int = 5`
    - Define `rag_agent: Agent[RAGDependencies, QueryResponse]` with `result_type=QueryResponse`
    - Write the system prompt: answer only from retrieved chunks, cite every chunk used, return "No relevant information found in the indexed documents" with empty citations when no chunks are retrieved
    - _Requirements: 4.1, 4.4, 4.5, 5.1, 5.6, 7.5_

  - [x] 8.2 Implement the `retrieve_chunks` tool inside `rag_agent.py`
    - Embed the query using `text-embedding-3-large`
    - Query ChromaDB for top-K chunks by cosine similarity
    - Return the list of `Chunk` objects (text content + image bytes for image chunks)
    - _Requirements: 4.1, 4.2, 4.3_

  - [x] 8.3 Implement citation post-processing in `rag_agent.py`
    - After the agent returns, filter `QueryResponse.citations` to keep only citations whose `chunk_id` is present in the retrieved chunk set
    - Expose as `run_query(query: str, deps: RAGDependencies) -> QueryResponse`
    - _Requirements: 5.1, 5.5, 5.6_

  - [ ]* 8.4 Write property test for citation subset invariant (Property 3)
    - **Property 3: Query citations are a subset of retrieved chunks**
    - Generate random sets of `Chunk` objects and random `Citation` lists (some valid, some fabricated)
    - Assert that after citation post-processing, every citation references a chunk in the input set
    - Tag: `# Feature: construction-doc-rag, Property 3: Query citations are a subset of retrieved chunks`
    - **Validates: Requirements 5.1, 5.6**

  - [ ]* 8.5 Write property test for empty-result queries (Property 4)
    - **Property 4: Empty-result queries return no citations**
    - Mock `retrieve_chunks` to return an empty list for arbitrary query strings
    - Assert `QueryResponse.citations` is empty and `answer` contains the expected "no relevant information" message
    - Tag: `# Feature: construction-doc-rag, Property 4: Empty-result queries return no citations`
    - **Validates: Requirements 4.5, 5.6**

- [x] 9. FastAPI application
  - [x] 9.1 Implement `backend/main.py` with FastAPI app setup
    - Configure CORS to allow the React dev origin
    - Initialize ChromaDB persistent client and collection on startup (`lifespan` context)
    - Initialize `aiosqlite` document registry on startup
    - Wire `Settings` from `config.py`
    - _Requirements: 1.1, 3.3_

  - [x] 9.2 Implement `POST /documents/upload` endpoint
    - Accept `UploadFile` list; call `validate_upload` for each file
    - Save each file to `data/uploads/{document_id}.pdf`
    - Create `DocumentRecord` with status `UPLOADING` in the registry
    - Launch `BackgroundTasks` to run `extract_pdf` → `index_document`, updating status to `PROCESSING` then `INDEXED` (or `FAILED` with reason)
    - Return `UploadResponse` immediately
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 3.4, 3.5, 3.6_

  - [x] 9.3 Implement `GET /documents` endpoint
    - Return `DocumentListResponse` from `get_all_documents()`
    - _Requirements: 8.1, 8.4, 8.5_

  - [x] 9.4 Implement `DELETE /documents/{document_id}` endpoint
    - Retrieve document record; return 404 if not found
    - Delete all ChromaDB chunks for `document_id`; return 500 on ChromaDB failure (do not remove registry record)
    - Call `delete_document` on the registry
    - Return `DeleteResponse`
    - _Requirements: 8.2, 8.3_

  - [x] 9.5 Implement `POST /query` endpoint
    - Validate `QueryRequest.query` is non-empty (422 otherwise)
    - Call `run_query`; return `QueryResponse`
    - Return 503 if OpenAI is unavailable; 500 on ChromaDB failure
    - _Requirements: 4.1, 4.4, 4.5, 5.1, 6.1, 6.2, 6.3, 7.5_

  - [x] 9.6 Implement `GET /documents/{document_id}/pages/{page_number}` endpoint
    - Render the requested page from the stored PDF using `fitz` and return it as a PNG image response
    - Return 404 if document not found
    - _Requirements: 5.4_

  - [ ]* 9.7 Write integration tests for the FastAPI endpoints
    - Use `httpx.AsyncClient` with the FastAPI `TestClient` (or `pytest-asyncio` + ASGI transport)
    - Test upload → processing → indexed status flow with a real PDF fixture and mocked OpenAI
    - Test `DELETE` removes document and returns 404 on second delete
    - Test `POST /query` with mocked RAG agent returns correct `QueryResponse` shape
    - Test file type and size validation returns 422
    - _Requirements: 1.4, 1.5, 3.4, 8.2_

- [x] 10. Checkpoint — backend complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. React frontend — project setup and shared types
  - [x] 11.1 Configure Vite + TypeScript project in `frontend/`
    - Set up `tsconfig.json`, `vite.config.ts` with proxy to `http://localhost:8000` for `/documents` and `/query`
    - Install and configure `vitest` and `@testing-library/react`
    - _Requirements: 6.1_

  - [x] 11.2 Define TypeScript interfaces in `frontend/src/types.ts`
    - `DocumentRecord`, `Citation`, `QueryResult`, `QueryHistoryEntry` matching the backend API shapes
    - _Requirements: 5.2, 8.1_

  - [x] 11.3 Create global CSS in `frontend/src/index.css`
    - Black-and-white palette: background `#ffffff`, text `#111111`, accents `#000000`
    - Monospace font for citations
    - Grayscale status badge styles: light gray (`processing`), dark gray (`indexed`), black (`failed`)
    - _Requirements: 6.3, 8.1_

- [x] 12. React frontend — Upload view
  - [x] 12.1 Implement `frontend/src/api.ts` with typed fetch wrappers
    - `uploadDocuments(files: File[])`, `listDocuments()`, `deleteDocument(id: string)`, `submitQuery(query: string, topK?: number)`, `getPageImage(docId: string, page: number)`
    - _Requirements: 1.1, 4.1, 8.2_

  - [x] 12.2 Implement `FileDropzone` component (`frontend/src/components/FileDropzone.tsx`)
    - Drag-and-drop area + file picker button; accept only `.pdf`
    - Client-side validation: reject non-PDF and files > 200 MB with inline error messages
    - On valid selection, call `uploadDocuments` and emit progress events
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.6_

  - [x] 12.3 Implement `UploadProgressList` component (`frontend/src/components/UploadProgressList.tsx`)
    - Render a progress bar per in-flight upload
    - Show success confirmation with filename on completion; show error with retry button on failure
    - _Requirements: 1.2, 1.3, 1.7_

  - [x] 12.4 Implement `DocumentRow` component (`frontend/src/components/DocumentRow.tsx`)
    - Display filename, status badge, upload timestamp, page count, failure reason (if any), and a delete button
    - Call `deleteDocument` on click; optimistically remove from list
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

  - [x] 12.5 Implement `DocumentList` component (`frontend/src/components/DocumentList.tsx`)
    - Poll `listDocuments()` every 3 seconds while any document has status `uploading` or `processing`
    - Render a `DocumentRow` for each document
    - _Requirements: 8.1, 8.3_

  - [x] 12.6 Assemble `UploadView` (`frontend/src/views/UploadView.tsx`)
    - Compose `FileDropzone`, `UploadProgressList`, and `DocumentList`
    - _Requirements: 1.1, 8.1_

  - [ ]* 12.7 Write component tests for Upload view
    - Test `FileDropzone` renders file validation errors for non-PDF and oversized files
    - Test `DocumentRow` snapshot
    - Test `DocumentList` renders status badges correctly
    - _Requirements: 1.4, 1.5, 8.1_

- [x] 13. React frontend — Query view
  - [x] 13.1 Implement `QueryInput` component (`frontend/src/components/QueryInput.tsx`)
    - Text field + submit button; disable submit while loading
    - _Requirements: 6.1, 6.2, 6.5_

  - [x] 13.2 Implement `CitationBadge` component (`frontend/src/components/CitationBadge.tsx`)
    - Render document name, page number, and content type in monospace style
    - On click, open `PageModal` for the referenced page
    - _Requirements: 5.2, 5.3, 5.4_

  - [x] 13.3 Implement `PageModal` component (`frontend/src/components/PageModal.tsx`)
    - Fetch page image via `getPageImage` and display it in a modal overlay
    - _Requirements: 5.4_

  - [x] 13.4 Implement `QueryResult` component (`frontend/src/components/QueryResult.tsx`)
    - Render `AnswerText` and a `CitationList` of `CitationBadge` items
    - _Requirements: 5.3, 6.3_

  - [x] 13.5 Implement `QueryHistory` component (`frontend/src/components/QueryHistory.tsx`)
    - Maintain an ordered list of `QueryHistoryEntry` items in component state
    - Render each entry as a `QueryResult`; newest entry at top
    - _Requirements: 6.4_

  - [x] 13.6 Assemble `QueryView` (`frontend/src/views/QueryView.tsx`)
    - Compose `QueryInput` and `QueryHistory`
    - On submit: set loading state, call `submitQuery`, append result to history, clear loading state
    - On error: display descriptive error message with resubmit option
    - Also render the indexed document list (read-only) so users know what is queryable
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_

  - [ ]* 13.7 Write component tests for Query view
    - Test `QueryInput` submit button is disabled while loading
    - Test `QueryResult` renders answer text and citation badges with correct document names and page numbers
    - Test `CitationBadge` snapshot
    - _Requirements: 5.3, 6.2, 6.5_

- [x] 14. App shell and navigation
  - Implement `NavBar` component with "Upload" and "Query" navigation links
  - Implement root `App` component that renders `NavBar` and switches between `UploadView` and `QueryView`
  - _Requirements: 6.1, 8.1_

- [x] 15. Final checkpoint — full stack
  - Ensure all backend and frontend tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Checkpoints at tasks 6, 10, and 15 ensure incremental validation
- Property tests (Properties 1–8) validate universal correctness invariants; unit tests validate specific examples and edge cases
- OpenAI API calls should be mocked in all automated tests to avoid live API costs
- The Vite dev server proxy (`/documents`, `/query` → `localhost:8000`) avoids CORS issues during local development
