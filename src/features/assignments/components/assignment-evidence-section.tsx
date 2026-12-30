'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Camera,
  ExternalLink,
  FileImage,
  FileVideo,
  Loader2,
  Paperclip,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatNigeriaDateTime } from '@/lib/datetime';
import {
  deleteAssignmentEvidenceAction,
  prepareAssignmentEvidenceUploadAction,
  registerAssignmentEvidenceAction,
} from '@/features/assignments/actions';
import {
  EVIDENCE_LIMITS,
  resolveEvidenceMediaType,
  resolveEvidenceMimeType,
} from '@/lib/validations/assignments';
import type { AssignmentEvidenceView, AssignmentStatus } from '@/types/assignments';
import type { UserRole } from '@/types/roles';

interface UploadQueueItem {
  id: string;
  fileName: string;
  progress: number;
  stage: 'preparing' | 'uploading' | 'saving' | 'error';
  error?: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function uploadFileWithProgress(
  signedUrl: string,
  file: File,
  mimeType: string,
  onProgress: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', signedUrl, true);
    xhr.setRequestHeader('Content-Type', mimeType);
    xhr.setRequestHeader('x-upsert', 'false');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
        return;
      }
      let msg = `Upload failed (${xhr.status}).`;
      try {
        const parsed = JSON.parse(xhr.responseText) as { message?: string; error?: string };
        msg = parsed.message ?? parsed.error ?? msg;
      } catch {
        // Use fallback message
      }
      reject(new Error(msg));
    };

    xhr.onerror = () => reject(new Error('Network error while uploading file.'));
    xhr.onabort = () => reject(new Error('Upload cancelled.'));
    xhr.send(file);
  });
}

export function AssignmentEvidenceSection({
  assignmentId,
  assignmentStatus,
  viewerId,
  viewerRole,
  canUpload,
  requireEvidence,
  evidence,
  setupRequired,
}: {
  assignmentId: string;
  assignmentStatus: AssignmentStatus;
  viewerId: string;
  viewerRole: UserRole;
  canUpload: boolean;
  requireEvidence: boolean;
  evidence: AssignmentEvidenceView[];
  setupRequired: boolean;
}) {
  const router = useRouter();
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const cameraVideoInputRef = useRef<HTMLInputElement | null>(null);

  const [caption, setCaption] = useState('');
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [lightboxItem, setLightboxItem] = useState<AssignmentEvidenceView | null>(null);

  useEffect(() => {
    if (!lightboxItem) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setLightboxItem(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxItem]);

  function canDeleteItem(item: AssignmentEvidenceView): boolean {
    if (viewerRole === 'CEO') return true;
    return canUpload && item.uploaded_by === viewerId;
  }

  function updateQueueItem(id: string, patch: Partial<UploadQueueItem>) {
    setQueue((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  }

  async function processFiles(files: File[]) {
    if (files.length === 0) return;

    const batchCaption = caption.trim();
    let uploadedAny = false;

    for (const file of files) {
      const queueId = crypto.randomUUID();
      const mimeType = resolveEvidenceMimeType(file.name, file.type);

      if (!mimeType) {
        toast.error(
          `${file.name}: unsupported format. Use JPG, PNG, WEBP, HEIC photos or MP4, WEBM, MOV videos.`
        );
        continue;
      }

      const mediaType = resolveEvidenceMediaType(mimeType);
      if (mediaType === 'image' && file.size > EVIDENCE_LIMITS.maxImageBytes) {
        toast.error(`${file.name}: photos must be 10 MB or smaller.`);
        continue;
      }
      if (mediaType === 'video' && file.size > EVIDENCE_LIMITS.maxVideoBytes) {
        toast.error(`${file.name}: videos must be 50 MB or smaller.`);
        continue;
      }

      setQueue((prev) => [
        ...prev,
        { id: queueId, fileName: file.name, progress: 0, stage: 'preparing' },
      ]);

      const prepared = await prepareAssignmentEvidenceUploadAction({
        assignmentId,
        fileName: file.name,
        mimeType,
        fileSizeBytes: file.size,
      });

      if (!prepared.ok || !prepared.data) {
        updateQueueItem(queueId, {
          stage: 'error',
          error: prepared.error ?? 'Could not prepare upload.',
        });
        toast.error(prepared.error ?? `Failed to start upload for ${file.name}.`);
        continue;
      }

      updateQueueItem(queueId, { stage: 'uploading', progress: 0 });

      try {
        await uploadFileWithProgress(
          prepared.data.signedUrl,
          file,
          mimeType,
          (percent) => updateQueueItem(queueId, { progress: percent })
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed.';
        updateQueueItem(queueId, { stage: 'error', error: msg });
        toast.error(`${file.name}: ${msg}`);
        continue;
      }

      updateQueueItem(queueId, { stage: 'saving', progress: 100 });

      const registered = await registerAssignmentEvidenceAction({
        assignmentId,
        storagePath: prepared.data.storagePath,
        fileName: file.name,
        mimeType,
        fileSizeBytes: file.size,
        caption: batchCaption || undefined,
      });

      if (!registered.ok) {
        updateQueueItem(queueId, {
          stage: 'error',
          error: registered.error ?? 'Could not save proof record.',
        });
        toast.error(registered.error ?? `Could not register ${file.name}.`);
        continue;
      }

      uploadedAny = true;
      setQueue((prev) => prev.filter((q) => q.id !== queueId));
    }

    if (uploadedAny) {
      setCaption('');
      toast.success('Site proof uploaded.');
      router.refresh();
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = '';
    void processFiles(selected);
  }

  async function handleDelete(item: AssignmentEvidenceView) {
    if (!window.confirm(`Remove "${item.file_name}" from this assignment?`)) {
      return;
    }
    setDeletingId(item.id);
    const result = await deleteAssignmentEvidenceAction({
      evidenceId: item.id,
      assignmentId,
    });
    setDeletingId(null);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not delete proof.');
      return;
    }
    toast.success('Proof removed.');
    router.refresh();
  }

  const photos = evidence.filter((e) => e.media_type === 'image');
  const videos = evidence.filter((e) => e.media_type === 'video');
  const activeUploads = queue.filter((q) => q.stage !== 'error').length > 0;

  return (
    <Card className="border-border">
      <CardHeader className="pb-3">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2">
            <Paperclip className="size-4 text-brand-gold" aria-hidden="true" />
            Site Verification Photos &amp; Videos
          </span>
          <span className="text-xs font-normal text-muted-foreground">
            {evidence.length} / {EVIDENCE_LIMITS.maxFilesPerAssignment} attached
          </span>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        {setupRequired ? (
          <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>
              Run{' '}
              <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">
                supabase/migrations/20261229000006_phase07b_assignment_evidence.sql
              </code>{' '}
              in Supabase SQL Editor to enable private photo and video uploads.
            </p>
          </div>
        ) : null}

        {!setupRequired && requireEvidence && evidence.length === 0 ? (
          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-900">
            Photo or video proof is required before this assignment can be submitted for
            review.
          </div>
        ) : null}

        {/* Upload Controls */}
        {!setupRequired && canUpload ? (
          <div className="space-y-3 rounded-lg border border-dashed border-brand-navy/30 bg-secondary/30 p-4">
            <input
              ref={cameraPhotoInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />
            <input
              ref={cameraVideoInputRef}
              type="file"
              accept="video/mp4,video/quicktime,video/webm"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />
            <input
              ref={galleryInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,video/mp4,video/webm,video/quicktime"
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="space-y-1.5">
              <label
                htmlFor="evidence-caption"
                className="text-xs font-medium text-muted-foreground"
              >
                Optional Caption (applied to next upload)
              </label>
              <input
                id="evidence-caption"
                type="text"
                maxLength={300}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="e.g. Pole #3 erect and coated, east boundary"
                className="h-9 w-full rounded-md border border-input bg-white px-3 text-xs text-brand-navy"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={activeUploads}
                onClick={() => cameraPhotoInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
              >
                <Camera className="size-3.5" aria-hidden="true" />
                Take Photo
              </button>
              <button
                type="button"
                disabled={activeUploads}
                onClick={() => cameraVideoInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-brand-navy bg-white px-3 text-xs font-semibold text-brand-navy hover:bg-secondary disabled:opacity-50"
              >
                <Video className="size-3.5" aria-hidden="true" />
                Record Video
              </button>
              <button
                type="button"
                disabled={activeUploads}
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-white px-3 text-xs font-semibold text-brand-charcoal hover:bg-secondary disabled:opacity-50"
              >
                <Upload className="size-3.5" aria-hidden="true" />
                Upload Files
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Photos: JPG, PNG, WEBP, HEIC (max 10 MB) · Videos: MP4, WEBM, MOV (max 50 MB).
              Stored privately inside Eight&amp;Eight Portal.
            </p>
          </div>
        ) : null}

        {/* Active Upload Queue */}
        {queue.length > 0 ? (
          <div className="space-y-2">
            {queue.map((item) => (
              <div
                key={item.id}
                className="rounded-md border border-border bg-white p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-brand-navy">
                    {item.fileName}
                  </span>
                  {item.stage === 'error' ? (
                    <button
                      type="button"
                      onClick={() =>
                        setQueue((prev) => prev.filter((q) => q.id !== item.id))
                      }
                      aria-label="Dismiss failed upload"
                      className="text-muted-foreground hover:text-brand-navy"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 text-muted-foreground">
                      <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                      {item.stage === 'preparing'
                        ? 'Preparing...'
                        : item.stage === 'saving'
                          ? 'Saving...'
                          : `${item.progress}%`}
                    </span>
                  )}
                </div>
                {item.stage === 'error' ? (
                  <p className="mt-1 text-red-700">{item.error}</p>
                ) : (
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-brand-navy transition-[width]"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : null}

        {/* Evidence Display */}
        {evidence.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No site photos or videos attached yet.
          </p>
        ) : (
          <div className="space-y-5">
            {/* Photos Grid */}
            {photos.length > 0 ? (
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <FileImage className="size-3.5" aria-hidden="true" />
                  Photos ({photos.length})
                </p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {photos.map((item) => (
                    <div
                      key={item.id}
                      className="overflow-hidden rounded-lg border border-border bg-white"
                    >
                      {item.signedUrl ? (
                        <button
                          type="button"
                          onClick={() => setLightboxItem(item)}
                          className="group relative block aspect-4/3 w-full overflow-hidden bg-slate-100"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.signedUrl}
                            alt={item.caption ?? item.file_name}
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        </button>
                      ) : (
                        <div className="flex aspect-4/3 items-center justify-center bg-slate-100 text-xs text-muted-foreground">
                          Preview unavailable
                        </div>
                      )}
                      <div className="space-y-1 p-2.5 text-xs">
                        {item.caption ? (
                          <p className="font-medium text-brand-navy">{item.caption}</p>
                        ) : null}
                        <p className="truncate text-[11px] text-muted-foreground">
                          {item.file_name} · {formatBytes(item.file_size_bytes)}
                        </p>
                        <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground">
                          <span className="truncate">
                            {item.uploaderName} ·{' '}
                            <time suppressHydrationWarning dateTime={item.created_at}>
                              {formatNigeriaDateTime(item.created_at)}
                            </time>
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {item.signedUrl ? (
                              <a
                                href={item.signedUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Open ${item.file_name}`}
                                className="inline-flex size-7 items-center justify-center rounded text-brand-navy hover:bg-secondary"
                              >
                                <ExternalLink className="size-3.5" aria-hidden="true" />
                              </a>
                            ) : null}
                            {canDeleteItem(item) ? (
                              <button
                                type="button"
                                disabled={deletingId === item.id}
                                onClick={() => void handleDelete(item)}
                                aria-label={`Delete ${item.file_name}`}
                                className="inline-flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Videos List */}
            {videos.length > 0 ? (
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <FileVideo className="size-3.5" aria-hidden="true" />
                  Videos ({videos.length})
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {videos.map((item) => (
                    <div
                      key={item.id}
                      className="overflow-hidden rounded-lg border border-border bg-white"
                    >
                      {item.signedUrl ? (
                        <video
                          controls
                          preload="metadata"
                          src={item.signedUrl}
                          className="aspect-video w-full bg-black"
                        />
                      ) : (
                        <div className="flex aspect-video items-center justify-center bg-slate-900 text-xs text-slate-300">
                          Video link unavailable
                        </div>
                      )}
                      <div className="space-y-1 p-2.5 text-xs">
                        {item.caption ? (
                          <p className="font-medium text-brand-navy">{item.caption}</p>
                        ) : null}
                        <p className="truncate text-[11px] text-muted-foreground">
                          {item.file_name} · {formatBytes(item.file_size_bytes)}
                        </p>
                        <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground">
                          <span className="truncate">
                            {item.uploaderName} ·{' '}
                            <time suppressHydrationWarning dateTime={item.created_at}>
                              {formatNigeriaDateTime(item.created_at)}
                            </time>
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {item.signedUrl ? (
                              <a
                                href={item.signedUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-brand-navy hover:bg-secondary"
                              >
                                <ExternalLink className="size-3" aria-hidden="true" />
                                Open
                              </a>
                            ) : null}
                            {canDeleteItem(item) ? (
                              <button
                                type="button"
                                disabled={deletingId === item.id}
                                onClick={() => void handleDelete(item)}
                                aria-label={`Delete ${item.file_name}`}
                                className="inline-flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </CardContent>

      {/* Lightbox Modal for Photos */}
      {lightboxItem?.signedUrl ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxItem.caption ?? lightboxItem.file_name}
          onClick={() => setLightboxItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[90vh] max-w-4xl flex-col overflow-hidden rounded-lg bg-slate-950"
          >
            <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-2.5 text-xs text-white">
              <span className="truncate font-medium">
                {lightboxItem.caption ?? lightboxItem.file_name}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={lightboxItem.signedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-white/80 hover:bg-white/10 hover:text-white"
                >
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                  Original
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxItem(null)}
                  aria-label="Close preview"
                  className="inline-flex size-7 items-center justify-center rounded text-white/80 hover:bg-white/10 hover:text-white"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxItem.signedUrl}
              alt={lightboxItem.caption ?? lightboxItem.file_name}
              className="max-h-[80vh] w-auto object-contain"
            />
          </div>
        </div>
      ) : null}
    </Card>
  );
}