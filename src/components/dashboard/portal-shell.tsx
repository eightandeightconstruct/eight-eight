'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Bell,
  Briefcase,
  ClipboardList,
  FileText,
  FolderKanban,
  HardHat,
  Home,
  Inbox,
  LayoutDashboard,
  Lock,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  ScrollText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
  X,
  type LucideIcon,
  Globe,
  Images,
  Quote,
} from 'lucide-react';
import { BrandMark } from '@/components/shared/brand-mark';
import { NotificationBell } from '@/features/notifications/components/notification-bell';
import { Badge } from '@/components/ui/badge';
import { SignOutButton } from '@/features/auth/components/sign-out-button';
import { hasAnyFinancePermission } from '@/lib/finance-utils';
import { hasAnyDocumentPermission } from '@/lib/document-utils';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { ROLE_LABELS, type UserRole } from '@/types/roles';

interface NavEntry {
  id: string;
  label: string;
  icon: LucideIcon;
  href?: string;
  phaseBadge?: string;
  roles: readonly UserRole[];
  permissionHint?: PermissionKey;
}

const PORTAL_NAV: readonly NavEntry[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    href: '/portal/dashboard',
    roles: ['CEO', 'ADMIN', 'SITE_SUPERVISOR'],
  },
  {
    id: 'field-reports',
    label: 'Field Reports',
    icon: HardHat,
    href: '/portal/field-reports',
    roles: ['CEO', 'ADMIN', 'SITE_SUPERVISOR'],
  },
  {
    id: 'inquiries',
    label: 'Website Inquiries',
    icon: Inbox,
    href: '/portal/inquiries',
    roles: ['CEO', 'ADMIN'],
  },
  {
    id: 'website-media',
    label: 'Website Media',
    icon: Images,
    href: '/portal/website-media',
    roles: ['CEO', 'ADMIN', 'SITE_SUPERVISOR'],
    permissionHint: 'website.manage_media',
  },
  {
    id: 'public-projects',
    label: 'Public Portfolio',
    icon: Globe,
    href: '/portal/public-projects',
    roles: ['CEO', 'ADMIN'],
  },
  {
    id: 'testimonials',
    label: 'Testimonials',
    icon: Quote,
    href: '/portal/testimonials',
    roles: ['CEO'],
  },
  {
    id: 'projects',
    label: 'Projects',
    icon: FolderKanban,
    href: '/portal/projects',
    roles: ['CEO', 'ADMIN', 'SITE_SUPERVISOR'],
  },
  {
    id: 'staff',
    label: 'Staff',
    icon: Users,
    href: '/portal/staff',
    roles: ['CEO', 'ADMIN'],
  },
  {
    id: 'assignments',
    label: 'Assignments',
    icon: ClipboardList,
    href: '/portal/assignments',
    roles: ['CEO', 'ADMIN', 'SITE_SUPERVISOR'],
  },
  {
    id: 'expenses',
    label: 'Expense Requests',
    icon: Receipt,
    href: '/portal/expenses',
    roles: ['SITE_SUPERVISOR'],
  },
  {
    id: 'finance',
    label: 'Finance',
    icon: Wallet,
    href: '/portal/finance',
    roles: ['CEO', 'ADMIN'],
    permissionHint: 'finance.view_dashboard',
  },
  {
    id: 'doc-generators',
    label: 'Invoices & Quotes',
    icon: Briefcase,
    href: '/portal/invoices',
    roles: ['CEO', 'ADMIN'],
    permissionHint: 'documents.generate_invoices',
  },
  {
    id: 'procurement',
    label: 'Procurement',
    icon: ShoppingCart,
    href: '/portal/procurement',
    roles: ['CEO', 'ADMIN'],
    permissionHint: 'procurement.manage',
  },
  {
    id: 'inventory',
    label: 'Inventory',
    icon: Package,
    href: '/portal/inventory',
    roles: ['CEO', 'ADMIN'],
    permissionHint: 'inventory.manage',
  },
  {
    id: 'equipment',
    label: 'Equipment',
    icon: Truck,
    href: '/portal/equipment',
    roles: ['CEO', 'ADMIN'],
    permissionHint: 'equipment.manage',
  },
  {
    id: 'documents',
    label: 'Documents',
    icon: FileText,
    href: '/portal/documents',
    roles: ['CEO', 'ADMIN', 'SITE_SUPERVISOR'],
  },
  {
    id: 'reports',
    label: 'Analytics & Reports',
    icon: BarChart3,
    href: '/portal/reports',
    roles: ['CEO', 'ADMIN'],
    permissionHint: 'finance.view_reports',
  },
  {
    id: 'permissions',
    label: 'Permissions',
    icon: ShieldCheck,
    href: '/portal/settings/permissions',
    roles: ['CEO'],
  },
  {
    id: 'audit-logs',
    label: 'Audit Logs',
    icon: ScrollText,
    href: '/portal/audit-logs',
    roles: ['CEO'],
  },
  {
    id: 'notifications',
    label: 'Notifications',
    icon: Bell,
    href: '/portal/notifications',
    roles: ['CEO', 'ADMIN', 'SITE_SUPERVISOR'],
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    href: '/portal/settings',
    roles: ['CEO', 'ADMIN', 'SITE_SUPERVISOR'],
  },
];

const SUPERVISOR_BOTTOM_TABS = [
  { id: 'home', label: 'Home', href: '/portal/dashboard', icon: Home },
  { id: 'tasks', label: 'Tasks', href: '/portal/assignments', icon: ClipboardList },
  { id: 'reports', label: 'Reports', href: '/portal/field-reports', icon: HardHat },
  { id: 'settings', label: 'Settings', href: '/portal/settings', icon: Settings },
] as const;

function SidebarNavList({
  role,
  permissions,
  collapsed,
  pathname,
  onNavigate,
}: {
  role: UserRole;
  permissions: Record<string, boolean>;
  collapsed: boolean;
  pathname: string | null;
  onNavigate?: () => void;
}) {
  const items = PORTAL_NAV.filter((entry) => {
    if (!entry.roles.includes(role)) return false;
    if (
      entry.id === 'website-media' &&
      role !== 'CEO' &&
      !permissions['website.manage_media']
    ) {
      return false;
    }
    return true;
  });

  return (
    <nav aria-label="Portal navigation" className="space-y-1 px-2 py-3">
      {items.map((item) => {
        const Icon = item.icon;
        const active =
          item.href !== undefined &&
          pathname !== null &&
          (pathname === item.href ||
            (item.href !== '/portal/dashboard' &&
              item.href !== '/portal/settings' &&
              pathname.startsWith(`${item.href}/`)));

        const lockedByCeo =
          role === 'ADMIN' &&
          (item.id === 'finance'
            ? !hasAnyFinancePermission(permissions)
            : item.id === 'doc-generators'
              ? !hasAnyDocumentPermission(permissions)
            : item.permissionHint !== undefined && !permissions[item.permissionHint]);

        if (!item.href || lockedByCeo) {
          return (
            <div
              key={item.id}
              title={
                lockedByCeo && item.href
                  ? `${item.label} (Locked by CEO)`
                  : `${item.label} (scheduled ${item.phaseBadge ?? 'upcoming'}${
                      lockedByCeo ? ' \u2022 Locked by CEO' : ''
                    })`
              }
              className={cn(
                'flex items-center rounded-md px-3 py-2 text-xs text-slate-400 select-none',
                collapsed ? 'justify-center px-2' : 'justify-between gap-2'
              )}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Icon className="size-4 shrink-0 opacity-70" aria-hidden="true" />
                {!collapsed ? <span className="truncate">{item.label}</span> : null}
              </span>
              {!collapsed ? (
                <span className="flex shrink-0 items-center gap-1">
                  {lockedByCeo ? (
                    <Lock className="size-3 text-amber-400" aria-label="Locked by CEO" />
                  ) : null}
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                    {item.phaseBadge ?? 'Locked'}
                  </span>
                </span>
              ) : null}
            </div>
          );
        }

        return (
          <Link
            key={item.id}
            href={item.href}
            title={collapsed ? item.label : undefined}
            onClick={onNavigate}
            className={cn(
              'flex items-center rounded-md px-3 py-2 text-sm font-medium transition-colors',
              collapsed ? 'justify-center px-2' : 'gap-2.5',
              active
                ? 'bg-brand-gold text-[#0b1f3a]'
                : 'text-slate-200 hover:bg-[#163159] hover:text-white'
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            {!collapsed ? <span className="truncate">{item.label}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarNavActive(props: {
  role: UserRole;
  permissions: Record<string, boolean>;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return <SidebarNavList {...props} pathname={pathname} />;
}

function SupervisorBottomNavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Field navigation"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-border bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      {SUPERVISOR_BOTTOM_TABS.map((tab) => {
        const Icon = tab.icon;
        const active =
          pathname !== null &&
          (pathname === tab.href ||
            (tab.href !== '/portal/dashboard' &&
              tab.href !== '/portal/settings' &&
              pathname.startsWith(`${tab.href}/`)));
        return (
          <Link
            key={tab.id}
            href={tab.href}
            className={cn(
              'flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors',
              active ? 'text-[#0b1f3a]' : 'text-muted-foreground hover:text-[#0b1f3a]'
            )}
          >
            <span
              className={cn(
                'flex h-7 w-12 items-center justify-center rounded-full transition-colors',
                active && 'bg-brand-gold/25 text-[#0b1f3a]'
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function SupervisorBottomNavActive() {
  const pathname = usePathname();
  return <SupervisorBottomNavLinks pathname={pathname} />;
}

export function PortalShell({
  fullName,
  role,
  permissions,
  children,
}: {
  fullName: string;
  role: UserRole;
  permissions: Record<string, boolean>;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-dvh bg-secondary/40">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-[#163159] bg-[#0b1f3a] text-white transition-[width] duration-200 lg:flex',
          collapsed ? 'w-16' : 'w-64'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-3">
          {!collapsed ? (
            <Link href="/portal/dashboard" className="focus-visible:outline-none">
              <BrandMark tone="light" className="text-base" />
            </Link>
          ) : (
            <span
              aria-hidden="true"
              className="mx-auto inline-block size-3.5 rotate-45 bg-brand-gold"
            />
          )}
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="inline-flex size-8 items-center justify-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <Suspense
            fallback={
              <SidebarNavList
                role={role}
                permissions={permissions}
                collapsed={collapsed}
                pathname={null}
              />
            }
          >
            <SidebarNavActive
              role={role}
              permissions={permissions}
              collapsed={collapsed}
            />
          </Suspense>
        </div>

        <div className="border-t border-white/10 p-3 text-center text-[11px] text-slate-400">
          {collapsed ? '8&8' : 'Eight&Eight Internal Portal'}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-dvh w-72 max-w-[85vw] flex-col bg-[#0b1f3a] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
              <BrandMark tone="light" className="text-base" />
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileOpen(false)}
                className="inline-flex size-9 items-center justify-center rounded-md text-slate-200 hover:bg-white/10"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <Suspense
                fallback={
                  <SidebarNavList
                    role={role}
                    permissions={permissions}
                    collapsed={false}
                    pathname={null}
                    onNavigate={() => setMobileOpen(false)}
                  />
                }
              >
                <SidebarNavActive
                  role={role}
                  permissions={permissions}
                  collapsed={false}
                  onNavigate={() => setMobileOpen(false)}
                />
              </Suspense>
            </div>
            <div className="border-t border-white/10 px-4 py-3">
              <p className="truncate text-sm font-semibold text-white">{fullName}</p>
              <Badge
                variant="outline"
                className="mt-1 border-brand-gold/50 bg-brand-gold/15 text-[11px] font-semibold text-brand-gold"
              >
                {ROLE_LABELS[role]}
              </Badge>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
          <div className="flex h-16 items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-border text-[#0b1f3a] lg:hidden"
              >
                <Menu className="size-5" />
              </button>
              <Link
                href="/portal/dashboard"
                className="min-w-0 truncate focus-visible:outline-none sm:hidden"
              >
                <BrandMark tone="dark" className="text-sm" />
              </Link>
              <div className="hidden sm:block">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Management &amp; Operations
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <NotificationBell />
              <div className="hidden text-right sm:block">
                <p className="max-w-[200px] truncate text-sm font-semibold leading-tight text-[#0b1f3a] lg:max-w-none">
                  {fullName}
                </p>
                <Badge
                  variant="outline"
                  className="mt-0.5 border-brand-gold/50 bg-brand-gold-soft text-[11px] font-semibold text-[#0b1f3a]"
                >
                  {ROLE_LABELS[role]}
                </Badge>
              </div>
              <SignOutButton />
            </div>
          </div>
        </header>

        <main
          className={cn(
            'mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8',
            role === 'SITE_SUPERVISOR' ? 'pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-8' : 'pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-8'
          )}
        >
          {children}
        </main>

        {role === 'SITE_SUPERVISOR' ? (
          <Suspense fallback={<SupervisorBottomNavLinks pathname={null} />}>
            <SupervisorBottomNavActive />
          </Suspense>
        ) : null}
      </div>
    </div>
  );
}