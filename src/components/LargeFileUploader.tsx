import React, { useRef, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Film, Image as ImageIcon, Paperclip, Upload, X } from 'lucide-react';
import {
  ACCEPTED_PORTAL_FILE_TYPES,
  downloadPortalAttachment,
  formatFileSize,
  isSafeFileHref,
  UploadedFileResult,
  uploadLargeFile,
  UploadProgressInfo,
} from '../lib/fileUploadClient';

interface LargeFileUploaderProps {
  contextTag: string;
  value: UploadedFileResult | null;
  onChange: (uploaded: UploadedFileResult | null) => void;
  onUploadingChange?: (busy: boolean) => void;
  accept?: string;
  label?: string;
  helperText?: string;
  compact?: boolean;
}

function fileBadgeLabel(fileName: string): string {
  const ext = fileName.split('.').pop()?.toUpperCase() || 'FILE';
  return ext.slice(0, 6);
}

function FileTypeIcon({ name, mime }: { name: string; mime?: string }) {
  const lower = name.toLowerCase();
  if (mime?.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|bmp|tif|tiff|heic|heif)$/.test(lower)) {
    return <ImageIcon className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />;
  }
  if (mime?.startsWith('video/') || /\.(mp4|webm|mov|mkv|avi)$/.test(lower)) {
    return <Film className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />;
  }
  if (/\.(xlsx|xls|xlsm|xlsb|csv|ods)$/.test(lower)) {
    return <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
  }
  return <FileText className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400 shrink-0" />;
}

export const LargeFileUploader: React.FC<LargeFileUploaderProps> = ({
  contextTag,
  value,
  onChange,
  onUploadingChange,
  accept = ACCEPTED_PORTAL_FILE_TYPES,
  label = 'Attach File (PDF, ICS, XLSX, DOCX, PPTX, ZIP, Images, Video — up to 4 GB)',
  helperText = 'Supports PDF, Excel (.xlsx/.csv), Word, PowerPoint, ICS/iCal, Archives, Images, Audio & HD Video up to 4 GB.',
  compact = false,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<UploadProgressInfo | null>(null);
  const [activeFileName, setActiveFileName] = useState('');
  const [error, setError] = useState('');

  const handleFile = async (file: File | undefined | null) => {
    if (!file) return;
    setError('');
    const controller = new AbortController();
    abortRef.current = controller;
    setActiveFileName(file.name);
    setUploading(true);
    onUploadingChange?.(true);
    setProgress({ loadedBytes: 0, totalBytes: file.size, percent: 0 });
    try {
      const uploaded = await uploadLargeFile(file, {
        contextTag,
        onProgress: setProgress,
        signal: controller.signal,
      });
      onChange(uploaded);
    } catch (err: any) {
      if (err?.name === 'AbortError' || String(err?.message || '').toLowerCase().includes('cancel')) {
        setError('Upload cancelled.');
      } else {
        setError(err?.message || 'File upload failed.');
      }
    } finally {
      abortRef.current = null;
      setUploading(false);
      onUploadingChange?.(false);
      setProgress(null);
      setActiveFileName('');
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const cancelUpload = () => {
    abortRef.current?.abort();
  };

  return (
    <div className="space-y-2">
      {label && (
        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">{label}</label>
      )}

      {value ? (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/25 px-3 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileTypeIcon name={value.fileName} mime={value.mimeType} />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{value.fileName}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                <span className="font-mono uppercase">{fileBadgeLabel(value.fileName)}</span>
                {value.sizeBytes > 0 && <span>· {formatFileSize(value.sizeBytes)}</span>}
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">· Uploaded</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold hover:border-[#1E3A8A]"
            >
              Replace
            </button>
            <button
              type="button"
              onClick={() => onChange(null)}
              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-950/40"
              title="Remove uploaded file"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : uploading && progress ? (
        <div className="rounded-xl border border-[#1E3A8A]/40 dark:border-amber-400/40 bg-slate-50 dark:bg-slate-900/70 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-900 dark:text-white truncate">
              Uploading: {activeFileName}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono tabular-nums text-[11px] text-[#1E3A8A] dark:text-amber-400 font-semibold">
                {progress.percent}% ({formatFileSize(progress.loadedBytes)} / {formatFileSize(progress.totalBytes)})
              </span>
              <button
                type="button"
                onClick={cancelUpload}
                className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-[11px] font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-[#1E3A8A] dark:bg-amber-400 transition-all duration-150"
              style={{ width: `${Math.max(3, progress.percent)}%` }}
            />
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFile(e.dataTransfer.files?.[0]);
          }}
          className={`rounded-xl border border-dashed transition-colors ${
            dragging
              ? 'border-[#1E3A8A] bg-blue-50/70 dark:border-amber-400 dark:bg-amber-950/20'
              : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40 hover:border-[#1E3A8A]/70'
          } ${compact ? 'px-3 py-2.5' : 'px-4 py-3.5'}`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
                <Upload className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Drag &amp; drop any file here, or choose from device
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{helperText}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-[#1E3A8A] shrink-0"
            >
              <Paperclip className="w-3.5 h-3.5" />
              <span>Select File (Max 4 GB)</span>
            </button>
          </div>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={(e) => handleFile(e.target.files?.[0])}
        className="hidden"
      />

      {error && (
        <div className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">{error}</div>
      )}
    </div>
  );
};

export const FileAttachmentPill: React.FC<{
  name?: string;
  url?: string;
  size?: number;
  mime?: string;
  onFallbackDownload?: () => void;
}> = ({ name, url, size, mime, onFallbackDownload }) => {
  const [downloading, setDownloading] = useState(false);
  const [downloadErr, setDownloadErr] = useState('');
  const cleanName = String(name || '').trim();
  const hasRealUrl = isSafeFileHref(url);
  if (!cleanName && !hasRealUrl) return null;

  const handleDownload = async () => {
    setDownloadErr('');
    if (hasRealUrl) {
      setDownloading(true);
      try {
        await downloadPortalAttachment(url, cleanName || 'attachment', size);
      } catch (err: any) {
        setDownloadErr(err?.message || 'Download failed.');
      } finally {
        setDownloading(false);
      }
    } else if (onFallbackDownload) {
      onFallbackDownload();
    }
  };

  const canDownload = hasRealUrl || Boolean(onFallbackDownload);

  return (
    <div className="mt-2 space-y-1">
      <div className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3 py-1.5 text-xs max-w-full">
        <FileTypeIcon name={cleanName || 'attachment'} mime={mime} />
        <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[220px]" title={cleanName || 'Attached File'}>
          {cleanName || 'Attached File'}
        </span>
        {Number(size || 0) > 0 && (
          <span className="font-mono text-[10px] text-slate-500 shrink-0">({formatFileSize(size)})</span>
        )}
        {canDownload && (
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline shrink-0 disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{downloading ? 'Downloading...' : 'Download'}</span>
          </button>
        )}
      </div>
      {downloadErr && (
        <div className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">{downloadErr}</div>
      )}
    </div>
  );
};
