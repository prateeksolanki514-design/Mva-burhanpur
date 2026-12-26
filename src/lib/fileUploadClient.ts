import { apiFetch, resolveApiUrl } from './api';

export const MAX_FILE_UPLOAD_BYTES = 4 * 1024 * 1024 * 1024; // 4 GB

export const ACCEPTED_PORTAL_FILE_TYPES =
  '.pdf,.doc,.docx,.xls,.xlsx,.xlsm,.xlsb,.csv,.tsv,.ods,.odt,.odp,.ppt,.pptx,.ics,.ical,.txt,.md,.rtf,.json,.xml,.zip,.rar,.7z,.tar,.gz,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff,.heic,.heif,.pages,.numbers,.key,.mp4,.webm,.mov,.mkv,.avi,.mp3,.wav,.m4a,.aac,.ogg,.ipynb,.py,.c,.cpp,.java,.stl,.obj,.glb';

export interface UploadedFileResult {
  url: string;
  storedName: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  mediaType: 'image' | 'video' | 'document';
}

export interface UploadProgressInfo {
  loadedBytes: number;
  totalBytes: number;
  percent: number;
}

export function formatFileSize(bytes?: number | null): string {
  const b = Number(bytes || 0);
  if (!Number.isFinite(b) || b <= 0) return '';
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function isSafeFileHref(url?: string | null): boolean {
  const raw = String(url || '').trim();
  if (!raw) return false;
  if (raw.startsWith('/api/') || raw.startsWith('/src/') || raw.startsWith('/assets/') || raw.startsWith('blob:')) {
    return true;
  }
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function resolveAttachmentHref(url?: string | null, forceDownload = false): string {
  const raw = String(url || '').trim();
  if (!isSafeFileHref(raw)) return '#';
  if (raw.startsWith('blob:')) return raw;
  const resolved = String(resolveApiUrl(raw));
  if (forceDownload && resolved.includes('/api/files/')) {
    return resolved.includes('?') ? `${resolved}&download=1` : `${resolved}?download=1`;
  }
  return resolved;
}

function triggerAnchorDownload(href: string, fileName?: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName && fileName.trim() ? fileName.trim() : 'download';
  a.rel = 'noopener noreferrer';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

const MAX_BLOB_DOWNLOAD_BYTES = 150 * 1024 * 1024; // 150 MB

export async function downloadPortalAttachment(
  url?: string | null,
  fileName?: string | null,
  sizeBytes?: number | null
): Promise<void> {
  const raw = String(url || '').trim();
  if (!isSafeFileHref(raw)) {
    throw new Error('Attachment URL is not available.');
  }
  const cleanName = String(fileName || '').trim() || 'download';
  if (raw.startsWith('blob:')) {
    triggerAnchorDownload(raw, cleanName);
    return;
  }

  const downloadHref = resolveAttachmentHref(raw, true);
  if (Number(sizeBytes || 0) > MAX_BLOB_DOWNLOAD_BYTES) {
    triggerAnchorDownload(downloadHref, cleanName);
    return;
  }

  const res = await apiFetch(downloadHref, { method: 'GET' });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.error || `Could not download file (HTTP ${res.status}).`);
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    triggerAnchorDownload(objectUrl, cleanName);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
  }
}

export async function uploadLargeFile(
  file: File,
  options?: {
    contextTag?: string;
    onProgress?: (progress: UploadProgressInfo) => void;
    signal?: AbortSignal;
  }
): Promise<UploadedFileResult> {
  if (file.size <= 0) {
    throw new Error('Selected file is empty (0 bytes).');
  }
  if (file.size > MAX_FILE_UPLOAD_BYTES) {
    throw new Error(`File "${file.name}" (${formatFileSize(file.size)}) exceeds the 4 GB upload limit.`);
  }

  const initRes = await apiFetch('/api/files/upload/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      contextTag: options?.contextTag || 'general',
    }),
    signal: options?.signal,
  });

  const initData = await initRes.json().catch(() => ({}));
  if (!initRes.ok || !initData.uploadId) {
    throw new Error(initData.error || 'Could not start file upload session.');
  }

  const uploadId = String(initData.uploadId);
  const chunkSize = Number(initData.chunkSizeBytes || 8 * 1024 * 1024);

  try {
    let offset = 0;
    while (offset < file.size) {
      if (options?.signal?.aborted) {
        throw new Error('Upload cancelled.');
      }
      const end = Math.min(offset + chunkSize, file.size);
      const chunkBlob = file.slice(offset, end);

      const chunkRes = await apiFetch(`/api/files/upload/${encodeURIComponent(uploadId)}/chunk?offset=${offset}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: chunkBlob,
        signal: options?.signal,
      });

      const chunkData = await chunkRes.json().catch(() => ({}));
      if (!chunkRes.ok) {
        throw new Error(chunkData.error || `Chunk upload failed at offset ${offset}.`);
      }

      offset = end;
      options?.onProgress?.({
        loadedBytes: offset,
        totalBytes: file.size,
        percent: Math.min(99, Math.round((offset / file.size) * 100)),
      });
    }

    const completeRes = await apiFetch(`/api/files/upload/${encodeURIComponent(uploadId)}/complete`, {
      method: 'POST',
      signal: options?.signal,
    });
    const completeData = await completeRes.json().catch(() => ({}));
    if (!completeRes.ok || !completeData.url) {
      throw new Error(completeData.error || 'Failed to finalize uploaded file.');
    }

    options?.onProgress?.({
      loadedBytes: file.size,
      totalBytes: file.size,
      percent: 100,
    });

    return {
      url: String(completeData.url),
      storedName: String(completeData.storedName || uploadId),
      fileName: String(completeData.fileName || file.name),
      mimeType: String(completeData.mimeType || file.type || 'application/octet-stream'),
      sizeBytes: Number(completeData.sizeBytes || file.size),
      mediaType: (completeData.mediaType as UploadedFileResult['mediaType']) || 'document',
    };
  } catch (err) {
    await apiFetch(`/api/files/upload/${encodeURIComponent(uploadId)}`, { method: 'DELETE' }).catch(() => {});
    throw err;
  }
}
