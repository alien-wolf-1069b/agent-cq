import type { UploadItem } from "../types";

interface UploadProgressListProps {
  items: UploadItem[];
  onRetry: (item: UploadItem) => void;
}

export function UploadProgressList({ items, onRetry }: UploadProgressListProps) {
  if (items.length === 0) return null;

  return (
    <ul
      className="stack stack-sm"
      style={{ listStyle: "none", padding: 0, margin: 0 }}
      aria-label="Upload progress"
    >
      {items.map((item) => (
        <li
          key={item.file.name}
          className="card"
          style={{ padding: "var(--space-4) var(--space-5)" }}
        >
          <div
            className="cluster cluster-md"
            style={{ justifyContent: "space-between", alignItems: "flex-start" }}
          >
            {/* Filename */}
            <span
              style={{
                fontSize: "var(--text-sm)",
                fontWeight: "var(--font-medium)",
                color: "var(--color-text)",
                wordBreak: "break-all",
                flex: 1,
                marginRight: "var(--space-4)",
              }}
            >
              {item.file.name}
            </span>

            {/* Status indicator */}
            {item.status === "uploading" && (
              <span
                style={{
                  fontSize: "var(--text-xs)",
                  color: "var(--color-text-muted)",
                  fontFamily: "var(--font-mono)",
                  whiteSpace: "nowrap",
                }}
                aria-live="polite"
              >
                {item.progress}%
              </span>
            )}
          </div>

          {/* Progress bar for uploading */}
          {item.status === "uploading" && (
            <div
              className="progress-bar"
              style={{ marginTop: "var(--space-2)" }}
              role="progressbar"
              aria-valuenow={item.progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Uploading ${item.file.name}`}
            >
              <div
                className="progress-bar-fill"
                style={{ width: `${item.progress}%` }}
              />
            </div>
          )}

          {/* Success state */}
          {item.status === "success" && (
            <div
              className="success-message"
              style={{ marginTop: "var(--space-2)" }}
              role="status"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                style={{ flexShrink: 0 }}
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>Indexed successfully</span>
            </div>
          )}

          {/* Error state */}
          {item.status === "error" && (
            <div
              className="error-message"
              style={{ marginTop: "var(--space-2)", justifyContent: "space-between" }}
              role="alert"
            >
              <div
                className="cluster cluster-sm"
                style={{ alignItems: "flex-start", flex: 1 }}
              >
                <svg
                  width="16"
                  height="16"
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
                <span>{item.error ?? "Upload failed"}</span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onRetry(item)}
                style={{ marginLeft: "var(--space-3)", flexShrink: 0 }}
                aria-label={`Retry upload for ${item.file.name}`}
              >
                Retry
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
