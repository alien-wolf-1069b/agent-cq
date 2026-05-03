# ── Backend Dockerfile ────────────────────────────────────────────────────
# Multi-stage build: install deps with Poetry, then run a lean production image
# ──────────────────────────────────────────────────────────────────────────

# Stage 1 — dependency installation
FROM python:3.11-slim AS builder

# Install Poetry
ENV POETRY_VERSION=1.8.3 \
    POETRY_HOME=/opt/poetry \
    POETRY_VIRTUALENVS_IN_PROJECT=true \
    POETRY_NO_INTERACTION=1

RUN pip install --no-cache-dir "poetry==${POETRY_VERSION}" \
    && mkdir -p /opt/poetry/bin \
    && ln -s $(which poetry) /opt/poetry/bin/poetry

WORKDIR /app

# Copy only dependency files first for better layer caching
COPY pyproject.toml ./

# Install production dependencies only (no dev group)
RUN /opt/poetry/bin/poetry install --only main --no-root

# ──────────────────────────────────────────────────────────────────────────
# Stage 2 — runtime image
FROM python:3.11-slim AS runtime

WORKDIR /app

# Copy the virtualenv from the builder stage
COPY --from=builder /app/.venv /app/.venv

# Copy application source
COPY . .

# Ensure the virtualenv binaries are on PATH
ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

# Create data directories
RUN mkdir -p data/uploads data/chroma

# Expose the FastAPI port
EXPOSE 8000

# Run the server
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
