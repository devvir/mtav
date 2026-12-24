import type { HttpRequestConfig } from '@inertiajs/core';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { reload, toast, refreshChat, requests, connector, publicChannel, page } = vi.hoisted(() => {
  const changes: ((status: string) => void)[] = [];
  return {
    reload: vi.fn(),
    toast: vi.fn(),
    refreshChat: vi.fn(),
    requests: [] as ((config: HttpRequestConfig) => HttpRequestConfig)[],
    publicChannel: { listen: vi.fn() },
    page: {
      props: { project: { id: 1 }, auth: { user: { id: 5 } }, locale: 'en' } as Record<
        string,
        unknown
      >,
    },
    /** The websocket's connection, as the test moves it */
    connector: {
      status: 'connecting',
      socket: undefined as string | undefined,
      connectionStatus() {
        return this.status;
      },
      onConnectionChange: (change: (status: string) => void) => {
        changes.push(change);
        return () => undefined;
      },
      socketId() {
        return this.socket;
      },
      becomes(status: string) {
        this.status = status;
        changes.forEach((change) => change(status));
      },
      reset() {
        changes.length = 0;
        this.status = 'connecting';
        this.socket = undefined;
      },
    },
  };
});

const channel = { listen: vi.fn(), stopListening: vi.fn() };
vi.mock('@inertiajs/react', () => ({
  router: { reload },
  usePage: () => page,
  http: {
    onRequest: (handler: (config: HttpRequestConfig) => HttpRequestConfig) =>
      requests.push(handler),
  },
}));
vi.mock('@laravel/echo-react', () => ({
  configureEcho: vi.fn(),
  echo: () => ({
    connector,
    private: () => channel,
    channel: () => publicChannel,
    leaveChannel: vi.fn(),
  }),
}));
vi.mock('@/lib/toasts', () => ({ toast }));
vi.mock('@/lib/chat', () => ({
  chatState: () => ({}),
  openChat: vi.fn(),
  refreshChat,
  useChatProject: () => ({}),
}));

/** A fresh page: the modules as they load, connected to a websocket server */
const load = async () => {
  vi.resetModules();
  const realtime = await import('@/lib/realtime');
  const { listenOn } = await import('@/lib/realtime/connection');
  const { OPEN_LOTTERY_EVERY_MS } = await import('@/lib/realtime/openLottery');
  const { SPREAD_MS } = await import('@/lib/realtime/spread');
  const { LONG_GAP_MS } = await import('@/lib/realtime/catchUp');
  realtime.connectRealtime({ key: 'k', host: 'h', port: 1, scheme: 'https' });
  return { ...realtime, listenOn, OPEN_LOTTERY_EVERY_MS, SPREAD_MS, LONG_GAP_MS };
};

/** The handler the page gave for an event, on the channel's last listen to it */
const handler = (event: string) =>
  channel.listen.mock.calls.findLast(([name]) => name === event)![1] as (data: unknown) => void;

describe('the connection to the websocket server', { timeout: 30_000 }, () => {
  beforeEach(() => {
    vi.useFakeTimers();
    connector.reset();
    requests.length = 0;
    channel.listen.mockReturnValue(channel);
    channel.stopListening.mockReturnValue(channel);
  });

  afterEach(() => vi.useRealTimers());

  it('asks again, a moment later, for what the page follows once it is back after a short gap: what was said meanwhile never came', async () => {
    const { useProjectChanges, SPREAD_MS } = await load();
    renderHook(() => useProjectChanges({ units: ['units', 'families'], families: ['families'] }));

    connector.becomes('connected');
    vi.advanceTimersByTime(SPREAD_MS);
    expect(reload).not.toHaveBeenCalled();

    connector.becomes('connecting');
    connector.becomes('failed');
    connector.becomes('connected');
    expect(reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SPREAD_MS);

    expect(reload).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledWith({ only: ['families', 'units'] });
    expect(refreshChat).toHaveBeenCalledTimes(1);
  });

  it('asks for the whole page again after a long gap', async () => {
    const { useProjectChanges, SPREAD_MS, LONG_GAP_MS } = await load();
    renderHook(() => useProjectChanges({ families: ['families'] }));

    connector.becomes('connected');
    connector.becomes('failed');
    vi.advanceTimersByTime(LONG_GAP_MS + 1);
    connector.becomes('connected');
    vi.advanceTimersByTime(SPREAD_MS);

    expect(reload).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledWith();
  });

  it('counts a sleep of the device as a gap, though the connection seemed to hold through it', async () => {
    const { useProjectChanges, SPREAD_MS, LONG_GAP_MS } = await load();
    renderHook(() => useProjectChanges({ families: ['families'] }));

    connector.becomes('connected');
    vi.advanceTimersByTime(LONG_GAP_MS * 2);
    // Asleep: no timer runs, and the clock moves on
    vi.setSystemTime(Date.now() + LONG_GAP_MS * 2);
    connector.becomes('connecting');
    connector.becomes('connected');
    vi.advanceTimersByTime(SPREAD_MS);

    expect(reload).toHaveBeenCalledWith();
  });

  it("names the page's connection on each request, so what it changes is not announced back to it", async () => {
    const { listenOn } = await load();
    listenOn('projects.1', { '.changed': vi.fn() });
    const headers = () =>
      requests.reduce((config, handler) => handler(config), {
        method: 'post',
        url: '/families',
        headers: { Accept: 'text/html' },
      } as HttpRequestConfig).headers;

    expect(headers()).toEqual({ Accept: 'text/html' });

    connector.socket = '1234.5678';
    expect(headers()).toEqual({ Accept: 'text/html', 'X-Socket-ID': '1234.5678' });
  });

  it("reloads what changed a moment later, the person's own change from another tab or device included", async () => {
    const { useProjectChanges, SPREAD_MS } = await load();
    renderHook(() => useProjectChanges({ families: ['families'], people: ['families', 'people'] }));
    const onChange = handler('.changed');

    onChange({ resource: 'families', action: 'updated', id: 3, by: 5 });
    onChange({ resource: 'people', action: 'created', id: 4, by: 2 });
    onChange({ resource: 'events', action: 'created', id: 9, by: 2 });
    expect(reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SPREAD_MS);

    expect(reload).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledWith({ only: ['families', 'people'] });
  });
});

describe('notifications as they arrive', { timeout: 30_000 }, () => {
  const sent = (more: object = {}) => ({
    id: 7,
    type: 'lottery_completed',
    target: 'project',
    by: null,
    again: false,
    url: '/projects/1/lottery',
    created_at: '2026-12-24T10:00:00.000000Z',
    text: {
      en: { title: 'The lottery is done', message: 'See the results.' },
      es_UY: { title: 'Terminó el sorteo', message: 'Mirá los resultados.' },
    },
    ...more,
  });

  beforeEach(() => {
    vi.useFakeTimers();
    connector.reset();
    page.props = { project: { id: 1 }, auth: { user: { id: 5 } }, locale: 'es_UY' };
    channel.listen.mockReturnValue(channel);
    channel.stopListening.mockReturnValue(channel);
  });

  afterEach(() => vi.useRealTimers());

  it("shows one in the reader's language and counts it, asking the server nothing", async () => {
    const { useLiveNotifications, SPREAD_MS } = await load();
    renderHook(() => useLiveNotifications());

    handler('.notification')(sent());
    vi.advanceTimersByTime(SPREAD_MS);

    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Terminó el sorteo', href: '/projects/1/lottery' }),
    );
    expect(reload).not.toHaveBeenCalled();
  });

  it('counts what arrives over the count the server gave, until the server gives a newer one', async () => {
    const { useLiveNotifications, useUnreadCount } = await load();
    page.props.notifications = { unread: 3 };
    renderHook(() => useLiveNotifications());
    const count = renderHook(() => useUnreadCount());

    act(() => handler('.notification')(sent()));
    act(() => handler('.notification')(sent({ id: 8 })));
    count.rerender();
    expect(count.result.current).toBe(5);

    // The server's newer count includes them
    page.props = { ...page.props, notifications: { unread: 5 } };
    count.rerender();
    expect(count.result.current).toBe(5);
  });

  it('shows none of what the reader caused, unless addressed to them alone', async () => {
    const { useLiveNotifications } = await load();
    renderHook(() => useLiveNotifications());

    handler('.notification')(sent({ by: 5 }));
    expect(toast).not.toHaveBeenCalled();

    handler('.notification')(sent({ by: 5, target: 'private' }));
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it('asks for the count, a moment later, of one sent again, and shows no toast: the reader may never have had it', async () => {
    const { useLiveNotifications, SPREAD_MS } = await load();
    renderHook(() => useLiveNotifications());

    handler('.notification')(sent({ again: true }));
    vi.advanceTimersByTime(SPREAD_MS);

    expect(toast).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledWith({ only: ['notifications'] });
  });

  it("asks the server whether a project's is a superadmin's: they hear projects they are not in", async () => {
    page.props = {
      project: { id: 1 },
      auth: { user: { id: 5, is_superadmin: true } },
      locale: 'en',
    };
    const { useLiveNotifications } = await load();
    renderHook(() => useLiveNotifications());

    handler('.notification')(sent());

    expect(toast).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledWith(
      expect.objectContaining({ only: ['notifications', 'recentNotifications'] }),
    );
  });
});

describe("an open lottery's page", { timeout: 30_000 }, () => {
  beforeEach(() => {
    vi.useFakeTimers();
    connector.reset();
  });

  afterEach(() => vi.useRealTimers());

  it('asks the server now and then only while it cannot be told', async () => {
    const { useOpenLotteryChanges, OPEN_LOTTERY_EVERY_MS, SPREAD_MS } = await load();
    connector.becomes('connected');
    renderHook(() => useOpenLotteryChanges('grand-lottery'));

    vi.advanceTimersByTime(OPEN_LOTTERY_EVERY_MS * 3);
    expect(reload).not.toHaveBeenCalled();

    connector.becomes('failed');
    vi.advanceTimersByTime(OPEN_LOTTERY_EVERY_MS * 2 + SPREAD_MS);
    expect(reload).toHaveBeenCalledTimes(2);

    // Back: once for what it missed, and no more asking
    connector.becomes('connected');
    vi.advanceTimersByTime(OPEN_LOTTERY_EVERY_MS * 3);
    expect(reload).toHaveBeenCalledTimes(3);
    expect(reload).toHaveBeenLastCalledWith();
  });

  it('reloads a moment after it is told, every guest at a moment of their own', async () => {
    const { useOpenLotteryChanges, SPREAD_MS } = await load();
    connector.becomes('connected');
    renderHook(() => useOpenLotteryChanges('grand-lottery'));
    const onChange = publicChannel.listen.mock.calls.findLast(([name]) => name === '.changed')![1];

    onChange();
    onChange();
    vi.advanceTimersByTime(SPREAD_MS);

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('asks now and then on a server with no live updates', async () => {
    vi.resetModules();
    const { useOpenLotteryChanges } = await import('@/lib/realtime');
    const { OPEN_LOTTERY_EVERY_MS } = await import('@/lib/realtime/openLottery');
    const { SPREAD_MS } = await import('@/lib/realtime/spread');
    renderHook(() => useOpenLotteryChanges('grand-lottery'));

    vi.advanceTimersByTime(OPEN_LOTTERY_EVERY_MS * 2 + SPREAD_MS);

    expect(reload).toHaveBeenCalledTimes(2);
  });
});
