'use client';

import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function PrintAssetButton() {
  return (
    <Button
      type="button"
      onClick={() => window.print()}
      className="gap-2 bg-brand-navy text-white hover:bg-brand-navy/90"
    >
      <Printer className="size-4" aria-hidden="true" />
      Print / Save PDF
    </Button>
  );
}