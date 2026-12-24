import { refreshChat } from '../chat';
import { reloadSoon, SPREAD_MS, spreadOut } from './spread';

/**
 * Away longer than this, the whole page is asked for again: more than its live parts may have
 * moved
 */
export const LONG_GAP_MS = 60_000;

/**
 * What the page keeps current by listening, each prop with how many keep it (null: the whole
 * page)
 */
const followed = new Map<string | null, number>();

/**
 * Says the page keeps these props current by listening (none: the whole page), until what it
 * returns is called: back after a short gap, only they are asked for again.
 */
export function followProps(props: string[] | null) {
  const keys = props ?? [null];
  keys.forEach((key) => followed.set(key, (followed.get(key) ?? 0) + 1));

  return () =>
    keys.forEach((key) => {
      const left = (followed.get(key) ?? 1) - 1;
      if (left) followed.set(key, left);
      else followed.delete(key);
    });
}

const refreshChatSoon = spreadOut(refreshChat, SPREAD_MS);

/**
 * Back after a gap (of `gapMs`; null when unknown), what was said meanwhile never came: what
 * the page follows is asked for again, spread out like every other reload; after a long gap
 * (or one of unknown length), the whole page.
 */
export function catchUp(gapMs: number | null) {
  const props = [...followed.keys()];
  const whole = gapMs === null || gapMs > LONG_GAP_MS || props.includes(null);
  reloadSoon(whole ? undefined : props.filter((prop): prop is string => prop !== null));
  refreshChatSoon();
}
