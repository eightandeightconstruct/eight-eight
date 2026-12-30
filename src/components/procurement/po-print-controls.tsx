'use client';

import Link from 'next/link';
import { ArrowLeft, Printer } from 'lucide-react';

interface PoPrintControlsProps {
  poCode: string;
}

export function PoPrintControls({ poCode }: PoPrintControlsProps) {
  return (
    <div className="print:hidden sticky top-0 z-20 border-b border-border bg-white/95 px-4 py-3 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/portal/procurement?tab=pos"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-white px-3 text-xs font-semibold text-brand-navy hover:bg-secondary/50"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Back to Procurement
          </Link>
          <div className="text-xs">
            <span className="text-muted-foreground">Purchase Order: </span>
            <span className="font-mono font-bold text-brand-navy">{poCode}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-4 text-xs font-semibold text-white hover:bg-brand-navy-light"
        >
          <Printer className="size-3.5" aria-hidden="true" />
          Print / Save as PDF (A4)
        </button>
      </div>
    </div>
  );
}