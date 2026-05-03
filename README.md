# ConstructIQ — Construction Document Intelligence System

An AI-powered platform for uploading construction PDF documents, indexing their content into a RAG knowledge base, and querying that knowledge base to receive accurate, cited answers.

## Architecture

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + TypeScript + Vite, served by Nginx |
| Backend | Python 3.11 / FastAPI + PydanticAI + ChromaDB |
| PDF extraction | PyMuPDF |
| LLM (vision + text) | llava:7b-q4_0 via Ollama |
| Embeddings | nomic-embed-text via Ollama |
| Vector store | ChromaDB (persistent) |
| Document registry | SQLite via aiosqlite |

---

## Quick Start — Docker (recommended)

The easiest way to run the full stack. Docker Compose starts Ollama, pulls the required models, builds and starts the backend and frontend automatically.

### Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine + Compose plugin)
- **5 GB+ free RAM** — the `llava:7b-q4_0` model requires ~3 GB at runtime
- ~5 GB free disk space for model downloads

### 1. Clone and start

```bash
git clone <repo-url>
cd <repo-dir>

docker compose up --build
```

The first run will:
1. Start the Ollama server
2. Pull `llava:7b-q4_0` (~3 GB) and `nomic-embed-text` (~270 MB) — cached in a Docker volume after first run
3. Build and start the backend and frontend

> **Low RAM?** If you have less than 5 GB free, close other applications before starting.

### 2. Open the app

| Service | URL |
|---------|-----|
| **App (frontend)** | http://localhost |
| **API docs** | http://127.0.0.1:8000/docs |
| **Ollama** | http://localhost:11434 |

### 3. Stop

```bash
docker compose down
```

Uploaded PDFs, ChromaDB index, and SQLite registry are persisted in Docker volumes and survive restarts. To wipe everything:

```bash
docker compose down -v
```

### GPU support (NVIDIA)

Uncomment the `deploy` block in `docker-compose.yml` under the `ollama` service for significantly faster inference:

```yaml
deploy:
  resources:
    reservations:
      devices:
        - driver: nvidia
          count: all
          capabilities: [gpu]
```

You also need the [NVIDIA Container Toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/install-guide.html) installed.

---

## Local Development (without Docker)

Run the backend and frontend directly on your machine for hot-reload during development.

### Prerequisites

- Python 3.11+
- Node.js 20+
- [Poetry](https://python-poetry.org/docs/#installation)
- [Ollama](https://ollama.com/download) installed and running locally

### 1. Pull Ollama models

```bash
ollama pull llava:7b-q4_0
ollama pull nomic-embed-text
```

> The full `llava` model (~4.3 GB) may exceed available RAM on most laptops. `llava:7b-q4_0` (~3 GB) is the recommended alternative.

### 2. Start the backend

```bash
cd backend

# Install all dependencies (including dev tools)
poetry install

# Copy environment config
cp .env.example .env
# Edit .env if Ollama is running on a non-default URL or port

# Start the API server with hot reload
poetry run uvicorn main:app --reload --port 8000
```

API available at http://localhost:8000  
Interactive docs at http://localhost:8000/docs

### 3. Start the frontend

Open a second terminal:

```bash
cd frontend

npm install
npm run dev
```

App available at http://localhost:5173

Vite automatically proxies `/documents` and `/query` requests to `http://localhost:8000`, so no CORS configuration is needed.

---

## Testing

### Backend tests

```bash
cd backend

# Install dependencies (includes pytest and hypothesis)
poetry install

# Run all tests
poetry run pytest -v

# Run a specific test file
poetry run pytest tests/test_validators.py -v

# Run with short traceback summary
poetry run pytest --tb=short -q
```

### Frontend tests

```bash
cd frontend

# Run all tests once (CI mode)
npm test

# Run in watch mode during development
npm run test:watch
```

### Running tests inside Docker

If the stack is already running via Docker Compose:

```bash
# Run all backend tests
docker compose exec backend python -m pytest -v

# Run a specific test file
docker compose exec backend python -m pytest tests/test_validators.py -v
```

### Manual end-to-end test

Once the app is running (Docker or local dev):

1. **Open the app** at http://localhost (Docker) or http://localhost:5173 (local dev)
2. **Upload a PDF** — go to the Documents tab, drag and drop a construction PDF. The status should progress: `uploading` → `processing` → `indexed`
3. **Query the document** — switch to the Query tab and ask a question, for example:
   - *"What are the room dimensions on page 2?"*
   - *"What brand of sink is specified?"*
   - *"What is the pipe length in the toilet?"*
4. **Verify citations** — the answer should include citation badges. Click a badge to view the source PDF page in a modal.

### API smoke test (curl)

```bash
# Health check
curl http://127.0.0.1:8000/health

# List documents
curl http://127.0.0.1:8000/documents

# Upload a PDF
curl -X POST http://127.0.0.1:8000/documents/upload \
  -F "files=@/path/to/your/document.pdf"

# Query
curl -X POST http://127.0.0.1:8000/query \
  -H "Content-Type: application/json" \
  -d '{"query": "What are the room dimensions?", "top_k": 5}'
```

---

## Environment Variables

All variables have sensible defaults. Only override them if your setup differs.

| Variable | Default | Description |
|----------|---------|-------------|
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama server URL (`http://ollama:11434` in Docker) |
| `OLLAMA_LLM_MODEL` | `llava:7b-q4_0` | Multimodal LLM for answering queries and describing images |
| `OLLAMA_EMBED_MODEL` | `nomic-embed-text` | Embedding model for indexing and semantic search |
| `CHROMA_PERSIST_DIR` | `./data/chroma` | ChromaDB persistence directory |
| `UPLOAD_DIR` | `./data/uploads` | Directory for uploaded PDFs |
| `DB_PATH` | `./data/registry.db` | SQLite document registry path |

---

## Project Structure

```
.
├── docker-compose.yml
├── backend/
│   ├── Dockerfile
│   ├── pyproject.toml          # Poetry dependency manifest
│   ├── .env.example
│   ├── main.py                 # FastAPI app + endpoints
│   ├── config.py               # Settings (pydantic-settings)
│   ├── models.py               # Pydantic v2 data models
│   ├── pdf_processor.py        # PyMuPDF extraction
│   ├── indexer.py              # Chunking + embedding + ChromaDB
│   ├── rag_agent.py            # PydanticAI RAG agent (llava)
│   ├── document_registry.py    # SQLite CRUD
│   ├── validators.py           # Upload validation
│   └── tests/
└── frontend/
    ├── Dockerfile
    ├── nginx.conf              # Nginx config (proxies API, serves SPA)
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── api.ts
        ├── types.ts
        ├── components/
        └── views/
```

---

## Troubleshooting

**Models are slow to download on first start**  
`llava:7b-q4_0` (~3 GB) and `nomic-embed-text` (~270 MB) are downloaded once and cached in the `ollama_data` Docker volume. Subsequent starts are instant.

**Upload fails with "model requires more system memory"**  
Not enough free RAM. Close other applications to free memory, then retry. If the problem persists, the `llava:7b-q4_0` model in `docker-compose.yml` can be replaced with an even smaller model like `moondream` (~1.7 GB).

**Backend shows `FAILED` status after upload**  
Check backend logs: `docker compose logs backend`. Common causes: Ollama not yet ready (wait for `ollama-pull` to finish), or the PDF is password-protected.

**`ollama-pull` exits with an error**  
Ensure the `ollama` service is healthy first: `docker compose ps`. If Ollama is still starting, re-run `docker compose up ollama-pull`.

**Port 80 already in use**  
Change the frontend port mapping in `docker-compose.yml`:
```yaml
ports:
  - "3000:80"   # use port 3000 instead
```

**Backend dependency errors on rebuild**  
Force a clean rebuild without cache:
```bash
docker compose build --no-cache backend
docker compose up
```
