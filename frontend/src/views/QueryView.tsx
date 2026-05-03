import { useEffect, useState } from "react";
import { listDocuments, submitQuery } from "../api";
import type { Citation, DocumentRecord, QueryHistoryEntry } from "../types";
import { QueryInput } from "../components/QueryInput";
import { QueryHistory } from "../components/QueryHistory";
import { PageModal } from "../components/PageModal";

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function QueryView() {
  const [history, setHistory] = useState<QueryHistoryEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);

  // Fetch document list on mount
  useEffect(() => {
    listDocuments()
      .then(setDocuments)
      .catch(() => {
        // Non-fatal: sidebar will show empty state
      });
  }, []);

  async function handleQuerySubmit(query: string) {
    setIsLoading(true);
    setError(null);

    try {
      const result = await submitQuery(query);
      const entry: QueryHistoryEntry = {
        id: generateId(),
        query,
        result,
        timestamp: new Date().toISOString(),
      };
      // Prepend so newest is first
      setHistory((prev) => [entry, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An unexpected error occurred. Try again.");
    } finally {
      setIsLoading(false);
    }
  }

  function handleCitationClick(citation: Citation) {
    setActiveCitation(citation);
  }

  function handleModalClose() {
    setActiveCitation(null);
  }

  const indexedDocuments = documents.filter((d) => d.status === "indexed");

  return (
    <main
      className="container"
      style={{ paddingTop: "var(--space-8)", paddingBottom: "var(--space-16)" }}
    >
      <div className="stack stack-xl">
        {/* Page header */}
        <header className="stack stack-sm">
          <h1 style={{ fontSize: "var(--text-3xl)" }}>Query</h1>
          <p style={{ color: "var(--color-text-secondary)", fontSize: "var(--text-base)" }}>
            Ask questions about your indexed construction documents
          </p>
        </header>

        {/* Two-column layout */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)",
            gap: "var(--space-8)",
            alignItems: "start",
          }}
          className="query-layout"
        >
          {/* Left column: query area */}
          <div className="stack stack-lg">
            {/* Query input card */}
            <section className="card" aria-label="Ask a question">
              <div className="card-header">
                <h2 style={{ fontSize: "var(--text-lg)" }}>Ask a Question</h2>
              </div>
              <div className="card-body">
                <QueryInput onSubmit={handleQuerySubmit} isLoading={isLoading} />
              </div>
            </section>

            {/* Error display */}
            {error && (
              <div className="error-message" role="alert">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  style={{ flexShrink: 0, marginTop: "1px" }}
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span>
                  {error}{" "}
                  <span style={{ color: "var(--color-text-muted)" }}>
                    — Try again.
                  </span>
                </span>
              </div>
            )}

            {/* Query history */}
            <section aria-label="Query history">
              {history.length > 0 && (
                <h2
                  style={{
                    fontSize: "var(--text-base)",
                    fontWeight: "var(--font-semibold)",
                    color: "var(--color-text-secondary)",
                    marginBottom: "var(--space-4)",
                  }}
                >
                  Results
                </h2>
              )}
              <QueryHistory entries={history} onCitationClick={handleCitationClick} />
            </section>
          </div>

          {/* Right sidebar: indexed documents */}
          <aside aria-label="Indexed documents">
            <div className="card">
              <div className="card-header">
                <h2 style={{ fontSize: "var(--text-base)", fontWeight: "var(--font-semibold)" }}>
                  Indexed Documents
                </h2>
              </div>

              {documents.length === 0 ? (
                <div className="card-body">
                  <p
                    style={{
                      fontSize: "var(--text-sm)",
                      color: "var(--color-text-muted)",
                      textAlign: "center",
                      padding: "var(--space-4) 0",
                    }}
                  >
                    No documents indexed yet.
                  </p>
                </div>
              ) : (
                <div
                  className="scroll-container"
                  style={{ maxHeight: "480px" }}
                  role="list"
                  aria-label="Document list"
                >
                  {documents.map((doc) => (
                    <div
                      key={doc.document_id}
                      role="listitem"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "var(--space-3)",
                        padding: "var(--space-3) var(--space-4)",
                        borderBottom: "1px solid var(--color-border)",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "var(--text-sm)",
                          color: "var(--color-text)",
                          wordBreak: "break-all",
                          flex: 1,
                          minWidth: 0,
                        }}
                        title={doc.filename}
                      >
                        {doc.filename}
                      </span>
                      <span
                        className={`badge badge-${doc.status}`}
                        aria-label={`Status: ${doc.status}`}
                        style={{ flexShrink: 0 }}
                      >
                        {doc.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {documents.length > 0 && (
                <div
                  className="card-footer"
                  style={{ fontSize: "var(--text-xs)", color: "var(--color-text-muted)" }}
                >
                  {indexedDocuments.length} of {documents.length}{" "}
                  {documents.length === 1 ? "document" : "documents"} indexed
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>

      {/* Page modal */}
      <PageModal citation={activeCitation} onClose={handleModalClose} documents={documents} />

      {/* Responsive styles */}
      <style>{`
        @media (max-width: 768px) {
          .query-layout {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </main>
  );
}
