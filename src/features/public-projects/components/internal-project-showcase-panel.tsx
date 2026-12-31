'use client';

import Link from 'next/link';
import { ArrowUpRight, Globe, Lock } from 'lucide-react';
import {
  QuickProjectPhotoUploader,
  type ProjectPhotoSummary,
} from '@/features/public-projects/components/quick-project-photo-uploader';
import { buildPublicPortfolioPrefillHref } from '@/lib/public-projects-draft';

interface InternalProjectShowcasePanelProps {
  title: string;
  location: string;
  category: string;
  status: string;
  startDate: string;
  linkedPublicSlug: string | null;
  linkedPublicTitle: string | null;
  linkedIsPublished: boolean;
  initialPhotos: ProjectPhotoSummary[];
  currentUserId: string;
  canManageMedia: boolean;
  canPublishPortfolio: boolean;
}

export function InternalProjectShowcasePanel({
  title,
  location,
  category,
  status,
  startDate,
  linkedPublicSlug,
  linkedPublicTitle,
  linkedIsPublished,
  initialPhotos,
  currentUserId,
  canManageMedia,
  canPublishPortfolio,
}: InternalProjectShowcasePanelProps) {
  const prefillHref = buildPublicPortfolioPrefillHref({
    title,
    location,
    category,
    status,
    startDate,
  });

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Globe className="size-4 text-[#0f2342]" />
            <h2 className="text-sm font-bold text-[#0f2342]">
              Public Showcase Photos
            </h2>
            {linkedPublicSlug ? (
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  linkedIsPublished
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {linkedIsPublished ? 'Live on Website' : 'Portfolio Draft'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                <Lock className="size-3" />
                Private Only
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            {linkedPublicSlug
              ? `Connected to /projects/${linkedPublicSlug}. Photos uploaded here go straight to the public gallery (budgets, clients, tasks, and field reports stay private).`
              : 'This project is private only. Internal details never auto-publish to the website unless you pull it into Public Portfolio.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {linkedPublicSlug ? (
            <>
              <Link
                href={`/projects/${linkedPublicSlug}`}
                target="_blank"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0f2342] hover:bg-slate-50"
              >
                View Live Page
                <ArrowUpRight className="size-3.5" />
              </Link>
              <Link
                href="/portal/public-projects"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Manage Portfolio
              </Link>
            </>
          ) : canPublishPortfolio ? (
            <Link
              href={prefillHref}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f2342] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Globe className="size-3.5" />
              Pull to Public Portfolio
            </Link>
          ) : null}
        </div>
      </div>

      {linkedPublicSlug ? (
        canManageMedia ? (
          <QuickProjectPhotoUploader
            projectSlug={linkedPublicSlug}
            projectTitle={linkedPublicTitle ?? title}
            currentUserId={currentUserId}
            existingPhotos={initialPhotos}
          />
        ) : (
          <p className="text-xs text-slate-600">
            You need the <strong>Website Media</strong> permission to upload public photos. Ask the CEO to grant access or upload via Website Media.
          </p>
        )
      ) : (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
          Pull safe details into <strong>Public Portfolio</strong> first to create its public URL slug, then come right back here (or stay in Public Portfolio) to upload site progress photos.
        </div>
      )}
    </section>
  );
}