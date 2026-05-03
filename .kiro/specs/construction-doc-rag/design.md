# Design Document

## Construction Document Intelligence System

---

## Overview

The Construction Document Intelligence System is a full-stack web application that enables construction professionals to upload PDF documents, automatically index their content into a vector knowledge base, and query that knowledge base using natural language to receive cited, multimodal answers.

The system is composed of three primary layers:

1. **React Frontend** — a professional black-and-white web UI providing a PDF upload interface, document management panel, and a query/answer interface with citation display.
2. **FastAPI Backend** — a Python REST API that orchestrates file ingestion, PDF processing, indexing, and query handling.
3. **AI Pipeline** — a PydanticAI-powered RAG agent backed by GPT-4o (multimodal LLM), OpenAI `text-embedding-3-large` for embeddings, and ChromaDB as the vector store.

### Key Design Decisions

- **GPT-4o as the Multimodal LLM**: GPT-4o natively accepts both text and image inputs in a single inference call, making it well-suited for construction PDFs that mix floor plans, diagrams, and text annotations. It is accessed via the OpenAI API.
- **OpenAI `text-embedding-3-large` for text embeddings**: Produces high-quality 3072-dimensional embeddings for text chunks. For image chunks, GPT-4o is used to generate a textual description first, which is then embedded — this "describe-then-embed" strategy keeps all vectors in a unified text embedding space, enabling consistent semantic search across content types.
- **ChromaDB as the vector store**: An open-source, embeddable vector database with a simple Python API. It supports persistent local storage and metadata filtering, making it straightforward to associate chunks with source documents and page numbers.
- **PyMuPDF (`fitz`) for PDF extraction**: A high-performance library that extracts text blocks with positional metadata and embedded images from PDFs. It also supports rendering image-only pages as raster images.
- **PydanticAI for the RAG agent**: Provides a structured, type-safe agent framework with tool support. The RAG retrieval step is implemented as a PydanticAI tool, keeping the agent's reasoning loop clean and testable.
- **FastAPI for the backend**: Async-native Python web framework with built-in support for multipart file uploads, background tasks, and OpenAPI documentation.

---

## Architecture

```mermaid
graph TD
    subgraph Frontend ["React Frontend"]
        UI_Upload["Upload UI\n(PDF drag-and-drop, file list)"]
        UI_Query["Query Interface\n(text input, answer display, citations)"]
    end

    subgraph Backend ["FastAPI Backend"]
        API_Upload["POST /documents/upload"]
        API_Docs["GET /documents"]
        API_Delete["DELETE /documents/{id}"]
        API_Query["POST /query"]
        API_Pages["GET /documents/{id}/pages/{page}"]

        PDF_Processor["PDF Processor\n(PyMuPDF)"]
        Indexer["Indexer\n(chunking + embedding)"]
        RAG_Agent["RAG Agent\n(PydanticAI)"]
    end

    subgraph Storage ["Storage"]
        ChromaDB["ChromaDB\n(vector store)"]
        FileStore["File Store\n(uploaded PDFs on disk)"]
        DocRegistry["Document Registry\n(in-memory / SQLite)"]
    end

    subgraph AI ["AI Services (OpenAI)"]
        GPT4o["GPT-4o\n(multimodal LLM)"]
        Embeddings["text-embedding-3-large\n(text embeddings)"]
    end

    UI_Upload -->|multipart/form-data| API_Upload
    UI_Query -->|JSON| API_Query
    UI_Upload -->|poll status| API_Docs
    UI_Upload -->|delete| API_Delete

    API_Upload --> PDF_Processor
    PDF_Processor --> Indexer
    Indexer -->|embed text chunks| Embeddings
    Indexer -->|describe images via LLM| GPT4o
    Indexer -->|store chunks + embeddings| ChromaDB
    Indexer --> FileStore
    Indexer --> DocRegistry

    API_Query --> RAG_Agent
    RAG_Agent -->|semantic search| ChromaDB
    RAG_Agent -->|synthesize answer| GPT4o
    RAG_Agent -->|retrieve image chunks| FileStore

    API_Docs --> DocRegistry
    API_Pages --> FileStore
```

### Request Flow: Upload

1. User selects one or more PDFs in the Upload UI.
2. Frontend sends a `POST /documents/upload` multipart request.
3. Backend saves the file to disk, creates a document record with status `uploading`, and returns the document ID immediately.
4. A background task runs the PDF Processor → Indexer pipeline, updating status to `processing`, then `indexed` (or `failed`).
5. Frontend polls `GET /documents` to reflect status changes.

### Request Flow: Query

1. User types a query in the Query Interface and submits.
2. Frontend sends `POST /query` with the query string.
3. Backend invokes the RAG Agent, which embeds the query, retrieves top-K chunks from ChromaDB, and calls GPT-4o with the retrieved context.
4. The agent returns a structured response containing the answer text and a list of citations.
5. Frontend renders the answer and citations; clicking a citation fetches the relevant page image via `GET /documents/{id}/pages/{page}`.

---

## Components and Interfaces

### 1. PDF Processor (`backend/pdf_processor.py`)

Responsible for extracting text and images from uploaded PDFs using PyMuPDF.

**Interface:**

```python
class ExtractedTextBlock(BaseModel):
    page_number: int          # 1-indexed
    text: str
    bbox: tuple[float, float, float, float]  # (x0, y0, x1, y1)

class ExtractedImage(BaseModel):
    page_number: int          # 1-indexed
    image_index: int          # position on page
    image_bytes: bytes        # PNG-encoded image data
    bbox: tuple[float, float, float, float] | None

class ExtractionResult(BaseModel):
    document_id: str
    filename: str
    page_count: int
    text_blocks: list[ExtractedTextBlock]
    images: list[ExtractedImage]

def extract_pdf(file_path: Path, document_id: str) -> ExtractionResult:
    """Extract all text blocks and images from a PDF file."""
```

**Behavior:**
- Iterates over every page using `fitz.open()`.
- Extracts text blocks via `page.get_text("blocks")`, preserving bounding box and page number.
- Extracts embedded images via `page.get_images(full=True)` and decodes them to PNG bytes.
- For pages with no extractable text and no embedded images, renders the full page as a PNG via `page.get_pixmap()`.
- Raises `PDFExtractionError` for corrupt or unreadable files.

---

### 2. Indexer (`backend/indexer.py`)

Chunks extracted content, generates embeddings, and stores everything in ChromaDB.

**Interface:**

```python
class Chunk(BaseModel):
    chunk_id: str             # UUID
    document_id: str
    document_name: str
    page_number: int
    content_type: Literal["text", "image"]
    text_content: str | None  # raw text for text chunks; LLM description for image chunks
    image_bytes: bytes | None # original image bytes for image chunks
    embedding: list[float]    # 3072-dimensional vector

async def index_document(
    extraction_result: ExtractionResult,
    chroma_collection: chromadb.Collection,
    openai_client: AsyncOpenAI,
) -> None:
    """Chunk, embed, and store all content from an extraction result."""
```

**Chunking Strategy:**
- Text blocks are grouped into chunks of approximately 512 tokens, respecting page boundaries. Adjacent blocks on the same page are merged until the token limit is reached.
- Each image is treated as a single chunk. GPT-4o is called with the image and a prompt asking it to describe all construction-domain details visible (dimensions, labels, symbols, annotations). The resulting description is embedded using `text-embedding-3-large`.
- Each chunk stores metadata: `document_id`, `document_name`, `page_number`, `content_type`.

**Re-indexing:** When a document with an existing `document_id` is re-uploaded, all chunks with that `document_id` are deleted from ChromaDB before new chunks are inserted.

---

### 3. RAG Agent (`backend/rag_agent.py`)

A PydanticAI agent that retrieves relevant chunks and synthesizes cited answers.

**Interface:**

```python
class Citation(BaseModel):
    document_name: str
    page_number: int
    content_type: Literal["text", "image"]
    chunk_id: str

class QueryResponse(BaseModel):
    answer: str
    citations: list[Citation]

class RAGDependencies(BaseModel):
    chroma_collection: Any   # chromadb.Collection
    openai_client: Any       # AsyncOpenAI
    top_k: int = 5

rag_agent: Agent[RAGDependencies, QueryResponse]

async def run_query(
    query: str,
    deps: RAGDependencies,
) -> QueryResponse:
    """Run the RAG agent for a user query."""
```

**Agent Design:**
- The agent is defined with `result_type=QueryResponse`, ensuring structured output.
- A `retrieve_chunks` tool embeds the query using `text-embedding-3-large`, queries ChromaDB for the top-K most similar chunks, and returns them as a list of `Chunk` objects.
- The system prompt instructs the agent to answer only from retrieved chunks, include a citation for every chunk used, and state "no relevant information found" when no chunks are retrieved.
- Image chunks are passed to GPT-4o as base64-encoded images alongside their LLM-generated descriptions.

---

### 4. Document Registry (`backend/document_registry.py`)

Tracks document metadata and indexing status. Uses SQLite via the `aiosqlite` library for persistence across restarts.

**Interface:**

```python
class DocumentStatus(str, Enum):
    UPLOADING = "uploading"
    PROCESSING = "processing"
    INDEXED = "indexed"
    FAILED = "failed"

class DocumentRecord(BaseModel):
    document_id: str
    filename: str
    file_path: str
    status: DocumentStatus
    failure_reason: str | None
    upload_timestamp: datetime
    page_count: int | None

async def create_document(record: DocumentRecord) -> None: ...
async def update_status(document_id: str, status: DocumentStatus, failure_reason: str | None = None) -> None: ...
async def get_all_documents() -> list[DocumentRecord]: ...
async def get_document(document_id: str) -> DocumentRecord | None: ...
async def delete_document(document_id: str) -> None: ...
```

---

### 5. FastAPI Application (`backend/main.py`)

Exposes the REST API consumed by the React frontend.

**Endpoints:**

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/documents/upload` | Upload one or more PDF files |
| `GET` | `/documents` | List all documents with status |
| `DELETE` | `/documents/{document_id}` | Delete a document and its chunks |
| `POST` | `/query` | Submit a query, receive answer + citations |
| `GET` | `/documents/{document_id}/pages/{page_number}` | Retrieve a rendered page image |

**Upload endpoint behavior:**
- Validates file extension (`.pdf`) and size (≤ 200 MB) before accepting.
- Saves file to `data/uploads/{document_id}.pdf`.
- Creates a `DocumentRecord` with status `UPLOADING`.
- Launches a `BackgroundTask` to run the PDF Processor → Indexer pipeline.
- Returns `{ "document_id": "...", "filename": "..." }` immediately.

---

### 6. React Frontend (`frontend/src/`)

A single-page application with two main views accessible via a top navigation bar.

**Component Tree:**

```
App
├── NavBar
├── UploadView
│   ├── FileDropzone          (drag-and-drop + file picker)
│   ├── UploadProgressList    (per-file progress bars)
│   └── DocumentList          (indexed docs with status badges)
│       └── DocumentRow       (filename, status, timestamp, delete button)
└── QueryView
    ├── QueryInput            (text field + submit button)
    ├── QueryHistory          (scrollable list of past Q&A pairs)
    │   └── QueryResult
    │       ├── AnswerText
    │       └── CitationList
    │           └── CitationBadge  (clickable → opens PageModal)
    └── PageModal             (renders the cited PDF page image)
```

**Design:** Professional black-and-white aesthetic. Primary background `#ffffff`, text `#111111`, accents `#000000`. Monospace font for citations. No color except for status badges (grayscale: light gray for processing, dark gray for indexed, black for failed).

---

## Data Models

All data models use Pydantic v2 for validation and serialization.

### Backend Models

```python
# Extraction
class ExtractedTextBlock(BaseModel):
    page_number: int
    text: str
    bbox: tuple[float, float, float, float]

class ExtractedImage(BaseModel):
    page_number: int
    image_index: int
    image_bytes: bytes
    bbox: tuple[float, float, float, float] | None

class ExtractionResult(BaseModel):
    document_id: str
    filename: str
    page_count: int
    text_blocks: list[ExtractedTextBlock]
    images: list[ExtractedImage]

# Indexing
class Chunk(BaseModel):
    chunk_id: str
    document_id: str
    document_name: str
    page_number: int
    content_type: Literal["text", "image"]
    text_content: str | None
    image_bytes: bytes | None
    embedding: list[float]

# Document management
class DocumentStatus(str, Enum):
    UPLOADING = "uploading"
    PROCESSING = "processing"
    INDEXED = "indexed"
    FAILED = "failed"

class DocumentRecord(BaseModel):
    document_id: str
    filename: str
    file_path: str
    status: DocumentStatus
    failure_reason: str | None = None
    upload_timestamp: datetime
    page_count: int | None = None

# Query
class QueryRequest(BaseModel):
    query: str
    top_k: int = 5

class Citation(BaseModel):
    document_name: str
    page_number: int
    content_type: Literal["text", "image"]
    chunk_id: str

class QueryResponse(BaseModel):
    answer: str
    citations: list[Citation]
```

### API Response Models

```python
class UploadResponse(BaseModel):
    document_id: str
    filename: str

class DocumentListResponse(BaseModel):
    documents: list[DocumentRecord]

class DeleteResponse(BaseModel):
    deleted: bool
    document_id: str
```

### Frontend TypeScript Interfaces

```typescript
interface DocumentRecord {
  document_id: string;
  filename: string;
  status: "uploading" | "processing" | "indexed" | "failed";
  failure_reason: string | null;
  upload_timestamp: string;
  page_count: number | null;
}

interface Citation {
  document_name: string;
  page_number: number;
  content_type: "text" | "image";
  chunk_id: string;
}

interface QueryResult {
  answer: string;
  citations: Citation[];
}

interface QueryHistoryEntry {
  query: string;
  result: QueryResult;
  timestamp: string;
}
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Chunk round-trip preserves source metadata

*For any* extracted chunk stored in ChromaDB, querying ChromaDB by that chunk's ID must return metadata with the same `document_id`, `document_name`, `page_number`, and `content_type` as were stored.

**Validates: Requirements 3.3**

---

### Property 2: Re-indexing replaces all prior chunks

*For any* document that has been indexed, if the same document is re-uploaded and re-indexed, then no chunk from the previous indexing run (identified by the old chunk IDs) shall remain in ChromaDB.

**Validates: Requirements 3.7**

---

### Property 3: Query citations are a subset of retrieved chunks

*For any* query and any set of retrieved chunks, every citation in the response must reference a chunk that was present in the retrieved set — the agent must not fabricate citations from documents not in the retrieval context.

**Validates: Requirements 5.1, 5.6**

---

### Property 4: Empty-result queries return no citations

*For any* query for which the semantic search returns zero chunks above the similarity threshold, the response must contain an empty citations list and an answer stating no relevant information was found.

**Validates: Requirements 4.5, 5.6**

---

### Property 5: Chunk metadata completeness

*For any* chunk produced by the Indexer from a valid ExtractionResult, the chunk must have a non-empty `chunk_id`, a non-null `document_id`, a `page_number` ≥ 1, and a `content_type` of either `"text"` or `"image"`.

**Validates: Requirements 3.1, 3.2, 3.3**

---

### Property 6: Text chunking preserves all source text

*For any* ExtractionResult, the concatenation of all text chunks produced by the Indexer must contain every non-whitespace character present in the original extracted text blocks (no text is silently dropped during chunking).

**Validates: Requirements 2.1, 3.1**

---

### Property 7: File type validation rejects non-PDFs

*For any* file whose name does not end with `.pdf`, the upload endpoint must return a 4xx error response and must not create a document record or trigger processing.

**Validates: Requirements 1.4**

---

### Property 8: File size validation rejects oversized files

*For any* file whose size exceeds 200 MB, the upload endpoint must return a 4xx error response and must not create a document record or trigger processing.

**Validates: Requirements 1.5**

---

## Error Handling

### Upload Errors

| Condition | Behavior |
|-----------|----------|
| Non-PDF file extension | Return HTTP 422 with message "Only PDF files are accepted" |
| File exceeds 200 MB | Return HTTP 422 with message "File size exceeds the 200 MB limit" |
| Network/server error during upload | Frontend displays error with retry button |

### PDF Processing Errors

| Condition | Behavior |
|-----------|----------|
| Corrupt or unreadable PDF | `PDFExtractionError` raised; document status set to `FAILED` with reason |
| Page with no text and no images | Page rendered as full-page PNG image chunk |
| PyMuPDF internal error | Caught, logged, document status set to `FAILED` |

### Indexing Errors

| Condition | Behavior |
|-----------|----------|
| Embedding API failure | Logged with document name and chunk ID; document not marked `INDEXED` |
| ChromaDB write failure | Logged; document not marked `INDEXED` |
| Partial indexing failure | Document marked `FAILED`; successfully stored chunks are not rolled back (partial state is acceptable for retry) |

### Query Errors

| Condition | Behavior |
|-----------|----------|
| No relevant chunks found | Agent returns answer "No relevant information found in the indexed documents" with empty citations |
| OpenAI API unavailable | HTTP 503 returned to frontend with message "AI service is currently unavailable" |
| ChromaDB query failure | HTTP 500 returned; error logged |
| Empty query string | HTTP 422 returned with validation error |

### Document Deletion Errors

| Condition | Behavior |
|-----------|----------|
| Document not found | HTTP 404 returned |
| ChromaDB deletion failure | HTTP 500 returned; document record not removed to preserve consistency |

---

## Testing Strategy

### Unit Tests

Unit tests cover pure logic components with no external dependencies:

- **PDF Processor**: Test text block extraction, image extraction, page rendering for image-only pages, and error handling for corrupt files. Use sample PDF fixtures.
- **Chunking logic**: Test that text blocks are correctly merged into chunks respecting the 512-token limit and page boundaries.
- **Chunk metadata validation**: Test that every chunk produced from a valid ExtractionResult satisfies the metadata completeness invariant (Property 5).
- **File validation**: Test that the upload validator correctly accepts `.pdf` files under 200 MB and rejects all other cases (Properties 7 and 8).
- **Citation filtering**: Test that the agent's citation post-processing removes any citations not present in the retrieved chunk set (Property 3).

### Property-Based Tests

Property-based tests use [Hypothesis](https://hypothesis.readthedocs.io/) (Python PBT library), configured to run a minimum of 100 iterations per property.

Each test is tagged with a comment in the format:
`# Feature: construction-doc-rag, Property {N}: {property_text}`

- **Property 1** — Generate random `ExtractionResult` objects, index them into an in-memory ChromaDB collection, then query each chunk by ID and assert metadata equality.
- **Property 2** — Generate a document, index it, generate a second version of the same document, re-index it, and assert no chunk IDs from the first run remain.
- **Property 3** — Generate random query results with a fixed retrieved chunk set, run the citation post-processor, and assert all citations reference chunks in the input set.
- **Property 4** — Generate queries against an empty ChromaDB collection (or with similarity threshold set to reject all results), and assert the response has empty citations and the expected "no results" message.
- **Property 5** — Generate random `ExtractionResult` objects and assert every chunk produced by the Indexer satisfies the metadata invariants.
- **Property 6** — Generate random text-only `ExtractionResult` objects and assert the union of all chunk text content contains all source text.
- **Property 7** — Generate random filenames not ending in `.pdf` and assert the upload validator returns an error.
- **Property 8** — Generate random file sizes above 200 MB and assert the upload validator returns an error.

### Integration Tests

Integration tests verify the end-to-end pipeline with real (or mocked) external services:

- **Upload → Process → Index pipeline**: Upload a real PDF fixture, verify the document reaches `INDEXED` status, and verify ChromaDB contains the expected number of chunks.
- **Query pipeline**: Index a known PDF, submit a query whose answer is present in the document, and verify the response contains the correct answer and a citation pointing to the correct page.
- **Re-indexing**: Index a document, re-upload it, and verify the old chunks are replaced.
- **Deletion**: Index a document, delete it, and verify ChromaDB contains no chunks for that document ID.
- **OpenAI API mocking**: Use `pytest-mock` to mock the OpenAI client for tests that do not require live API calls.

### Frontend Tests

- **Component tests** using React Testing Library: verify that the Upload UI renders file validation errors, that the Query Interface disables the submit button while loading, and that citations are rendered with correct document names and page numbers.
- **Snapshot tests** for the DocumentRow and CitationBadge components.
