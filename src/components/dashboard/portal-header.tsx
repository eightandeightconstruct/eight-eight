import Link from 'next/link';
import { BrandMark } from '@/components/shared/brand-mark';
import { Badge } from '@/components/ui/badge';
import { SignOutButton } from '@/features/auth/components/sign-out-button';
import { ROLE_LABELS, type UserRole } from '@/types/roles';

export function PortalHeader({
  fullName,
  role,
}: {
  fullName: string;
  role: UserRole;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2">
          <Link href="/portal/dashboard" className="focus-visible:outline-none">
            <BrandMark tone="dark" />
          </Link>
          <nav aria-label="Portal navigation" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-medium">
            <Link href="/portal/dashboard" className="text-brand-navy hover:text-brand-gold">
              Dashboard
            </Link>
            <Link href="/portal/settings" className="text-muted-foreground hover:text-brand-navy">
              Settings
            </Link>
            {role === 'CEO' ? (
              <Link
                href="/portal/settings/permissions"
                className="text-muted-foreground hover:text-brand-navy"
              >
                Permissions
              </Link>
            ) : null}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="max-w-[160px] truncate text-sm font-semibold leading-tight text-brand-navy sm:max-w-none">{fullName}</p>
            <Badge
              variant="outline"
              className="mt-0.5 border-brand-gold/50 bg-brand-gold-soft text-[11px] font-semibold text-brand-navy"
            >
              {ROLE_LABELS[role]}
            </Badge>
          </div>
          <SignOutButton />
        </div>
      </div>
    </header>
  );
}