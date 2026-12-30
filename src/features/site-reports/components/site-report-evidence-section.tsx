'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  Camera,
  ExternalLink,
  Film,
  Loader2,
  Lock,
  Paperclip,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  deleteSiteReportEvidenceAction,
  prepareSiteReportEvidenceUploadAction,
  registerSiteReportEvidenceAction,
} from '@/features/site-reports/actions';
import { formatNigeriaDateTime } from '@/lib/datetime';
import {
  REPORT_EVIDENCE_LIMITS,
  inferReportMimeType,
  resolveReportMediaType,
} from '@/lib/validations/site-reports';
import type { UserRole } from '@/types/roles';
import type {
  SiteReportEvidenceView,
  SiteReportStatus,
} from '@/types/site-reports';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function SiteReportEvidenceSection({
  reportId,
  reportStatus,
  viewerId,
  viewerRole,
  canUpload,
  requireEvidence,
  evidence,
}: {
  reportId: string;
  reportStatus: SiteReportStatus;
  viewerId: string;
  viewerRole: UserRole;
  canUpload: boolean;
  requireEvidence: boolean;
  evidence: SiteReportEvidenceView[];
}) {
  const router = useRouter();
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);

  const [caption, setCaption] = useState('');
  const [uploadingLabel, setUploadingLabel] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function canDeleteItem(item: SiteReportEvidenceView): boolean {
    if (
      reportStatus === 'submitted_for_review' ||
      reportStatus === 'admin_verified' ||
      reportStatus === 'approved'
    ) {
      return false;
    }
    return canUpload && item.uploaded_by === viewerId;
  }

  async function handleFilesSelected(event: ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    event.target.value = '';

    if (evidence.length + files.length > REPORT_EVIDENCE_LIMITS.maxFilesPerReport) {
      toast.error(
        `Maximum of ${REPORT_EVIDENCE_LIMITS.maxFilesPerReport} files per report.`
      );
      return;
    }

    let uploadedCount = 0;

    for (let idx = 0; idx < files.length; idx += 1) {
      const file = files[idx];
      if (!file) continue;

      const mimeType = inferReportMimeType(file.name, file.type);
      const mediaType = resolveReportMediaType(mimeType);

      if (
        mediaType === 'image' &&
        file.size > REPORT_EVIDENCE_LIMITS.maxImageBytes
      ) {
        toast.error(`${file.name} exceeds 10 MB photo limit.`);
        continue;
      }
      if (
        mediaType === 'video' &&
        file.size > REPORT_EVIDENCE_LIMITS.maxVideoBytes
      ) {
        toast.error(`${file.name} exceeds 50 MB video limit.`);
        continue;
      }

      setUploadingLabel(
        `Uploading ${idx + 1} of ${files.length}: ${file.name}`
      );

      const prep = await prepareSiteReportEvidenceUploadAction({
        reportId,
        fileName: file.name,
        mimeType,
        fileSizeBytes: file.size,
      });

      if (!prep.ok || !prep.data) {
        toast.error(prep.error ?? `Could not prepare ${file.name}.`);
        continue;
      }

      try {
        const putRes = await fetch(prep.data.signedUrl, {
          method: 'PUT',
          headers: { 'Content-Type': mimeType },
          body: file,
        });

        if (!putRes.ok) {
          toast.error(`Storage upload failed for ${file.name} (${putRes.status}).`);
          continue;
        }
      } catch {
        toast.error(`Network error while uploading ${file.name}.`);
        continue;
      }

      const reg = await registerSiteReportEvidenceAction({
        reportId,
        storagePath: prep.data.storagePath,
        fileName: file.name,
        mimeType,
        fileSizeBytes: file.size,
        caption: caption.trim() || undefined,
      });

      if (!reg.ok) {
        toast.error(reg.error ?? `Could not save proof record for ${file.name}.`);
        continue;
      }

      uploadedCount += 1;
    }

    setUploadingLabel(null);
    if (uploadedCount > 0) {
      setCaption('');
      toast.success(
        `${uploadedCount} proof file${uploadedCount === 1 ? '' : 's'} attached.`
      );
      router.refresh();
    }
  }

  async function handleDelete(item: SiteReportEvidenceView) {
    if (!window.confirm(`Remove "${item.file_name}" from this report?`)) return;
    setDeletingId(item.id);
    const result = await deleteSiteReportEvidenceAction({
      reportId,
      evidenceId: item.id,
    });
    setDeletingId(null);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not remove file.');
      return;
    }
    toast.success('Proof file removed.');
    router.refresh();
  }

  return (
    <Card className="border-border">
      <CardHeader className="pb-3">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2">
            <Paperclip className="size-4 text-brand-gold" aria-hidden="true" />
            Site Report Photos &amp; Videos
          </span>
          <span className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
            {!canUpload ? (
              <span className="inline-flex items-center gap-1 rounded bg-secondary px-2 py-0.5 text-[11px]">
                <Lock className="size-3" aria-hidden="true" />
                Read-only proof
              </span>
            ) : null}
            {evidence.length} / {REPORT_EVIDENCE_LIMITS.maxFilesPerReport} attached
          </span>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        {requireEvidence && evidence.length === 0 ? (
          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-900">
            At least one site photo or video proof is required before submitting this
            report to Admin for verification.
          </div>
        ) : null}

        {canUpload ? (
          <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-4">
            <div className="space-y-1">
              <label
                htmlFor="sr-evidence-caption"
                className="text-xs font-medium text-muted-foreground"
              >
                Optional Caption (applied to next upload)
              </label>
              <input
                id="sr-evidence-caption"
                type="text"
                maxLength={300}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="e.g. Foundation pour completed at Block A, east side"
                className="h-9 w-full rounded-md border border-input bg-white px-3 text-xs text-brand-navy"
              />
            </div>

            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handleFilesSelected(e)}
              className="hidden"
            />
            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              capture="environment"
              onChange={(e) => void handleFilesSelected(e)}
              className="hidden"
            />
            <input
              ref={filesInputRef}
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={(e) => void handleFilesSelected(e)}
              className="hidden"
            />

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={uploadingLabel !== null}
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
              >
                <Camera className="size-3.5" aria-hidden="true" />
                Take Photo
              </button>
              <button
                type="button"
                disabled={uploadingLabel !== null}
                onClick={() => videoInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-brand-navy bg-white px-3 text-xs font-semibold text-brand-navy hover:bg-secondary disabled:opacity-50"
              >
                <Video className="size-3.5" aria-hidden="true" />
                Record Video
              </button>
              <button
                type="button"
                disabled={uploadingLabel !== null}
                onClick={() => filesInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-white px-3 text-xs font-semibold text-brand-navy hover:bg-secondary disabled:opacity-50"
              >
                <Upload className="size-3.5" aria-hidden="true" />
                Upload Files
              </button>
            </div>

            {uploadingLabel ? (
              <p className="flex items-center gap-2 text-xs font-medium text-brand-navy">
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                {uploadingLabel}
              </p>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Photos: JPG, PNG, WEBP, HEIC (max 10 MB) · Videos: MP4, WEBM, MOV
                (max 50 MB). Stored privately in Eight&amp;Eight Portal.
              </p>
            )}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {reportStatus === 'draft' || reportStatus === 'returned'
              ? viewerRole === 'CEO'
                ? 'Draft and returned proof is managed by the submitting Site Supervisor.'
                : 'Only the submitting Site Supervisor can upload proof on this report.'
              : reportStatus === 'approved'
                ? 'Proof attachments are permanently locked after CEO approval.'
                : 'Proof attachments are locked while under review. Return the report if changes are needed.'}
          </p>
        )}

        {evidence.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">
            No site photos or videos attached yet.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {evidence.map((item) => (
              <div
                key={item.id}
                className="overflow-hidden rounded-lg border border-border bg-white"
              >
                <div className="relative flex aspect-video items-center justify-center bg-slate-900">
                  {item.signedUrl ? (
                    item.media_type === 'video' ? (
                      <video
                        controls
                        preload="metadata"
                        src={item.signedUrl}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <a
                        href={item.signedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block h-full w-full"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.signedUrl}
                          alt={item.caption ?? item.file_name}
                          className="h-full w-full object-cover"
                        />
                      </a>
                    )
                  ) : (
                    <span className="text-xs text-slate-300">
                      Preview unavailable
                    </span>
                  )}
                </div>

                <div className="space-y-1.5 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 truncate text-xs font-semibold text-brand-navy">
                        {item.media_type === 'video' ? (
                          <Film className="size-3.5 shrink-0 text-brand-gold" aria-hidden="true" />
                        ) : (
                          <Camera className="size-3.5 shrink-0 text-brand-gold" aria-hidden="true" />
                        )}
                        <span className="truncate">{item.file_name}</span>
                      </p>
                      {item.caption ? (
                        <p className="mt-0.5 text-xs text-brand-charcoal">
                          {item.caption}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {item.signedUrl ? (
                        <a
                          href={item.signedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${item.file_name}`}
                          className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-brand-navy"
                        >
                          <ExternalLink className="size-3.5" aria-hidden="true" />
                        </a>
                      ) : null}
                      {canDeleteItem(item) ? (
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          aria-label={`Remove ${item.file_name}`}
                          onClick={() => void handleDelete(item)}
                          className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                        >
                          {deletingId === item.id ? (
                            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          )}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <p className="text-[11px] text-muted-foreground">
                    {item.uploaderName} · {formatBytes(item.file_size_bytes)} ·{' '}
                    {formatNigeriaDateTime(item.created_at)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}