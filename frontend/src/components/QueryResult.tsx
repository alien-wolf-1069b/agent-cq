import type { QueryHistoryEntry, Citation } from "../types";
import { CitationBadge } from "./CitationBadge";

interface QueryResultProps {
  entry: QueryHistoryEntry;
  onCitationClick: (citation: Citation) => void;
}

export function QueryResult({ entry, onCitationClick }: QueryResultProps) {
  const { query, result } = entry;
  const hasCitations = result.citations.length > 0;

  return (
    <div className="card">
      <div className="card-body stack stack-md">
        {/* Query label */}
        <div>
          <span
            style={{
              display: "inline-block",
              fontSize: "var(--text-xs)",
              fontWeight: "var(--font-medium)",
              color: "var(--color-text-muted)",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              marginBottom: "var(--space-1)",
            }}
          >
            Question
          </span>
          <p
            style={{
              fontSize: "var(--text-sm)",
              color: "var(--color-text-secondary)",
              fontStyle: "italic",
              lineHeight: "var(--leading-relaxed)",
            }}
          >
            {query}
          </p>
        </div>

        {/* Divider */}
        <hr className="divider" />

        {/* Answer */}
        <div>
          <span
            style={{
              display: "inline-block",
              fontSize: "var(--text-xs)",
              fontWeight: "var(--font-medium)",
              color: "var(--color-text-muted)",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              marginBottom: "var(--space-2)",
            }}
          >
            Answer
          </span>
          <p
            style={{
              fontSize: "var(--text-base)",
              color: "var(--color-text)",
              lineHeight: "var(--leading-relaxed)",
              whiteSpace: "pre-wrap",
            }}
          >
            {result.answer}
          </p>
        </div>

        {/* Citations */}
        {hasCitations && (
          <div>
            <span
              style={{
                display: "inline-block",
                fontSize: "var(--text-xs)",
                fontWeight: "var(--font-medium)",
                color: "var(--color-text-muted)",
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                marginBottom: "var(--space-2)",
              }}
            >
              Sources
            </span>
            <div
              className="cluster cluster-sm"
              style={{ flexWrap: "wrap" }}
            >
              {result.citations.map((citation) => (
                <CitationBadge
                  key={citation.chunk_id}
                  citation={citation}
                  onCitationClick={onCitationClick}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
