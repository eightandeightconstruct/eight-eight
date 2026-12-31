'use client';

import type { MouseEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Globe } from 'lucide-react';
import { buildPublicPortfolioPrefillHref } from '@/lib/public-projects-draft';

export interface PublishPortfolioButtonProps {
  title: string;
  location?: string | null;
  category?: string | null;
  status?: string | null;
  startDate?: string | null;
  canPublish: boolean;
  label?: string;
  className?: string;
}

// Intentionally omits budget, client name, notes, team, and internal project ID props.
export function PublishPortfolioButton({
  title,
  location,
  category,
  status,
  startDate,
  canPublish,
  label = 'Publish to Portfolio',
  className,
}: PublishPortfolioButtonProps) {
  const router = useRouter();

  if (!canPublish) return null;

  function handleClick(e: MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    const href = buildPublicPortfolioPrefillHref({
      title,
      location,
      category,
      status,
      startDate,
    });
    router.push(href);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={
        className ??
        'inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0f2342] transition-colors hover:border-[#C59B27] hover:bg-amber-50'
      }
      title="Open Public Portfolio with safe public fields prefilled (no budget or client details)"
    >
      <Globe className="size-3.5 text-[#9A7210]" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}