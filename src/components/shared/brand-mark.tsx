import { cn } from '@/lib/utils';

interface BrandMarkProps {
  tone?: 'dark' | 'light';
  className?: string;
}

export function BrandMark({ tone = 'dark', className }: BrandMarkProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2.5 font-heading text-lg font-extrabold tracking-wide uppercase select-none',
        tone === 'light' ? 'text-white' : 'text-brand-navy',
        className
      )}
    >
      <span
        aria-hidden="true"
        className="inline-block size-3.5 rotate-45 bg-brand-gold"
      />
      <span>Eight&amp;Eight</span>
    </span>
  );
}