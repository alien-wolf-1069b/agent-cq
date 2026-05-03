// All TypeScript interfaces matching the backend API shapes

export interface DocumentRecord {
  document_id: string;
  filename: string;
  status: "uploading" | "processing" | "indexed" | "failed";
  failure_reason: string | null;
  upload_timestamp: string;
  page_count: number | null;
}

export interface Citation {
  document_name: string;
  page_number: number;
  content_type: "text" | "image";
  chunk_id: string;
}

export interface QueryResult {
  answer: string;
  citations: Citation[];
}

export interface QueryHistoryEntry {
  id: string; // client-side UUID for React keys
  query: string;
  result: QueryResult;
  timestamp: string;
}

export interface UploadResponse {
  document_id: string;
  filename: string;
}

export interface UploadItem {
  file: File;
  status: "pending" | "uploading" | "success" | "error";
  progress: number; // 0-100
  error?: string;
  document_id?: string;
}
