import type { CSSProperties } from 'react';

/** One of what an open lottery gives out */
export interface OpenItem {
  id: number;
  name: string;
}

/** Someone taking part, with what they got once it ran */
export interface OpenPerson {
  id: number;
  name: string;
  ranked: boolean;
  item: string | null;
}

/** Names as people type them, a long one with no spaces included: they wrap, never overflow */
export const WRAPS: CSSProperties = { minWidth: 0, overflowWrap: 'anywhere' };
