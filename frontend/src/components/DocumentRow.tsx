import type { DocumentRecord } from "../types";

interface DocumentRowProps {
  document: DocumentRecord;
  onDelete: (id: string) => void;
}

function formatTimestamp(ts: string): string {
  return new Date(ts).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function DocumentRow({ document, onDelete }: DocumentRowProps) {
  return (
    <div
      className="cluster cluster-md"
      style={{
        padding: "var(--space-4) var(--space-5)",
        borderBottom: "1px solid var(--color-border)",
        alignItems: "flex-start",
        justifyContent: "space-between",
      }}
    >
      {/* Left: document info */}
      <div className="stack stack-sm" style={{ flex: 1, minWidth: 0 }}>
        {/* Filename + badge row */}
        <div
          className="cluster cluster-sm"
          style={{ alignItems: "center", flexWrap: "wrap" }}
        >
          <span
            style={{
              fontWeight: "var(--font-semibold)",
              fontSize: "var(--text-sm)",
              color: "var(--color-text)",
              wordBreak: "break-all",
            }}
          >
            {document.filename}
          </span>
          <span className={`badge badge-${document.status}`} aria-label={`Status: ${document.status}`}>
            {document.status}
          </span>
        </div>

        {/* Metadata row */}
        <div
          className="cluster cluster-md"
          style={{ alignItems: "center", flexWrap: "wrap" }}
        >
          <span
            style={{
              fontSize: "var(--text-xs)",
              color: "var(--color-text-muted)",
              fontFamily: "var(--font-mono)",
            }}
          >
            {formatTimestamp(document.upload_timestamp)}
          </span>

          {document.page_count != null && (
            <span
              style={{
                fontSize: "var(--text-xs)",
                color: "var(--color-text-muted)",
              }}
            >
              {document.page_count} {document.page_count === 1 ? "page" : "pages"}
            </span>
          )}
        </div>

        {/* Failure reason */}
        {document.status === "failed" && document.failure_reason && (
          <div
            className="error-message"
            style={{ marginTop: "var(--space-1)" }}
            role="alert"
          >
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
              style={{ flexShrink: 0 }}
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>{document.failure_reason}</span>
          </div>
        )}
      </div>

      {/* Right: delete button */}
      <button
        type="button"
        className="btn btn-danger btn-sm"
        onClick={() => onDelete(document.document_id)}
        aria-label={`Delete ${document.filename}`}
        style={{ flexShrink: 0, marginLeft: "var(--space-4)" }}
      >
        {/* Trash icon */}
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
        >
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          <path d="M10 11v6" />
          <path d="M14 11v6" />
          <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
        </svg>
        Delete
      </button>
    </div>
  );
}
