'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import { ExternalLink, Film, ImagePlus, Loader2, Upload } from 'lucide-react';
import { createWebsiteMediaRecordAction } from '@/features/website-media/actions';
import { createClient as createBrowserSupabase } from '@/lib/supabase/client';
import { WEBSITE_MEDIA_BUCKET, WEBSITE_MEDIA_MAX_BYTES } from '@/types/website-media';

export interface ProjectPhotoSummary {
  id: string;
  title: string;
  public_url: string;
  media_type: 'image' | 'video';
  is_published: boolean;
}

interface QuickProjectPhotoUploaderProps {
  projectSlug: string;
  projectTitle: string;
  currentUserId: string;
  existingPhotos: ProjectPhotoSummary[];
  onUploaded?: (items: ProjectPhotoSummary[]) => void;
}

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
};

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

function resolveFileMeta(file: File): { mime: string; ext: string; isVideo: boolean } | null {
  const rawExt = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') ?? '';
  const mime = (file.type || MIME_BY_EXT[rawExt] || '').toLowerCase();
  const ext = EXT_BY_MIME[mime];
  if (!ext) return null;
  return { mime, ext, isVideo: mime.startsWith('video/') };
}

export function QuickProjectPhotoUploader({
  projectSlug,
  projectTitle,
  currentUserId,
  existingPhotos,
  onUploaded,
}: QuickProjectPhotoUploaderProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<ProjectPhotoSummary[]>(existingPhotos);
  const [isPublished, setIsPublished] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).slice(0, 20);
    setUploading(true);
    setProgress({ current: 0, total: files.length });

    const supabase = createBrowserSupabase();
    const added: ProjectPhotoSummary[] = [];
    let failed = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!file) continue;
      const meta = resolveFileMeta(file);
      if (!meta) {
        failed += 1;
        toast.error(`Skipped "${file.name}": use JPG, PNG, WebP, MP4, or WebM.`);
        setProgress({ current: i + 1, total: files.length });
        continue;
      }

      if (file.size > WEBSITE_MEDIA_MAX_BYTES) {
        failed += 1;
        toast.error(`Skipped "${file.name}": exceeds 50 MB limit.`);
        setProgress({ current: i + 1, total: files.length });
        continue;
      }

      const randomPart = Math.random().toString(36).slice(2, 9);
      const storagePath = `project/${Date.now()}-${i}-${randomPart}.${meta.ext}`;

      const { error: uploadErr } = await supabase.storage
        .from(WEBSITE_MEDIA_BUCKET)
        .upload(storagePath, file, {
          contentType: meta.mime,
          upsert: false,
          cacheControl: '31536000',
        });

      if (uploadErr) {
        failed += 1;
        toast.error(`Upload failed for "${file.name}": ${uploadErr.message}`);
        setProgress({ current: i + 1, total: files.length });
        continue;
      }

      const indexLabel = String(photos.length + added.length + 1).padStart(2, '0');
      const finalTitle = `${projectTitle} — ${indexLabel}`.slice(0, 120);

      const res = await createWebsiteMediaRecordAction({
        title: finalTitle,
        caption: '',
        altText: finalTitle.slice(0, 180),
        placement: 'project',
        mediaType: meta.isVideo ? 'video' : 'image',
        storagePath,
        fileName: file.name,
        mimeType: meta.mime,
        sizeBytes: file.size,
        sortOrder: photos.length + added.length,
        isPublished,
        isFeatured: false,
        projectSlug,
        assignedStaffId: currentUserId,
      });

      if (!res.ok || !res.data) {
        await supabase.storage.from(WEBSITE_MEDIA_BUCKET).remove([storagePath]);
        failed += 1;
        toast.error(res.error ?? `Could not save "${file.name}".`);
      } else {
        added.push({
          id: res.data.id,
          title: res.data.title,
          public_url: res.data.public_url,
          media_type: res.data.media_type,
          is_published: res.data.is_published,
        });
      }

      setProgress({ current: i + 1, total: files.length });
    }

    if (inputRef.current) inputRef.current.value = '';
    setUploading(false);
    setProgress(null);

    if (added.length > 0) {
      setPhotos((prev) => [...added, ...prev]);
      onUploaded?.(added);
      toast.success(
        `Uploaded ${added.length} ${added.length === 1 ? 'file' : 'files'} to "${projectTitle}".`
      );
      router.refresh();
    } else if (failed === 0) {
      toast.info('No files uploaded.');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
        <div className="space-y-1 text-xs">
          <p className="flex items-center gap-1.5 font-semibold text-[#0f2342]">
            <ImagePlus className="size-4 text-[#9A7210]" />
            Add Progress Photos or Videos (JPG, PNG, WebP, MP4, WebM)
          </p>
          <p className="text-[11px] text-slate-500">
            Linked directly to <code>/{projectSlug}</code> inside Public Website Media. Up to 20 files at once (50 MB max each).
          </p>
          <label className="mt-1 inline-flex items-center gap-2 text-[11px] font-medium text-slate-700">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              disabled={uploading}
            />
            Publish live immediately on /projects/{projectSlug}
          </label>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
            disabled={uploading}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0f2342] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {uploading ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Uploading {progress ? `${progress.current}/${progress.total}` : '...'}
              </>
            ) : (
              <>
                <Upload className="size-3.5" />
                Choose Photos
              </>
            )}
          </button>
        </div>
      </div>

      {photos.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] text-slate-600">
            <span className="font-semibold">
              {photos.length} linked file{photos.length === 1 ? '' : 's'}
            </span>
            <Link
              href={`/projects/${projectSlug}`}
              target="_blank"
              className="inline-flex items-center gap-1 font-semibold text-[#0f2342] hover:underline"
            >
              View Live Gallery
              <ExternalLink className="size-3" />
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
            {photos.map((photo) => (
              <div
                key={photo.id}
                className="group relative aspect-square overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
              >
                {photo.media_type === 'video' ? (
                  <div className="flex size-full flex-col items-center justify-center gap-1 bg-slate-900 p-2 text-center text-[10px] text-white">
                    <Film className="size-5 text-amber-300" />
                    <span className="line-clamp-2">{photo.title}</span>
                  </div>
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={photo.public_url}
                    alt={photo.title}
                    className="size-full object-cover"
                    loading="lazy"
                  />
                )}
                {!photo.is_published ? (
                  <span className="absolute left-1 top-1 rounded bg-slate-900/85 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                    Draft
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-slate-500">
          No photos uploaded for this project yet. Pick images above to display them on the website right away.
        </p>
      )}
    </div>
  );
}