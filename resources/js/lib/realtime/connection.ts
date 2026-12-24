import type { RealtimeServer } from '@/types/page';
import { http } from '@inertiajs/react';
import { configureEcho, echo } from '@laravel/echo-react';
import { nameSocket, socketHeader } from '../socketHeader';
import { createStore } from '../store';
import { catchUp } from './catchUp';

let server: RealtimeServer | null = null;

/** Connects to the websocket server the app was given, if any (live updates are off without) */
export function connectRealtime(given: RealtimeServer | null) {
  server = given;
  if (!server) return;
  configureEcho({
    broadcaster: 'reverb',
    key: server.key,
    wsHost: server.host,
    wsPort: server.port,
    wssPort: server.port,
    forceTLS: server.scheme === 'https',
    enabledTransports: ['ws', 'wss'],
  });
  // Where Laravel apps keep it, for inspecting the connection from the console (and
  // tests). Read on demand: the connection opens when something first listens, so guests
  // on the landing page hold none
  Object.defineProperty(window, 'Echo', { get: echo, configurable: true });
}

/** Live updates are on when a websocket server is configured */
export const realtimeEnabled = (): boolean => server !== null;

/** Whether the page hears what is said now: connected to the websocket server */
export const liveConnection = createStore<{ connected: boolean }>({ connected: false });

/** Whether what happens reaches the page by itself now (live updates on, and connected) */
export const hearsLive = (): boolean => realtimeEnabled() && liveConnection.get().connected;

/**
 * How often a connected page notes it still is: back from a gap, the last note says how long
 * it was away (a sleeping device runs no timers, so the note stays as old as the sleep)
 */
const ALIVE_EVERY_MS = 10_000;

let following = false;

/**
 * Opens the connection, once, following it: back after a gap, what was said meanwhile never
 * came, so the page catches up, once. Each request then names this page's connection
 * (X-Socket-ID), so what it changes is announced to all but itself.
 */
export function openConnection() {
  if (following) return;
  following = true;
  const connector = echo().connector;

  let heard = false;
  let aliveAt: number | null = null;
  let alive: number | undefined;
  const follow = (status: string) => {
    const connected = status === 'connected';
    if (connected === liveConnection.get().connected) return;
    liveConnection.set({ connected });
    window.clearInterval(alive);
    if (!connected) return;
    if (heard) catchUp(aliveAt === null ? null : Date.now() - aliveAt);
    heard = true;
    aliveAt = Date.now();
    alive = window.setInterval(() => (aliveAt = Date.now()), ALIVE_EVERY_MS);
  };
  follow(connector.connectionStatus());
  connector.onConnectionChange(follow);

  nameSocket(() => connector.socketId());
  http.onRequest((config) => ({ ...config, headers: { ...config.headers, ...socketHeader() } }));
}

/** How many listen on each private channel: the last to stop leaves it */
const listening = new Map<string, number>();

/**
 * Listens on a private channel, shared with whoever else in the page listens there, until
 * what it returns is called: only these handlers stop, and nobody listening means subscribed
 * no more.
 */
export function listenOn(name: string, handlers: Record<string, (data: never) => void>) {
  openConnection();
  const channel = echo().private(name);
  Object.entries(handlers).forEach(([event, handler]) => channel.listen(event, handler));
  listening.set(name, (listening.get(name) ?? 0) + 1);

  return () => {
    Object.entries(handlers).forEach(([event, handler]) => channel.stopListening(event, handler));
    const left = (listening.get(name) ?? 1) - 1;
    if (left) listening.set(name, left);
    else {
      listening.delete(name);
      echo().leaveChannel(`private-${name}`);
    }
  };
}
