import { usePage } from '@inertiajs/react';
import { useEffect, useEffectEvent } from 'react';
import { chatState, openChat, refreshChat, useChatProject } from '../chat';
import { route, routeIs } from '../route';
import { toast } from '../toasts';
import { _ } from '../translations';
import { unreadCount } from '../unreadCount';
import { followProps } from './catchUp';
import { listenOn, realtimeEnabled } from './connection';
import { reloadSoon, spreadOut } from './spread';

interface MessageArrived {
  conversation_id: number;
  message_id: number;
  by: number | null;
  author: string | null;
  from_assistant: boolean;
}

interface MessageChanged {
  conversation_id: number;
  by: number | null;
  /** Deleted, rather than edited */
  removed: boolean;
}

/** The chat's list of conversations, asked for a moment apart by each of those it moves for */
const LIST_SPREAD_MS = 3000;
const refreshListSoon = spreadOut(refreshChat, LIST_SPREAD_MS);

const unread = unreadCount();

/**
 * Chat messages as they arrive (the shell, once): on the chat's page, its conversations
 * and the one open (read as it shows); anywhere else, the chat's count of the unread, and
 * a toast saying who wrote. In a busy group nobody asks the server more than what they
 * see needs: the conversation in sight at once, the rest a moment later, and the count
 * only if it can move (a moment later too).
 */
export function useLiveMessages() {
  const userId = usePage().props.auth.user?.id;
  // Whichever chat the page holds: the project's, one framing the person's own pages, or theirs
  const { project, account, prop } = useChatProject();
  const chatting = Boolean(project?.can.chat || account);
  const chatKey = project?.id ?? 0;
  const onMessage = useEffectEvent((message: MessageArrived) => {
    if (message.by === userId) return;

    const { open, conversation } = chatState();
    const inChat = open || routeIs('chat.*', 'account.chat.*');

    if (inChat && conversation === message.conversation_id) {
      unread.inSight(message.conversation_id);
      refreshChat();
      return;
    }

    refreshListSoon();
    if (unread.arrives(message.conversation_id)) reloadSoon([prop]);

    // Already in sight: the list it comes to
    if (inChat && !conversation) return;

    // The window opens on it where there is one; on phones the chat has its own page
    const withWindow = window.matchMedia('(min-width: 48em)').matches;
    toast({
      tone: 'info',
      live: true,
      message:
        message.author || message.from_assistant
          ? _('New message from {name}', { name: message.author ?? _('Assistant') })
          : _('New message'),
      onClick: withWindow ? () => openChat(message.conversation_id) : undefined,
      href: withWindow
        ? null
        : project
          ? route('chat.show', { project: project.id, conversation: message.conversation_id })
          : route('account.chat.index'),
    });
  });

  // A message edited or deleted (on any page, the writer's others too): what shows it asks
  // again, the conversation in sight at once; deleted, it may have been what was unread
  const onChanged = useEffectEvent((changed: MessageChanged) => {
    const { open, conversation } = chatState();
    const inChat = open || routeIs('chat.*', 'account.chat.*');

    if (inChat && conversation === changed.conversation_id) return refreshChat();
    if (inChat) return refreshListSoon();
    if (changed.removed && (known ?? 0) > 0) reloadSoon([prop]);
    return undefined;
  });

  const known = project ? project.unread_messages : account?.unread;
  useEffect(() => unread.reset, [chatKey]);
  useEffect(() => unread.known(known), [known]);

  // Listened to again for each chat the page holds
  useEffect(() => {
    if (!userId || !chatting || !realtimeEnabled()) return undefined;
    const stopListening = listenOn(`users.${userId}`, {
      '.message': onMessage,
      '.message-changed': onChanged,
    });
    const stopFollowing = followProps([prop]);
    return () => {
      stopListening();
      stopFollowing();
    };
  }, [userId, chatKey, chatting, prop]);
}
