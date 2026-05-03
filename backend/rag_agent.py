"""
RAG Agent for the Construction Document Intelligence System.

Uses PydanticAI (v0.0.14) with the Ollama provider to define an agent that:
1. Embeds the user query via nomic-embed-text (Ollama)
2. Retrieves top-K chunks from ChromaDB (retrieve_chunks tool)
3. Synthesises a cited answer using llava (Ollama multimodal)
4. Post-processes citations to ensure they only reference retrieved chunks

Tasks implemented:
  8.1 — RAGDependencies, rag_agent definition, system prompt
  8.2 — retrieve_chunks tool
  8.3 — citation post-processing, run_query entry-point
"""

from __future__ import annotations

from typing import Any

import ollama
from pydantic import BaseModel
from pydantic_ai import Agent
from pydantic_ai.tools import RunContext

from models import Citation, QueryResponse

# ---------------------------------------------------------------------------
# System prompt
# ---------------------------------------------------------------------------

SYSTEM_PROMPT = """\
You are a construction document intelligence assistant. You answer questions \
about construction documents using ONLY the information provided in the \
retrieved document chunks.

Rules:
1. Answer ONLY from the retrieved chunks provided to you.
2. For EVERY piece of information you use, include a citation referencing the \
chunk_id, document name, page number, and content type.
3. If no relevant chunks are retrieved, respond with exactly: \
"No relevant information found in the indexed documents."
4. Do not fabricate or infer information not present in the chunks.
5. Be precise with measurements, dimensions, and specifications.\
"""

# ---------------------------------------------------------------------------
# Task 8.1 — RAGDependencies
# ---------------------------------------------------------------------------


class RAGDependencies(BaseModel):
    """Runtime dependencies injected into the RAG agent."""

    chroma_collection: Any       # chromadb.Collection
    ollama_client: Any           # ollama.AsyncClient
    llm_model: str = "llava"
    embed_model: str = "nomic-embed-text"
    top_k: int = 5

    model_config = {"arbitrary_types_allowed": True}


# ---------------------------------------------------------------------------
# Module-level store for retrieved chunk records, keyed by id(deps).
# Lets retrieve_chunks communicate the retrieved set back to run_query.
# ---------------------------------------------------------------------------

_retrieved_chunks: dict[str, list[dict[str, Any]]] = {}


# ---------------------------------------------------------------------------
# Task 8.1 — Agent definition
# PydanticAI Ollama provider: model string is "ollama:<model_name>"
# We build the model string dynamically in run_query so it respects settings.
# ---------------------------------------------------------------------------

def _make_agent(llm_model: str) -> Agent[RAGDependencies, str]:
    """Create a PydanticAI agent for the given Ollama model name."""
    agent: Agent[RAGDependencies, str] = Agent(
        f"ollama:{llm_model}",
        result_type=str,
        system_prompt=SYSTEM_PROMPT,
        deps_type=RAGDependencies,
    )

    @agent.tool
    async def retrieve_chunks(ctx: RunContext[RAGDependencies], query: str) -> str:
        """
        Embed *query* via nomic-embed-text and retrieve the top-K most similar
        chunks from ChromaDB.  Returns a formatted string for the LLM and
        stores chunk records for citation post-processing.
        """
        # 1. Embed the query using nomic-embed-text
        embed_response = await ctx.deps.ollama_client.embeddings(
            model=ctx.deps.embed_model,
            prompt=query,
        )
        query_embedding: list[float] = embed_response.embedding

        # 2. Query ChromaDB
        results = ctx.deps.chroma_collection.query(
            query_embeddings=[query_embedding],
            n_results=ctx.deps.top_k,
            include=["documents", "metadatas"],
        )

        ids: list[str] = results.get("ids", [[]])[0]
        documents: list[str] = results.get("documents", [[]])[0]
        metadatas: list[dict] = results.get("metadatas", [[]])[0]

        run_key = str(id(ctx.deps))

        if not ids:
            _retrieved_chunks[run_key] = []
            return "No relevant chunks were found in the knowledge base."

        # 3. Build chunk records and store for citation post-processing
        chunk_records: list[dict[str, Any]] = [
            {
                "chunk_id": chunk_id,
                "document_name": meta.get("document_name", ""),
                "page_number": int(meta.get("page_number", 0)),
                "content_type": meta.get("content_type", "text"),
                "text": doc_text,
            }
            for chunk_id, doc_text, meta in zip(ids, documents, metadatas)
        ]
        _retrieved_chunks[run_key] = chunk_records

        # 4. Format for the LLM
        lines = [
            f"[chunk_id={r['chunk_id']}] "
            f"Document: {r['document_name']} | "
            f"Page: {r['page_number']} | "
            f"Type: {r['content_type']}\n"
            f"{r['text']}"
            for r in chunk_records
        ]
        return "\n\n---\n\n".join(lines)

    return agent


# Cache agents by model name to avoid recreating them on every request
_agent_cache: dict[str, Agent[RAGDependencies, str]] = {}


def _get_agent(llm_model: str) -> Agent[RAGDependencies, str]:
    if llm_model not in _agent_cache:
        _agent_cache[llm_model] = _make_agent(llm_model)
    return _agent_cache[llm_model]


# ---------------------------------------------------------------------------
# Task 8.3 — Citation helpers and run_query entry-point
# ---------------------------------------------------------------------------


def _build_citations(retrieved: list[dict[str, Any]]) -> list[Citation]:
    return [
        Citation(
            document_name=r["document_name"],
            page_number=r["page_number"],
            content_type=r["content_type"],
            chunk_id=r["chunk_id"],
        )
        for r in retrieved
    ]


def _filter_citations(
    citations: list[Citation],
    retrieved_chunk_ids: set[str],
) -> list[Citation]:
    """Enforce Property 3: citations ⊆ retrieved chunks."""
    return [c for c in citations if c.chunk_id in retrieved_chunk_ids]


async def run_query(query: str, deps: RAGDependencies) -> QueryResponse:
    """
    Run the RAG agent for *query* and return a structured QueryResponse.
    """
    run_key = str(id(deps))
    _retrieved_chunks.pop(run_key, None)

    agent = _get_agent(deps.llm_model)

    try:
        result = await agent.run(query, deps=deps)
        answer: str = result.data
    finally:
        retrieved = _retrieved_chunks.pop(run_key, [])

    # No results case (Property 4)
    if not retrieved:
        return QueryResponse(
            answer="No relevant information found in the indexed documents.",
            citations=[],
        )

    retrieved_ids: set[str] = {r["chunk_id"] for r in retrieved}
    raw_citations = _build_citations(retrieved)
    filtered_citations = _filter_citations(raw_citations, retrieved_ids)

    return QueryResponse(answer=answer, citations=filtered_citations)
