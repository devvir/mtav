import { echo } from '@laravel/echo-react';
import { useEffect } from 'react';
import { followProps } from './catchUp';
import { hearsLive, liveConnection, openConnection, realtimeEnabled } from './connection';
import { reloadSoon } from './spread';

/** How often an open lottery's page asks, while it cannot be told (exported for its tests) */
export const OPEN_LOTTERY_EVERY_MS = 15000;

/**
 * Keep an open lottery's page current: a random moment after it is told (every guest hears
 * it at once), and by asking now and then only while it cannot be (its connection lost, or a
 * server with none).
 */
export function useOpenLotteryChanges(slug: string) {
  useEffect(() => {
    const reload = () => reloadSoon();
    let every: number | undefined;
    const askWhileDeaf = () => {
      const deaf = !hearsLive();
      if (deaf && every === undefined) every = window.setInterval(reload, OPEN_LOTTERY_EVERY_MS);
      if (!deaf && every !== undefined) {
        window.clearInterval(every);
        every = undefined;
      }
    };

    let stopFollowing: () => void = () => undefined;
    if (realtimeEnabled()) {
      openConnection();
      echo().channel(`open-lottery.${slug}`).listen('.changed', reload);
      const stopAsking = liveConnection.subscribe(askWhileDeaf);
      const stopCatchingUp = followProps(null);
      stopFollowing = () => {
        stopAsking();
        stopCatchingUp();
      };
    }
    askWhileDeaf();

    return () => {
      window.clearInterval(every);
      stopFollowing();
      if (realtimeEnabled()) echo().leaveChannel(`open-lottery.${slug}`);
    };
  }, [slug]);
}
