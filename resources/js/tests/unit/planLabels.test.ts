import { coversOf, labelSpot, NO_COVERS } from '@/components/plan/labels';
import type { Point } from '@/types/models';

const rect = (x: number, y: number, w: number, h: number): Point[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

describe('where a shape says its name', () => {
  it('says it in its middle when nothing covers it', () => {
    expect(labelSpot(rect(0, 0, 200, 100), 'Park', [])).toEqual([100, 50]);
  });

  it('moves it off a shape drawn over the middle', () => {
    const spot = labelSpot(rect(0, 0, 400, 100), 'Park', [rect(150, 0, 100, 100)]);

    expect(spot).not.toBeNull();
    expect(spot![0] < 150 || spot![0] > 250).toBe(true);
  });

  it('says it nowhere when the gaps are too narrow for it', () => {
    const covers = [rect(0, 0, 95, 100), rect(105, 0, 95, 100)];

    expect(labelSpot(rect(0, 0, 200, 100), 'Green area', covers)).toBeNull();
  });
});

describe('what each shape keeps its name clear of', () => {
  const [a, b, c] = [rect(0, 0, 10, 10), rect(5, 5, 10, 10), rect(20, 0, 10, 10)];

  it('is every shape drawn over it', () => {
    const covers = coversOf([
      { key: 'a', polygon: a },
      { key: 'b', polygon: b },
      { key: 'c', polygon: c },
    ]);

    expect(covers.get('a')).toEqual([b, c]);
    expect(covers.get('b')).toEqual([c]);
    expect(covers.get('c')).toBe(NO_COVERS);
  });

  it('stays the same list for a shape whose covers stayed put, so that only what moved is drawn again', () => {
    const before = coversOf([
      { key: 'a', polygon: a },
      { key: 'b', polygon: b },
      { key: 'c', polygon: c },
    ]);
    const moved = rect(25, 0, 10, 10);

    const after = coversOf(
      [
        { key: 'a', polygon: a },
        { key: 'b', polygon: b },
        { key: 'c', polygon: moved },
      ],
      before,
    );

    expect(after.get('c')).toBe(before.get('c'));
    expect(after.get('b')).not.toBe(before.get('b'));
    expect(after.get('b')).toEqual([moved]);
  });
});
