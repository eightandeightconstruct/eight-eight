import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export function KpiCard({
  label,
  value,
  note,
  icon: Icon,
  badge,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  note?: string;
  icon: LucideIcon;
  badge?: string;
  tone?: 'default' | 'navy' | 'gold' | 'muted';
}) {
  return (
    <Card
      className={cn(
        'border-border',
        tone === 'navy' && 'border-brand-navy bg-brand-navy text-white',
        tone === 'gold' && 'border-brand-gold/50 bg-brand-gold-soft/50',
        tone === 'muted' && 'border-dashed bg-white/70'
      )}
    >
      <CardContent className="space-y-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              'text-xs font-semibold uppercase tracking-wider',
              tone === 'navy' ? 'text-slate-300' : 'text-muted-foreground'
            )}
          >
            {label}
          </span>
          <div
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-md',
              tone === 'navy'
                ? 'bg-white/10 text-brand-gold'
                : 'bg-brand-navy/5 text-brand-navy'
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </div>
        </div>

        <div className="flex items-end justify-between gap-2">
          <p
            className={cn(
              'font-heading text-2xl font-extrabold tracking-tight',
              tone === 'navy' ? 'text-white' : 'text-brand-navy',
              tone === 'muted' && 'text-muted-foreground'
            )}
          >
            {value}
          </p>
          {badge ? (
            <span
              className={cn(
                'rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                tone === 'navy'
                  ? 'bg-brand-gold/20 text-brand-gold'
                  : 'bg-secondary text-muted-foreground'
              )}
            >
              {badge}
            </span>
          ) : null}
        </div>

        {note ? (
          <p
            className={cn(
              'text-xs',
              tone === 'navy' ? 'text-slate-300' : 'text-muted-foreground'
            )}
          >
            {note}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}