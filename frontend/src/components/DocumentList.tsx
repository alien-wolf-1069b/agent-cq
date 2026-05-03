import { useEffect, useRef } from "react";
import { listDocuments, deleteDocument } from "../api";
import type { DocumentRecord } from "../types";
import { DocumentRow } from "./DocumentRow";

interface DocumentListProps {
  documents: DocumentRecord[];
  onDocumentsChange: (docs: DocumentRecord[]) => void;
}

const ACTIVE_STATUSES = new Set<DocumentRecord["status"]>(["uploading", "processing"]);
const POLL_INTERVAL_MS = 3000;

export function DocumentList({ documents, onDocumentsChange }: DocumentListProps) {
  // Keep a stable ref to the callback so the interval doesn't need to be
  // recreated every time the parent re-renders.
  const onDocumentsChangeRef = useRef(onDocumentsChange);
  onDocumentsChangeRef.current = onDocumentsChange;

  const hasActiveDocuments = documents.some((d) => ACTIVE_STATUSES.has(d.status));

  useEffect(() => {
    if (!hasActiveDocuments) return;

    const intervalId = setInterval(async () => {
      try {
        const updated = await listDocuments();
        onDocumentsChangeRef.current(updated);
      } catch {
        // Silently ignore polling errors — the UI will retry on the next tick
      }
    }, POLL_INTERVAL_MS);

    return () => clearInterval(intervalId);
  }, [hasActiveDocuments]);

  async function handleDelete(id: string) {
    // Optimistic removal
    onDocumentsChange(documents.filter((d) => d.document_id !== id));

    try {
      await deleteDocument(id);
    } catch {
      // If deletion fails, restore the document list from the server
      try {
        const restored = await listDocuments();
        onDocumentsChangeRef.current(restored);
      } catch {
        // If we can't restore either, leave the optimistic state
      }
    }
  }

  if (documents.length === 0) {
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
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
        <p className="empty-state-title">No documents yet</p>
        <p className="empty-state-description">
          Upload construction PDFs above to build your knowledge base.
        </p>
      </div>
    );
  }

  return (
    <div role="list" aria-label="Document list">
      {documents.map((doc) => (
        <div key={doc.document_id} role="listitem">
          <DocumentRow document={doc} onDelete={handleDelete} />
        </div>
      ))}
    </div>
  );
}
