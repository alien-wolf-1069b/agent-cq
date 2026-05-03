import type { QueryHistoryEntry, Citation } from "../types";
import { QueryResult } from "./QueryResult";

interface QueryHistoryProps {
  entries: QueryHistoryEntry[];
  onCitationClick: (citation: Citation) => void;
}

export function QueryHistory({ entries, onCitationClick }: QueryHistoryProps) {
  if (entries.length === 0) {
    return (
      <div className="empty-state">
        <svg
          className="empty-state-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <p className="empty-state-title">No queries yet</p>
        <p className="empty-state-description">
          Ask a question above.
        </p>
      </div>
    );
  }

  return (
    <div
      className="scroll-container stack stack-md"
      aria-label="Query history"
      aria-live="polite"
    >
      {entries.map((entry) => (
        <QueryResult
          key={entry.id}
          entry={entry}
          onCitationClick={onCitationClick}
        />
      ))}
    </div>
  );
}
