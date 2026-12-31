'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  Expand,
  Film,
  X,
} from 'lucide-react';
import type { WebsiteMediaPlacement, WebsiteMediaType } from '@/types/website-media';

export interface PublicMediaCardItem {
  id: string;
  title: string;
  caption: string | null;
  alt_text: string | null;
  placement: WebsiteMediaPlacement;
  placementLabel: string;
  media_type: WebsiteMediaType;
  public_url: string;
  project_slug: string | null;
  projectTitle: string | null;
}

interface MediaGalleryClientProps {
  items: PublicMediaCardItem[];
  showFilters?: boolean;
  hideProjectLink?: boolean;
}

export function MediaGalleryClient({
  items,
  showFilters = true,
  hideProjectLink = false,
}: MediaGalleryClientProps) {
  const [selectedPlacement, setSelectedPlacement] =
    useState<WebsiteMediaPlacement | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const placementTabs = useMemo(() => {
    const map = new Map<WebsiteMediaPlacement, { label: string; count: number }>();
    for (const item of items) {
      const existing = map.get(item.placement);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(item.placement, { label: item.placementLabel, count: 1 });
      }
    }
    return Array.from(map.entries()).map(([key, val]) => ({
      key,
      label: val.label,
      count: val.count,
    }));
  }, [items]);

  const activeFilter: WebsiteMediaPlacement | null = useMemo(() => {
    if (placementTabs.length === 0) return null;
    if (
      selectedPlacement &&
      placementTabs.some((tab) => tab.key === selectedPlacement)
    ) {
      return selectedPlacement;
    }
    return placementTabs[0]!.key;
  }, [placementTabs, selectedPlacement]);

  const visibleItems = useMemo(() => {
    if (!showFilters || !activeFilter) return items;
    return items.filter((item) => item.placement === activeFilter);
  }, [items, showFilters, activeFilter]);

  const activeItem =
    lightboxIndex !== null && lightboxIndex >= 0 && lightboxIndex < visibleItems.length
      ? visibleItems[lightboxIndex] ?? null
      : null;

  useEffect(() => {
    if (lightboxIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % visibleItems.length
        );
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + visibleItems.length) % visibleItems.length
        );
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [lightboxIndex, visibleItems.length]);

  if (items.length === 0) return null;

  return (
    <div className="space-y-4">
      {showFilters && placementTabs.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {placementTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setSelectedPlacement(tab.key);
                setLightboxIndex(null);
              }}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                activeFilter === tab.key
                  ? 'border-[#0E1318] bg-[#0E1318] text-brand-gold'
                  : 'border-slate-200/90 bg-white/85 text-slate-700 hover:border-brand-gold/50'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visibleItems.map((item, idx) => (
          <figure
            key={item.id}
            className="ee-glass-strong group flex flex-col overflow-hidden rounded-[1.5rem] transition-all hover:-translate-y-0.5"
          >
            <button
              type="button"
              onClick={() => setLightboxIndex(idx)}
              aria-label={`Open ${item.title} in full screen`}
              className="relative aspect-[16/10] w-full overflow-hidden bg-[#0c1d33] text-left"
            >
              {item.media_type === 'video' ? (
                <video
                  src={item.public_url}
                  muted
                  preload="metadata"
                  playsInline
                  className="size-full object-cover"
                />
              ) : (
                <Image
                  src={item.public_url}
                  alt={item.alt_text ?? item.title}
                  fill
                  unoptimized
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              )}

              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/92 px-2.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#0E1318] shadow-xs">
                  {item.media_type === 'video' ? (
                    <Film className="size-3 text-[#9A7210]" aria-hidden="true" />
                  ) : null}
                  {item.placementLabel}
                </span>
                <span className="flex size-7 items-center justify-center rounded-full bg-[#0E1318]/75 text-white opacity-90 backdrop-blur-sm transition-opacity group-hover:opacity-100">
                  <Expand className="size-3.5" aria-hidden="true" />
                </span>
              </div>
            </button>

            <figcaption className="flex flex-1 flex-col gap-1 p-4">
              <p className="text-sm font-bold text-[#0E1318]">{item.title}</p>
              {item.caption ? (
                <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                  {item.caption}
                </p>
              ) : null}
              {!hideProjectLink && item.project_slug && item.projectTitle ? (
                <Link
                  href={`/projects/${item.project_slug}`}
                  className="mt-auto pt-2 text-[11px] font-semibold text-[#9A7210] hover:text-[#0E1318]"
                >
                  {item.projectTitle} &rarr;
                </Link>
              ) : null}
            </figcaption>
          </figure>
        ))}
      </div>

      {activeItem && lightboxIndex !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.title}
          onClick={() => setLightboxIndex(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#060d18]/92 p-3 backdrop-blur-md sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex w-full max-w-5xl flex-col gap-3 rounded-3xl border border-white/15 bg-[#0b1626]/95 p-3 text-white shadow-2xl sm:p-4"
          >
            <div className="flex items-center justify-between gap-3 px-1">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-brand-gold">
                  {activeItem.placementLabel} &middot; {lightboxIndex + 1} / {visibleItems.length}
                </p>
                <p className="truncate text-sm font-bold sm:text-base">
                  {activeItem.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close media viewer"
                className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="relative flex min-h-[240px] items-center justify-center overflow-hidden rounded-2xl bg-black/50 sm:min-h-[420px]">
              {activeItem.media_type === 'video' ? (
                <video
                  key={activeItem.id}
                  src={activeItem.public_url}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-[68vh] w-full rounded-2xl object-contain"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeItem.public_url}
                  alt={activeItem.alt_text ?? activeItem.title}
                  className="max-h-[68vh] w-auto max-w-full rounded-2xl object-contain"
                />
              )}

              {visibleItems.length > 1 ? (
                <>
                  <button
                    type="button"
                    aria-label="Previous item"
                    onClick={() =>
                      setLightboxIndex(
                        (lightboxIndex - 1 + visibleItems.length) % visibleItems.length
                      )
                    }
                    className="absolute top-1/2 left-2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#0E1318]/80 text-white hover:bg-[#0E1318] sm:left-3"
                  >
                    <ChevronLeft className="size-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next item"
                    onClick={() =>
                      setLightboxIndex((lightboxIndex + 1) % visibleItems.length)
                    }
                    className="absolute top-1/2 right-2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#0E1318]/80 text-white hover:bg-[#0E1318] sm:right-3"
                  >
                    <ChevronRight className="size-5" />
                  </button>
                </>
              ) : null}
            </div>

            {activeItem.caption || (activeItem.project_slug && activeItem.projectTitle) ? (
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-300">
                <p>{activeItem.caption ?? ''}</p>
                {!hideProjectLink && activeItem.project_slug && activeItem.projectTitle ? (
                  <Link
                    href={`/projects/${activeItem.project_slug}`}
                    onClick={() => setLightboxIndex(null)}
                    className="font-semibold text-brand-gold hover:underline"
                  >
                    Open {activeItem.projectTitle} &rarr;
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}