import { useEffect, useState } from "react";
import { listDocuments } from "../api";
import type { DocumentRecord, UploadItem, UploadResponse } from "../types";
import { FileDropzone } from "../components/FileDropzone";
import { UploadProgressList } from "../components/UploadProgressList";
import { DocumentList } from "../components/DocumentList";

export function UploadView() {
  const [uploadItems, setUploadItems] = useState<UploadItem[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);

  // Fetch initial document list on mount
  useEffect(() => {
    listDocuments()
      .then(setDocuments)
      .catch(() => {
        // Non-fatal: the list will be empty until the user uploads something
      });
  }, []);

  // ── FileDropzone callbacks ──────────────────────────────────────────────

  function handleUploadProgress(filename: string, progress: number) {
    setUploadItems((prev) =>
      prev.map((item) =>
        item.file.name === filename
          ? { ...item, status: "uploading", progress }
          : item
      )
    );
  }

  function handleUploadComplete(responses: UploadResponse[]) {
    // Mark matching upload items as success
    setUploadItems((prev) =>
      prev.map((item) => {
        const match = responses.find((r) => r.filename === item.file.name);
        return match
          ? { ...item, status: "success", progress: 100, document_id: match.document_id }
          : item;
      })
    );

    // Refresh the document list to include the newly uploaded docs
    listDocuments()
      .then(setDocuments)
      .catch(() => {});
  }

  function handleUploadError(filename: string, error: string) {
    setUploadItems((prev) =>
      prev.map((item) =>
        item.file.name === filename ? { ...item, status: "error", error } : item
      )
    );
  }

  // When the dropzone starts uploading, register the files as pending items
  // We intercept via a wrapper that seeds the uploadItems list before the
  // actual upload begins. We do this by wrapping onUploadProgress: the first
  // progress event for a file means it has started.
  function handleUploadProgressWithInit(filename: string, progress: number) {
    setUploadItems((prev) => {
      const exists = prev.some((item) => item.file.name === filename);
      if (!exists) {
        // We don't have the File object here, so we create a minimal placeholder.
        // The FileDropzone already has the File; we just need a display entry.
        // We'll use a synthetic File-like object for display purposes.
        const syntheticFile = new File([], filename, { type: "application/pdf" });
        const newItem: UploadItem = {
          file: syntheticFile,
          status: "uploading",
          progress,
        };
        return [...prev, newItem];
      }
      return prev.map((item) =>
        item.file.name === filename
          ? { ...item, status: "uploading", progress }
          : item
      );
    });
    handleUploadProgress(filename, progress);
  }

  // ── UploadProgressList callbacks ────────────────────────────────────────

  function handleRetry(item: UploadItem) {
    // Reset the item to pending and re-trigger upload via a new FileDropzone
    // interaction. For simplicity, we remove the failed item so the user can
    // re-select the file.
    setUploadItems((prev) => prev.filter((i) => i.file.name !== item.file.name));
  }

  // ── DocumentList callbacks ───────────────────────────────────────────────

  function handleDocumentsChange(docs: DocumentRecord[]) {
    setDocuments(docs);
  }

  return (
    <main className="container" style={{ paddingTop: "var(--space-8)", paddingBottom: "var(--space-16)" }}>
      <div className="stack stack-xl">
        {/* Page header */}
        <header className="stack stack-sm">
          <h1 style={{ fontSize: "var(--text-3xl)" }}>Documents</h1>
          <p style={{ color: "var(--color-text-secondary)", fontSize: "var(--text-base)" }}>
            Upload construction PDFs to build your knowledge base
          </p>
        </header>

        {/* Upload card */}
        <section className="card" aria-label="Upload documents">
          <div className="card-header">
            <h2 style={{ fontSize: "var(--text-lg)" }}>Upload PDFs</h2>
          </div>
          <div className="card-body stack stack-md">
            <FileDropzone
              onUploadComplete={handleUploadComplete}
              onUploadProgress={handleUploadProgressWithInit}
              onUploadError={handleUploadError}
            />

            {uploadItems.length > 0 && (
              <UploadProgressList items={uploadItems} onRetry={handleRetry} />
            )}
          </div>
        </section>

        {/* Knowledge base section */}
        <section aria-label="Knowledge base">
          <div
            className="cluster cluster-md"
            style={{
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "var(--space-4)",
            }}
          >
            <h2 style={{ fontSize: "var(--text-xl)" }}>Knowledge Base</h2>
            <span
              style={{
                fontSize: "var(--text-sm)",
                color: "var(--color-text-muted)",
                fontFamily: "var(--font-mono)",
              }}
            >
              {documents.length} {documents.length === 1 ? "document" : "documents"}
            </span>
          </div>

          <div className="card">
            <DocumentList
              documents={documents}
              onDocumentsChange={handleDocumentsChange}
            />
          </div>
        </section>
      </div>
    </main>
  );
}
