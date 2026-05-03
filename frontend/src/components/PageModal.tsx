import React, { useEffect, useRef, useState } from "react";
import type { Citation, DocumentRecord } from "../types";
import { getPageImageUrl } from "../api";

interface PageModalProps {
  citation: Citation | null;
  onClose: () => void;
  /** Document list used to resolve document_name → document_id for the page image API */
  documents?: DocumentRecord[];
}

export function PageModal({ citation, onClose, documents = [] }: PageModalProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  // Fetch the page image whenever the citation changes
  useEffect(() => {
    if (!citation) return;

    let cancelled = false;
    setIsLoading(true);
    setError(null);
    setImageUrl(null);

    // Resolve document_name → document_id using the documents list
    const docRecord = documents.find((d) => d.filename === citation.document_name);
    const docId = docRecord?.document_id ?? citation.document_name;

    getPageImageUrl(docId, citation.page_number)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        // Revoke any previous blob URL
        if (blobUrlRef.current) {
          URL.revokeObjectURL(blobUrlRef.current);
        }
        blobUrlRef.current = url;
        setImageUrl(url);
        setIsLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load page image");
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [citation]);

  // Revoke blob URL on unmount or when modal closes
  useEffect(() => {
    if (!citation && blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
      setImageUrl(null);
    }
  }, [citation]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, []);

  // Close on Escape key
  useEffect(() => {
    if (!citation) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [citation, onClose]);

  if (!citation) return null;

  function handleOverlayClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target === e.currentTarget) onClose();
  }

  return (
    <div
      className="modal-overlay"
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-label={`Page ${citation.page_number} of ${citation.document_name}`}
    >
      <div
        className="modal-content"
        style={{ width: "min(860px, 90vw)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="modal-header">
          <span className="modal-title">
            Document: {citation.document_name} — Page {citation.page_number}
          </span>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close modal"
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
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="modal-body" style={{ overflowY: "auto", maxHeight: "75vh" }}>
          {isLoading && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "var(--space-16)",
              }}
            >
              <span className="spinner spinner-lg" aria-label="Loading page image" />
            </div>
          )}

          {error && !isLoading && (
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
                style={{ flexShrink: 0 }}
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          {imageUrl && !isLoading && (
            <img
              src={imageUrl}
              alt={`Page ${citation.page_number} of ${citation.document_name}`}
              style={{ maxWidth: "100%", display: "block", margin: "0 auto" }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
