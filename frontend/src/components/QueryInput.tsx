import React, { useRef, useEffect } from "react";

interface QueryInputProps {
  onSubmit: (query: string) => void;
  isLoading: boolean;
}

export function QueryInput({ onSubmit, isLoading }: QueryInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize the textarea as content grows
  function autoResize() {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }

  useEffect(() => {
    autoResize();
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const value = textareaRef.current?.value.trim() ?? "";
    if (!value || isLoading) return;
    onSubmit(value);
    // Clear textarea and reset height
    if (textareaRef.current) {
      textareaRef.current.value = "";
      textareaRef.current.style.height = "auto";
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      const value = textareaRef.current?.value.trim() ?? "";
      if (!value || isLoading) return;
      onSubmit(value);
      if (textareaRef.current) {
        textareaRef.current.value = "";
        textareaRef.current.style.height = "auto";
      }
    }
  }

  function handleInput() {
    autoResize();
  }

  const isEmpty = !textareaRef.current?.value.trim();

  return (
    <form onSubmit={handleSubmit} className="stack stack-md">
      <textarea
        ref={textareaRef}
        className="input"
        placeholder="Ask a question about your construction documents..."
        rows={2}
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        disabled={isLoading}
        aria-label="Query input"
        style={{
          resize: "none",
          minHeight: "calc(2 * 1.5rem + 2 * var(--space-2) + 2px)",
          overflowY: "hidden",
        }}
      />
      <div
        className="cluster cluster-sm"
        style={{ justifyContent: "space-between", alignItems: "center" }}
      >
        <span
          style={{
            fontSize: "var(--text-xs)",
            color: "var(--color-text-muted)",
          }}
        >
          Press Ctrl+Enter to submit
        </span>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={isLoading || isEmpty}
          aria-label="Submit query"
        >
          {isLoading ? (
            <>
              <span className="spinner spinner-sm" aria-hidden="true" />
              Searching…
            </>
          ) : (
            "Search"
          )}
        </button>
      </div>
    </form>
  );
}
