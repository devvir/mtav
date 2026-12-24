import { router } from '@inertiajs/react';

/**
 * How far apart the pages that hear the same thing ask the server for it: each waits a random
 * moment within this, so a change seen by everyone online never reaches the server all at once
 */
export const SPREAD_MS = 2000;

/**
 * An action asked for any number of times within a moment, done once, a random moment
 * (under `spreadMs`) after the first ask.
 */
export function spreadOut(run: () => void, spreadMs: number, random: () => number = Math.random) {
  let waiting: number | undefined;

  return () => {
    waiting ??= window.setTimeout(() => {
      waiting = undefined;
      run();
    }, random() * spreadMs);
  };
}

/**
 * Reloads of the page asked for within a moment, made as one, a random moment later: of
 * every prop any of them named, or of the whole page when one asked for it. Leaving the page
 * meanwhile (its path: details and filters stay on it) drops what was asked for it (the new
 * page came with all of it).
 */
export function reloadSpread({
  reload,
  spreadMs = SPREAD_MS,
  random = Math.random,
  where = () => window.location.pathname,
}: {
  reload: (only?: string[]) => void;
  spreadMs?: number;
  random?: () => number;
  where?: () => string;
}) {
  let asked: Set<string> | 'page' | null = null;
  let page = '';

  const soon = spreadOut(
    () => {
      const what = asked;
      asked = null;
      if (what === null || page !== where()) return;
      reload(what === 'page' ? undefined : [...what]);
    },
    spreadMs,
    random,
  );

  /** Asks for these props (none named: the whole page) */
  return (only?: string[]) => {
    if (only?.length === 0) return;
    if (page !== where()) {
      asked = null;
      page = where();
    }
    if (!only) asked = 'page';
    else if (asked !== 'page') {
      const props: Set<string> = asked ?? new Set();
      only.forEach((prop) => props.add(prop));
      asked = props;
    }
    soon();
  };
}

/** The page's props asked for again, spread out and coalesced (no props: the whole page) */
export const reloadSoon = reloadSpread({
  reload: (only) => (only ? router.reload({ only }) : router.reload()),
});
