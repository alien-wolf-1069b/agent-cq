import React from "react";
import type { Citation } from "../types";

interface CitationBadgeProps {
  citation: Citation;
  onCitationClick: (citation: Citation) => void;
}

function ContentTypeIcon({ type }: { type: Citation["content_type"] }) {
  if (type === "image") {
    return (
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <polyline points="21 15 16 10 5 21" />
      </svg>
    );
  }
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
  );
}

export function CitationBadge({ citation, onCitationClick }: CitationBadgeProps) {
  function handleClick() {
    onCitationClick(citation);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onCitationClick(citation);
    }
  }

  return (
    <span
      className="citation"
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      aria-label={`View page ${citation.page_number} of ${citation.document_name} (${citation.content_type})`}
    >
      <ContentTypeIcon type={citation.content_type} />
      {citation.document_name} · p.{citation.page_number} · {citation.content_type}
    </span>
  );
}
