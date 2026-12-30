'use client';

import { Printer } from 'lucide-react';

export function PrintReportButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f2342] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
    >
      <Printer className="size-3.5" />
      Print / Save as PDF
    </button>
  );
}