'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  Bell,
  Check,
  CheckCheck,
  ClipboardList,
  ExternalLink,
  FileText,
  HardHat,
  Images,
  Inbox,
  Loader2,
  MailOpen,
  Send,
  ShieldCheck,
  Trash2,
  Truck,
  Wallet,
} from 'lucide-react';
import {
  clearReadNotificationsAction,
  deleteNotificationAction,
  markAllNotificationsReadAction,
  sendSelfTestNotificationAction,
  setNotificationReadAction,
} from '@/features/notifications/actions';
import { PushAlertsToggle } from '@/features/notifications/components/push-alerts-toggle';
import { TestEmailButton } from '@/features/notifications/components/test-email-button';
import { formatNigeriaDateTime } from '@/lib/datetime';
import { createClient as createBrowserClient } from '@/lib/supabase/client';
import {
  isSafePortalLink,
  NOTIFICATION_CATEGORY_LABELS,
  NOTIFICATIONS_CHANGED_EVENT,
  type NotificationCategory,
  type NotificationItem,
  type NotificationSeverity,
} from '@/types/notifications';

const COLUMNS =
  'id, recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id, is_read, read_at, created_at';

function CategoryIcon({ category }: { category: NotificationCategory }) {
  const cls = 'size-4';
  switch (category) {
    case 'inquiry':
    case 'quotation':
      return <Inbox className={cls} />;
    case 'field_report':
      return <HardHat className={cls} />;
    case 'assignment':
      return <ClipboardList className={cls} />;
    case 'expense':
    case 'finance':
      return <Wallet className={cls} />;
    case 'website_media':
      return <Images className={cls} />;
    case 'document':
      return <FileText className={cls} />;
    case 'equipment':
      return <Truck className={cls} />;
    case 'permission':
      return <ShieldCheck className={cls} />;
    default:
      return <Bell className={cls} />;
  }
}

function severityBadge(severity: NotificationSeverity): string {
  switch (severity) {
    case 'success':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'warning':
      return 'bg-amber-100 text-amber-900 border-amber-200';
    case 'urgent':
      return 'bg-red-100 text-red-800 border-red-200';
    default:
      return 'bg-sky-100 text-sky-900 border-sky-200';
  }
}

export function NotificationsInbox({
  initialItems,
}: {
  initialItems: NotificationItem[];
}) {
  const [items, setItems] = useState<NotificationItem[]>(initialItems);
  const [readFilter, setReadFilter] = useState<'all' | 'unread'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | NotificationCategory>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyGlobal, setBusyGlobal] = useState<'markAll' | 'clearRead' | 'test' | null>(null);

  const unreadCount = useMemo(
    () => items.filter((i) => !i.is_read).length,
    [items]
  );
  const readCount = items.length - unreadCount;

  const availableCategories = useMemo(() => {
    const set = new Set<NotificationCategory>();
    for (const item of items) set.add(item.category);
    return Array.from(set);
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (readFilter === 'unread' && item.is_read) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      return true;
    });
  }, [items, readFilter, categoryFilter]);

  function notifyHeaderBell() {
    window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
  }

  async function refreshFromSupabase() {
    const supabase = createBrowserClient();
    const { data, error } = await supabase
      .from('notifications')
      .select(COLUMNS)
      .order('created_at', { ascending: false })
      .limit(100);
    if (!error && Array.isArray(data)) {
      setItems(data as NotificationItem[]);
    }
  }

  async function handleToggleRead(item: NotificationItem) {
    setBusyId(item.id);
    const nextRead = !item.is_read;
    const res = await setNotificationReadAction({ id: item.id, isRead: nextRead });
    setBusyId(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not update notification.');
      return;
    }

    setItems((prev) =>
      prev.map((row) =>
        row.id === item.id
          ? {
              ...row,
              is_read: nextRead,
              read_at: nextRead ? new Date().toISOString() : null,
            }
          : row
      )
    );
    notifyHeaderBell();
  }

  async function handleDelete(item: NotificationItem) {
    setBusyId(item.id);
    const res = await deleteNotificationAction({ id: item.id });
    setBusyId(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not delete notification.');
      return;
    }

    setItems((prev) => prev.filter((row) => row.id !== item.id));
    notifyHeaderBell();
    toast.success('Notification removed.');
  }

  async function handleMarkAllRead() {
    setBusyGlobal('markAll');
    const res = await markAllNotificationsReadAction();
    setBusyGlobal(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not mark all as read.');
      return;
    }

    const now = new Date().toISOString();
    setItems((prev) => prev.map((row) => ({ ...row, is_read: true, read_at: now })));
    notifyHeaderBell();
    toast.success('All notifications marked as read.');
  }

  async function handleClearRead() {
    setBusyGlobal('clearRead');
    const res = await clearReadNotificationsAction();
    setBusyGlobal(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not clear read notifications.');
      return;
    }

    setItems((prev) => prev.filter((row) => !row.is_read));
    notifyHeaderBell();
    toast.success('Read notifications cleared.');
  }

  async function handleSendTest() {
    setBusyGlobal('test');
    const res = await sendSelfTestNotificationAction();
    setBusyGlobal(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not send test alert.');
      return;
    }

    await refreshFromSupabase();
    notifyHeaderBell();
    toast.success('Test notification delivered — check the header bell badge.');
  }

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-[#0f2342] p-4 text-white shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            Unread Alerts
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums">{unreadCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Total Shown
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {items.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Read
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700">
            {readCount}
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setReadFilter('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              readFilter === 'all'
                ? 'bg-[#0f2342] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setReadFilter('unread')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              readFilter === 'unread'
                ? 'bg-[#0f2342] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Unread ({unreadCount})
          </button>
          {availableCategories.length > 0 ? (
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'all' | NotificationCategory)
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="all">All Categories</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {NOTIFICATION_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PushAlertsToggle />
          <TestEmailButton />
          <button
            type="button"
            disabled={busyGlobal !== null}
            onClick={handleSendTest}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {busyGlobal === 'test' ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Send className="size-3.5" />
            )}
            Send Test Alert
          </button>
          <button
            type="button"
            disabled={unreadCount === 0 || busyGlobal !== null}
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f2342] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <CheckCheck className="size-3.5" />
            Mark All Read
          </button>
          <button
            type="button"
            disabled={readCount === 0 || busyGlobal !== null}
            onClick={handleClearRead}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            <Trash2 className="size-3.5" />
            Clear Read
          </button>
        </div>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-14 text-center">
          <Bell className="mx-auto size-8 text-slate-400" />
          <p className="mt-2 text-sm font-semibold text-slate-800">
            {readFilter === 'unread' ? 'No unread alerts' : 'No notifications yet'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Click <strong>Send Test Alert</strong> above to verify your bell badge and inbox immediately.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {filtered.map((item) => {
            const busy = busyId === item.id;
            const hasLink = isSafePortalLink(item.link_href);
            return (
              <div
                key={item.id}
                className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between ${
                  item.is_read ? 'bg-white' : 'bg-amber-50/45'
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ${
                      item.is_read
                        ? 'bg-slate-100 text-slate-500'
                        : 'bg-[#0f2342] text-amber-400'
                    }`}
                  >
                    <CategoryIcon category={item.category} />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-slate-900">
                        {item.title}
                      </p>
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${severityBadge(item.severity)}`}
                      >
                        {NOTIFICATION_CATEGORY_LABELS[item.category]}
                      </span>
                      {!item.is_read ? (
                        <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          New
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">
                      {item.body}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {formatNigeriaDateTime(item.created_at)}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-12 sm:pl-0">
                  {hasLink ? (
                    <Link
                      href={item.link_href!}
                      onClick={() => {
                        if (!item.is_read) {
                          void handleToggleRead(item);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Open
                      <ExternalLink className="size-3" />
                    </Link>
                  ) : null}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleRead(item)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {item.is_read ? (
                      <>
                        <MailOpen className="size-3" /> Mark unread
                      </>
                    ) : (
                      <>
                        <Check className="size-3" /> Mark read
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDelete(item)}
                    className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Trash2 className="size-3" /> Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}