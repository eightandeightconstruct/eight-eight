import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const STATUS_MAP: Record<string, StatusTone> = {
  Planning: 'neutral',
  Draft: 'neutral',
  Assigned: 'info',
  Accepted: 'info',
  Sent: 'info',
  Ongoing: 'info',
  'In Progress': 'info',
  Submitted: 'warning',
  'Partially Paid': 'warning',
  Overdue: 'danger',
  Suspended: 'danger',
  Rejected: 'danger',
  Expired: 'danger',
  Cancelled: 'neutral',
  Completed: 'success',
  Approved: 'success',
  Paid: 'success',
};

const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: 'border-border bg-secondary text-secondary-foreground',
  info: 'border-brand-navy/20 bg-brand-navy/10 text-brand-navy',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  warning: 'border-brand-gold/40 bg-brand-gold-soft text-brand-navy',
  danger: 'border-red-200 bg-red-50 text-red-800',
};

export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const tone = STATUS_MAP[status] ?? 'neutral';
  return (
    <Badge
      variant="outline"
      className={cn('font-medium', TONE_CLASSES[tone], className)}
    >
      {status}
    </Badge>
  );
}