'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Bell,
  BellRing,
  CheckCheck,
  ClipboardList,
  FileText,
  HardHat,
  Images,
  Inbox,
  Loader2,
  ShieldCheck,
  Truck,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import {
  markAllNotificationsReadAction,
  setNotificationReadAction,
} from '@/features/notifications/actions';
import { formatNigeriaDateTime } from '@/lib/datetime';
import {
  isNotificationSoundEnabled,
  playNotificationPing,
  setNotificationSoundEnabled,
  unlockNotificationAudio,
} from '@/lib/notification-sound';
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

function severityDot(severity: NotificationSeverity): string {
  switch (severity) {
    case 'success':
      return 'bg-emerald-500';
    case 'warning':
      return 'bg-amber-500';
    case 'urgent':
      return 'bg-red-500';
    default:
      return 'bg-sky-500';
  }
}

export function NotificationBell() {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const openRef = useRef(false);
  const initializedRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());

  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    const enabled = isNotificationSoundEnabled();
    queueMicrotask(() => setSoundEnabled(enabled));

    const unlock = () => {
      if (unlockNotificationAudio()) {
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('touchstart', unlock);
        window.removeEventListener('keydown', unlock);
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const announceNewAlert = useCallback(
    (alert: NotificationItem) => {
      playNotificationPing(alert.severity);
      toast(alert.title, {
        description: alert.body,
        action: isSafePortalLink(alert.link_href)
          ? {
              label: 'Open',
              onClick: () => router.push(alert.link_href!),
            }
          : undefined,
      });
    },
    [router]
  );

  const loadSummary = useCallback(
    async (includeList: boolean, detectNew: boolean) => {
      try {
        const supabase = createBrowserClient();
        const countRes = await supabase
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('is_read', false);

        if (countRes.error) {
          if (
            countRes.error.code === 'PGRST205' ||
            countRes.error.code === '42P01'
          ) {
            setTableMissing(true);
          }
          return;
        }

        setTableMissing(false);
        setUnreadCount(countRes.count ?? 0);

        const needRows = includeList || !initializedRef.current || detectNew;
        if (!needRows) return;

        if (includeList) setLoading(true);
        const listRes = await supabase
          .from('notifications')
          .select(COLUMNS)
          .order('created_at', { ascending: false })
          .limit(includeList ? 10 : 5);

        if (!listRes.error && Array.isArray(listRes.data)) {
          const rows = listRes.data as NotificationItem[];
          if (!initializedRef.current) {
            for (const row of rows) seenIdsRef.current.add(row.id);
            initializedRef.current = true;
          } else if (detectNew) {
            const freshUnread = rows.filter(
              (row) => !seenIdsRef.current.has(row.id) && !row.is_read
            );
            for (const row of rows) seenIdsRef.current.add(row.id);
            const newest = freshUnread[0];
            if (newest) {
              announceNewAlert(newest);
            }
          } else {
            for (const row of rows) seenIdsRef.current.add(row.id);
          }

          if (includeList || openRef.current) {
            setItems(rows);
          }
        }
        if (includeList) setLoading(false);
      } catch {
        setLoading(false);
      }
    },
    [announceNewAlert]
  );

  useEffect(() => {
    let active = true;
    const supabase = createBrowserClient();
    let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;

    void loadSummary(false, false);

    // Real-time push while app/tab is open
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!active || !data.user) return;
        const userId = data.user.id;
        realtimeChannel = supabase
          .channel(`notifications:${userId}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'notifications',
              filter: `recipient_id=eq.${userId}`,
            },
            (payload) => {
              const incoming = payload.new as NotificationItem | undefined;
              if (!incoming?.id || seenIdsRef.current.has(incoming.id)) return;
              seenIdsRef.current.add(incoming.id);
              initializedRef.current = true;

              if (!incoming.is_read) {
                setUnreadCount((prev) => prev + 1);
                announceNewAlert(incoming);
              }
              setItems((prev) => [incoming, ...prev].slice(0, 10));
            }
          )
          .subscribe();
      })
      .catch(() => undefined);

    // 10s fallback polling while tab is visible (covers paused sockets / mobile wake)
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadSummary(openRef.current, true);
      }
    }, 10_000);

    const onFocus = () => {
      void loadSummary(openRef.current, true);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadSummary(openRef.current, true);
      }
    };
    const onChanged = () => {
      void loadSummary(openRef.current, false);
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);

    return () => {
      active = false;
      if (realtimeChannel) {
        void supabase.removeChannel(realtimeChannel);
      }
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    };
  }, [announceNewAlert, loadSummary]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function handleToggle() {
    unlockNotificationAudio();
    const next = !open;
    setOpen(next);
    if (next) {
      void loadSummary(true, false);
    }
  }

  function handleSoundToggle() {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setNotificationSoundEnabled(next);
    if (next) {
      unlockNotificationAudio();
      playNotificationPing('info', { force: true });
      toast.success('Notification sound enabled on this device.');
    } else {
      toast.info('Notification sound muted on this device.');
    }
  }

  function handleTestPing() {
    unlockNotificationAudio();
    playNotificationPing('warning', { force: true });
    toast('Ping test active', {
      description: 'Sound & vibration (on supported Android devices) triggered.',
    });
  }

  async function handleItemClick(item: NotificationItem) {
    if (!item.is_read) {
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, is_read: true } : row))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      await setNotificationReadAction({ id: item.id, isRead: true });
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
    }
    setOpen(false);
    if (isSafePortalLink(item.link_href)) {
      router.push(item.link_href);
    } else {
      router.push('/portal/notifications');
    }
  }

  async function handleMarkAllRead() {
    setMarkingAll(true);
    const res = await markAllNotificationsReadAction();
    setMarkingAll(false);
    if (res.ok) {
      setItems((prev) => prev.map((row) => ({ ...row, is_read: true })));
      setUnreadCount(0);
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Notifications'
        }
        aria-expanded={open}
        className="relative inline-flex size-9 items-center justify-center rounded-md border border-border bg-white text-brand-navy transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-navy"
      >
        <Bell className="size-4" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="absolute -top-1.5 -right-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1 py-0.5 text-[10px] font-bold leading-none text-white shadow-xs tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Recent notifications"
          className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+4.25rem)] z-50 flex max-h-[calc(100dvh-5.25rem)] flex-col overflow-hidden rounded-xl border border-border bg-white shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:block sm:w-96 sm:max-h-none"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border bg-slate-50 px-4 py-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-brand-navy">
              Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSoundToggle}
                aria-label={soundEnabled ? 'Mute ping sound' : 'Unmute ping sound'}
                title={soundEnabled ? 'Ping sound ON' : 'Ping sound OFF'}
                className="inline-flex size-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              >
                {soundEnabled ? (
                  <Volume2 className="size-3.5 text-emerald-700" />
                ) : (
                  <VolumeX className="size-3.5 text-slate-400" />
                )}
              </button>
              {unreadCount > 0 ? (
                <button
                  type="button"
                  disabled={markingAll}
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-navy hover:text-brand-gold disabled:opacity-50"
                >
                  <CheckCheck className="size-3.5" />
                  Mark all read
                </button>
              ) : null}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-border/70 sm:max-h-96">
            {tableMissing ? (
              <div className="p-4 text-xs text-amber-800">
                Run the Phase 20 SQL migration in Supabase to activate notifications.
              </div>
            ) : loading && items.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Loading alerts...
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                You are all caught up — no notifications yet.
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleItemClick(item)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                    item.is_read ? 'bg-white' : 'bg-amber-50/50'
                  }`}
                >
                  <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-navy/10 text-brand-navy">
                    <CategoryIcon category={item.category} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      {!item.is_read ? (
                        <span
                          className={`inline-block size-2 shrink-0 rounded-full ${severityDot(item.severity)}`}
                          aria-label="Unread"
                        />
                      ) : null}
                      <p className="truncate text-xs font-bold text-slate-900">
                        {item.title}
                      </p>
                    </div>
                    <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                      {item.body}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {NOTIFICATION_CATEGORY_LABELS[item.category]} &middot;{' '}
                      {formatNigeriaDateTime(item.created_at)}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border bg-slate-50 px-4 py-2">
            <button
              type="button"
              onClick={handleTestPing}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-brand-navy"
            >
              <BellRing className="size-3.5" />
              Test ping
            </button>
            <Link
              href="/portal/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-brand-navy hover:text-brand-gold"
            >
              Open full inbox &rarr;
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}