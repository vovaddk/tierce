/**
 * Change ringing. A row is the order in which the bells strike; every bell moves at most one place
 * between rows. Which bells stay still ("make places") is written as place notation:
 * Central Council of Church Bell Ringers, Framework for Method Ringing, appendix A,
 * https://framework.cccbr.org.uk/latest/placenotation.html
 */

export const BELL_COUNTS = [4, 5, 6] as const;
export type BellCount = (typeof BELL_COUNTS)[number];

export const METHODS = ['hunt', 'bob'] as const;
export type Method = (typeof METHODS)[number];

export type Row = readonly number[];

/**
 * Plain Hunt: the same two changes in turn. Plain Bob: the same, but seconds place at the lead end
 * instead of the outside places, which is what makes the work different for every lead.
 * Plain Bob Minor is -16-16-16,12: https://complib.org/method/11349
 */
export function placeNotation(method: Method, bells: BellCount): string[] {
  const odd = bells % 2 === 1;
  const cross = odd ? String(bells) : '-';
  const outside = odd ? '1' : `1${bells}`;
  const hunt = Array.from({ length: bells * 2 }, (_, i) => (i % 2 === 0 ? cross : outside));
  if (method === 'hunt') return hunt;
  return [...hunt.slice(0, -1), odd ? `12${bells}` : '12'];
}

export function rounds(bells: number): Row {
  return Array.from({ length: bells }, (_, i) => i + 1);
}

/** Swap every neighbouring pair that is not told to make a place. */
export function applyChange(row: Row, notation: string): Row {
  const places = notation === '-' ? [] : Array.from(notation, Number);
  const next = [...row];
  for (let place = 1; place <= row.length; place++) {
    if (places.includes(place)) continue;
    const a = row[place - 1];
    const b = row[place];
    if (a === undefined || b === undefined) throw new Error(`"${notation}" leaves a bell with no partner`);
    next[place - 1] = b;
    next[place] = a;
    place++;
  }
  return next;
}

/** One plain course: from rounds back to rounds, both included. */
export function plainCourse(method: Method, bells: BellCount): Row[] {
  const notation = placeNotation(method, bells);
  const start = rounds(bells);
  const rows: Row[] = [start];
  let row = start;
  do {
    for (const change of notation) {
      row = applyChange(row, change);
      rows.push(row);
    }
  } while (!sameRow(row, start));
  return rows;
}

export function sameRow(a: Row, b: Row): boolean {
  return a.length === b.length && a.every((bell, i) => bell === b[i]);
}

const MAJOR = [0, 2, 4, 5, 7, 9] as const;

/** Semitones of a bell above the tenor (the highest number, the lowest note), in a major scale. */
export function semitonesAboveTenor(bell: number, bells: number): number {
  return MAJOR[bells - bell] ?? 0;
}

/**
 * When every bell of every row strikes, in seconds. After two rows (handstroke and backstroke)
 * English ringers leave the space of one blow.
 */
export function strikeTimes(rows: readonly Row[], gap: number): { bell: number; row: number; at: number }[] {
  return rows.flatMap((row, r) =>
    row.map((bell, place) => ({
      bell,
      row: r,
      at: gap * (r * row.length + place + Math.floor(r / 2)),
    })),
  );
}
