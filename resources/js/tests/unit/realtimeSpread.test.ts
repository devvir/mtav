import { reloadSpread, spreadOut } from '@/lib/realtime/spread';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@inertiajs/react', () => ({ router: {} }));

describe('an action spread out', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('waits a random moment within the spread, so pages hearing the same thing ask apart', () => {
    const early = vi.fn();
    const late = vi.fn();
    spreadOut(early, 2000, () => 0.1)();
    spreadOut(late, 2000, () => 0.9)();

    vi.advanceTimersByTime(199);
    expect(early).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(early).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1599);
    expect(late).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(late).toHaveBeenCalledTimes(1);
  });

  it('is done once for every ask within that moment, and again for an ask after it', () => {
    const run = vi.fn();
    const soon = spreadOut(run, 2000, () => 0.5);

    soon();
    soon();
    vi.advanceTimersByTime(500);
    soon();
    vi.advanceTimersByTime(500);
    expect(run).toHaveBeenCalledTimes(1);

    soon();
    vi.advanceTimersByTime(1000);
    expect(run).toHaveBeenCalledTimes(2);
  });
});

describe('reloads spread out', () => {
  let href = 'https://mtav.test/projects/1/families';
  const reload = vi.fn();
  const ask = () => reloadSpread({ reload, spreadMs: 2000, random: () => 1, where: () => href });

  beforeEach(() => {
    vi.useFakeTimers();
    href = 'https://mtav.test/projects/1/families';
  });
  afterEach(() => vi.useRealTimers());

  it('makes one reload of every prop asked for within the moment', () => {
    const reloadSoon = ask();

    reloadSoon(['families']);
    reloadSoon(['units', 'families']);
    reloadSoon(['people']);
    vi.advanceTimersByTime(2000);

    expect(reload).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledWith(['families', 'units', 'people']);
  });

  it('reloads the whole page when one asked for it, whatever the others named', () => {
    const reloadSoon = ask();

    reloadSoon(['families']);
    reloadSoon();
    reloadSoon(['units']);
    vi.advanceTimersByTime(2000);

    expect(reload).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledWith(undefined);
  });

  it('asks nothing for no props', () => {
    ask()([]);
    vi.advanceTimersByTime(2000);

    expect(reload).not.toHaveBeenCalled();
  });

  it('drops what was asked for a page left meanwhile: the new page came with all of it', () => {
    const reloadSoon = ask();

    reloadSoon(['families']);
    href = 'https://mtav.test/projects/1/units';
    vi.advanceTimersByTime(2000);
    expect(reload).not.toHaveBeenCalled();

    reloadSoon(['families']);
    href = 'https://mtav.test/projects/1/events';
    reloadSoon(['events']);
    vi.advanceTimersByTime(2000);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledWith(['events']);
  });
});
