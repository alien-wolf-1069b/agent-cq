import type { DocumentRecord, QueryResult, UploadResponse } from "./types";

const BASE_URL = ""; // Vite proxy handles /documents and /query

/**
 * Upload multiple PDF files sequentially, reporting per-file progress.
 * Uses XMLHttpRequest to support upload progress tracking.
 */
export async function uploadDocuments(
  files: File[],
  onProgress?: (filename: string, progress: number) => void
): Promise<UploadResponse[]> {
  const results: UploadResponse[] = [];

  for (const file of files) {
    const response = await new Promise<UploadResponse>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const formData = new FormData();
      formData.append("files", file);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          const percent = Math.round((event.loaded / event.total) * 100);
          onProgress(file.name, percent);
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const data = JSON.parse(xhr.responseText) as UploadResponse[];
            // The endpoint returns an array; take the first item for this file
            resolve(data[0]);
          } catch {
            reject(new Error("Failed to parse upload response"));
          }
        } else {
          let detail = `Upload failed with status ${xhr.status}`;
          try {
            const err = JSON.parse(xhr.responseText) as { detail?: string };
            if (err.detail) detail = err.detail;
          } catch {
            // ignore parse errors, use default message
          }
          reject(new Error(detail));
        }
      };

      xhr.onerror = () => {
        reject(new Error("Network error during upload"));
      };

      xhr.open("POST", `${BASE_URL}/documents/upload`);
      xhr.send(formData);
    });

    results.push(response);
  }

  return results;
}

/**
 * List all documents in the registry.
 */
export async function listDocuments(): Promise<DocumentRecord[]> {
  const response = await fetch(`${BASE_URL}/documents`);
  if (!response.ok) {
    let detail = `Failed to list documents: ${response.status}`;
    try {
      const err = (await response.json()) as { detail?: string };
      if (err.detail) detail = err.detail;
    } catch {
      // ignore parse errors
    }
    throw new Error(detail);
  }
  const data = (await response.json()) as { documents: DocumentRecord[] };
  return data.documents;
}

/**
 * Delete a document by its ID.
 */
export async function deleteDocument(id: string): Promise<void> {
  const response = await fetch(`${BASE_URL}/documents/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!response.ok) {
    let detail = `Failed to delete document: ${response.status}`;
    try {
      const err = (await response.json()) as { detail?: string };
      if (err.detail) detail = err.detail;
    } catch {
      // ignore parse errors
    }
    throw new Error(detail);
  }
}

/**
 * Submit a natural language query and receive an answer with citations.
 */
export async function submitQuery(
  query: string,
  topK: number = 5
): Promise<QueryResult> {
  const response = await fetch(`${BASE_URL}/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, top_k: topK }),
  });
  if (!response.ok) {
    let detail = `Query failed with status ${response.status}`;
    try {
      const err = (await response.json()) as { detail?: string };
      if (err.detail) detail = err.detail;
    } catch {
      // ignore parse errors
    }
    throw new Error(detail);
  }
  return (await response.json()) as QueryResult;
}

/**
 * Fetch a rendered page image and return a blob URL.
 * The caller is responsible for revoking the URL via URL.revokeObjectURL().
 */
export async function getPageImageUrl(
  docId: string,
  page: number
): Promise<string> {
  const response = await fetch(
    `${BASE_URL}/documents/${encodeURIComponent(docId)}/pages/${page}`
  );
  if (!response.ok) {
    let detail = `Failed to fetch page image: ${response.status}`;
    try {
      const err = (await response.json()) as { detail?: string };
      if (err.detail) detail = err.detail;
    } catch {
      // ignore parse errors
    }
    throw new Error(detail);
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}
