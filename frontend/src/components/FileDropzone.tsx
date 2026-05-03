import { useRef, useState, DragEvent, ChangeEvent } from "react";
import { uploadDocuments } from "../api";
import type { UploadResponse } from "../types";

interface FileDropzoneProps {
  onUploadComplete: (responses: UploadResponse[]) => void;
  onUploadProgress: (filename: string, progress: number) => void;
  onUploadError: (filename: string, error: string) => void;
}

const MAX_FILE_SIZE = 200 * 1024 * 1024; // 200 MB

function validateFiles(files: File[]): { valid: File[]; errors: string[] } {
  const valid: File[] = [];
  const errors: string[] = [];

  for (const file of files) {
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      errors.push(`"${file.name}" is not a PDF file. Only PDF files are accepted.`);
    } else if (file.size > MAX_FILE_SIZE) {
      errors.push(`"${file.name}" exceeds the 200 MB file size limit.`);
    } else {
      valid.push(file);
    }
  }

  return { valid, errors };
}

export function FileDropzone({
  onUploadComplete,
  onUploadProgress,
  onUploadError,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  function handleDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(true);
  }

  function handleDragLeave(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
  }

  async function processFiles(files: File[]) {
    if (files.length === 0) return;

    const { valid, errors } = validateFiles(files);
    setValidationErrors(errors);

    if (valid.length === 0) return;

    setIsUploading(true);
    try {
      const responses = await uploadDocuments(valid, (filename, progress) => {
        onUploadProgress(filename, progress);
      });
      onUploadComplete(responses);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Upload failed";
      for (const file of valid) {
        onUploadError(file.name, message);
      }
    } finally {
      setIsUploading(false);
      // Reset the file input so the same file can be re-selected
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  }

  async function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    const files = Array.from(e.dataTransfer.files);
    await processFiles(files);
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    await processFiles(files);
  }

  function handleBrowseClick() {
    inputRef.current?.click();
  }

  return (
    <div>
      {/* Hidden file input */}
      <input
        ref={inputRef}
        type="file"
        accept=".pdf"
        multiple
        onChange={handleFileChange}
        style={{ display: "none" }}
        aria-hidden="true"
      />

      {/* Drop zone */}
      <div
        className={`dropzone${isDragActive ? " dropzone-active" : ""}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={handleBrowseClick}
        role="button"
        tabIndex={0}
        aria-label="Drop PDF files here or click to browse"
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleBrowseClick();
          }
        }}
      >
        {/* Upload icon */}
        <svg
          width="40"
          height="40"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          style={{ color: "var(--color-text-muted)" }}
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </svg>

        <p className="dropzone-label">Drop PDF files here</p>
        <p className="dropzone-hint">PDF only · max 200 MB per file</p>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={(e) => {
            e.stopPropagation();
            handleBrowseClick();
          }}
          disabled={isUploading}
          aria-label="Browse files"
        >
          {isUploading ? (
            <>
              <span className="spinner spinner-sm" aria-hidden="true" />
              Uploading…
            </>
          ) : (
            "Browse files"
          )}
        </button>
      </div>

      {/* Inline validation errors */}
      {validationErrors.length > 0 && (
        <div
          className="stack stack-sm"
          style={{ marginTop: "var(--space-3)" }}
          role="alert"
          aria-live="polite"
        >
          {validationErrors.map((error, index) => (
            <div key={index} className="error-message">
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
              <span>{error}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
