import { router } from '@inertiajs/react';
import { useSyncExternalStore } from 'react';
import { createStore } from './store';

/**
 * Where a visit to another page is heading while it loads (its path), so the navigation
 * lights the place at once and the page shows it is on its way. Visits within a page
 * (details, filters) and sending forms are not trips. Only what shows it listens: the rest
 * of the frame stays put.
 */
const trip = createStore<string | null>(null);

const setTrip = (to: string | null) => {
  if (to !== trip.get()) trip.set(to);
};

let tracking = false;

/** The router's visits followed, once, from the first that shows the trip */
const track = () => {
  if (tracking) return;
  tracking = true;
  router.on('start', ({ detail: { visit } }) => {
    // A page loaded in the background (kept for later, offline) is no trip: nothing
    // arrives to end it, and the page would stay dimmed
    if (visit.prefetch) return;
    if (visit.method === 'get' && visit.url.pathname !== window.location.pathname)
      setTrip(visit.url.pathname);
  });
  router.on('navigate', () => setTrip(null));
  router.on('finish', ({ detail: { visit } }) => !visit.completed && setTrip(null));
};

/** The path of the page a visit is heading to, while it loads */
export function useTrip(): string | null {
  return useSyncExternalStore((notify) => {
    track();
    return trip.subscribe(notify);
  }, trip.get);
}
