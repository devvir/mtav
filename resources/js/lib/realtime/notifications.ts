import type { Notification } from '@/types/models';
import { router, usePage } from '@inertiajs/react';
import { useEffect, useEffectEvent } from 'react';
import { createStore, useStore } from '../store';
import { toast } from '../toasts';
import { followProps } from './catchUp';
import { listenOn, realtimeEnabled } from './connection';
import { reloadSoon } from './spread';

/** A notification as it is pushed: all a page shows of it, in every language */
export interface NotificationSent {
  id: number;
  type: string;
  target: 'private' | 'project' | 'global';
  /** Who caused it: not shown to them, unless addressed to them alone */
  by: number | null;
  /** Sent before and unread again, rather than new */
  again: boolean;
  url: string | null;
  created_at: string;
  text: Record<string, { title: string; message: string }>;
}

/**
 * Whether a pushed notification is one of this person's: never what they caused themselves
 * (unless addressed to them alone)
 */
export const isForReader = (sent: NotificationSent, userId: number) =>
  sent.target === 'private' || sent.by !== userId;

/** The notification in the reader's language (English, should theirs be missing) */
export function inLanguage(sent: NotificationSent, locale: string): Notification {
  const text = sent.text[locale] ?? sent.text.en ?? { title: '', message: '' };
  return {
    id: sent.id,
    type: sent.type,
    ...text,
    url: sent.url,
    read: false,
    created_at: sent.created_at,
  };
}

/** The unread count as the server last gave it (null: signed out) */
type UnreadCount = { unread: number } | null;

/**
 * What arrived since the server gave the count the page holds: counted here, not in the
 * page's props, which a server answer landing at the same moment would overwrite. A newer
 * count from the server includes them, so they count only on the count they arrived over.
 */
const arrived = createStore<{ over: UnreadCount; count: number }>({ over: null, count: 0 });

/** How many are unread: the server's count, and what arrived live since */
export function useUnreadCount(): number {
  const notifications = usePage().props.notifications as UnreadCount;
  const since = useStore(arrived);
  return (notifications?.unread ?? 0) + (since.over === notifications ? since.count : 0);
}

const show = (notification: Notification) =>
  toast({
    tone: 'info',
    live: true,
    title: notification.title,
    message: notification.message,
    href: notification.url,
  });

/**
 * Show notifications as they arrive (the shell, once), and keep the unread counter current:
 * what a page shows of one comes with it, so a notification to everyone online asks the
 * server nothing; the exact count comes again when the bell opens.
 */
export function useLiveNotifications() {
  const { props } = usePage();
  const userId = props.auth.user?.id;
  const superadmin = Boolean(props.auth.user?.is_superadmin);
  const projectId = props.project?.id;
  const locale = props.locale;
  const counted = props.notifications as UnreadCount;

  const onNotification = useEffectEvent((sent: NotificationSent) => {
    if (!userId || !isForReader(sent, userId)) return;

    // A superadmin hears every project they open, theirs or not: whether this one is among
    // their notifications only the server knows (they are few: no crowd to spread)
    if (superadmin && sent.target === 'project') {
      router.reload({
        only: ['notifications', 'recentNotifications'],
        onSuccess: (page) => {
          const recent = page.props.recentNotifications as
            { data: Notification[] } | Notification[] | undefined;
          const found = (Array.isArray(recent) ? recent : recent?.data)?.find(
            (one) => one.id === sent.id,
          );
          if (found) show(found);
        },
      });
      return;
    }

    // Sent again, it may be one this reader never had (they joined after it began), and it was
    // unread already for some: only the server knows, so no toast, and the count is asked for
    if (sent.again) {
      reloadSoon(['notifications']);
      return;
    }
    show(inLanguage(sent, locale));
    arrived.set(({ over, count }) =>
      over === counted ? { over, count: count + 1 } : { over: counted, count: 1 },
    );
  });

  useEffect(() => {
    if (!userId || !realtimeEnabled()) return undefined;

    const channels = [`users.${userId}`];
    if (projectId) channels.push(`projects.${projectId}`);
    if (superadmin) channels.push('superadmins');

    const stops = channels.map((name) => listenOn(name, { '.notification': onNotification }));
    stops.push(followProps(['notifications']));

    return () => stops.forEach((stop) => stop());
  }, [userId, superadmin, projectId]);
}
