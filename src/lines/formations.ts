/**
 * What the five lines of the page can draw. Every formation gives each line the same number of
 * points, so any two can be blended point by point while the page is scrolled from one to the next.
 *
 * Coordinates are pixels, y downwards.
 */
import type { Row } from '../maths/changes.ts';
import { TUNED, type TunedPartial } from '../maths/partials.ts';
import { HEIGHT, type Point, type Section } from '../maths/profile.ts';
import { BAR_PAIRS } from '../maths/strobe.ts';

export const POINTS = 361;

/** From the top of the page down, as a musician would write them. */
export const HIGHEST_FIRST: readonly TunedPartial[] = [...TUNED].reverse();

export interface Line {
  x: Float32Array;
  y: Float32Array;
  width: number;
  /** 0 is a whole line, 1 is half bars and half gaps. */
  bars: number;
  /** Turns of the pattern along the line, 0 to 1. Only bars show it. */
  turn: number;
}

export type Formation = Record<TunedPartial, Line>;

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The lines run past the edges of the window by this much. */
const OVER = 40;

/** Weight of a line on the first screen, in pixels at full size. The deeper the tone, the heavier. */
export const WEIGHT: Readonly<Record<TunedPartial, number>> = {
  nominal: 3,
  quint: 7,
  tierce: 12,
  prime: 17,
  hum: 23,
};

export function each<T>(make: (partial: TunedPartial, index: number) => T): Record<TunedPartial, T> {
  return Object.fromEntries(HIGHEST_FIRST.map((partial, i) => [partial, make(partial, i)])) as Record<
    TunedPartial,
    T
  >;
}

function line(width: number, place: (share: number, i: number) => readonly [number, number]): Line {
  const x = new Float32Array(POINTS);
  const y = new Float32Array(POINTS);
  for (let i = 0; i < POINTS; i++) {
    const [px, py] = place(i / (POINTS - 1), i);
    x[i] = px;
    y[i] = py;
  }
  return { x, y, width, bars: 0, turn: 0 };
}

export interface Wave {
  /** Pixels from the middle to the crest. */
  height: number;
  /** Radians. */
  phase: number;
  /** Where the line was touched, 0 to 1 across the window. */
  from: number;
  /** How far the wave has run from there, in window widths. */
  reach: number;
}

/** Whole waves across the window: in the ratio of the partials, from two for the hum. */
export const WAVES: Readonly<Record<TunedPartial, number>> = {
  hum: 2,
  prime: 4,
  tierce: 4.8,
  quint: 6,
  nominal: 8,
};

/** Straight across the window at the given heights, swinging where a wave is given. */
export function level(
  across: number,
  heights: Readonly<Record<TunedPartial, number>>,
  scale: number,
  waves?: Readonly<Record<TunedPartial, Wave>>,
): Formation {
  // On a narrow window all five are drawn out by the same factor.
  const crowd = Math.max(0.4, Math.min(1, across / 1100));
  return each((partial) =>
    line(WEIGHT[partial] * scale, (share) => {
      const x = -OVER + share * (across + 2 * OVER);
      const wave = waves?.[partial];
      if (!wave || wave.height < 0.05) return [x, heights[partial]];
      const at = x / across;
      const front = Math.max(0, Math.min(1, (wave.reach - Math.abs(at - wave.from)) * 5));
      return [
        x,
        heights[partial] +
          wave.height *
            front *
            Math.sin(2 * Math.PI * WAVES[partial] * crowd * (at - wave.from) - wave.phase),
      ];
    }),
  );
}

/**
 * Where the metal of each partial lies, as heights above the lip in lip diameters. The bands meet
 * half way between the middles of the shapes in maths/tuning.ts.
 */
export const METAL: Readonly<Record<TunedPartial, readonly [low: number, high: number]>> = {
  nominal: [0, 0.1175],
  tierce: [0.1175, 0.235],
  prime: [0.235, 0.37],
  hum: [0.37, 0.51],
  quint: [0.51, HEIGHT],
};

function radiusAt(outside: readonly Point[], z: number): number {
  for (let i = 1; i < outside.length; i++) {
    const a = outside[i - 1];
    const b = outside[i];
    if (a && b && z <= b.z) return a.r + ((b.r - a.r) * (z - a.z)) / (b.z - a.z || 1);
  }
  return 0;
}

/** Points at equal steps along a path. */
function evenly(path: readonly (readonly [number, number])[]): (share: number) => readonly [number, number] {
  const lengths = [0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    lengths.push((lengths[i - 1] ?? 0) + (a && b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0));
  }
  const total = lengths.at(-1) ?? 0;
  let i = 1;
  return (share) => {
    const want = share * total;
    while (i < path.length - 1 && (lengths[i] ?? 0) < want) i++;
    const a = path[i - 1] ?? [0, 0];
    const b = path[i] ?? a;
    const from = lengths[i - 1] ?? 0;
    const t = Math.min(1, (want - from) / ((lengths[i] ?? 0) - from || 1));
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
}

/**
 * The bell from the side. Each line comes in at the lower edge of its band, climbs the wall as far
 * as its metal goes, crosses the bell and comes down the other side. The quint goes over the crown.
 */
export function bell(
  across: number,
  section: Section,
  place: { middle: number; lip: number; size: number },
  scale: number,
): Formation {
  const { outside } = section;
  return each((partial) => {
    const [low, high] = METAL[partial];
    const wall: Point[] = [
      { r: radiusAt(outside, low), z: low },
      ...outside.filter((point) => point.z > low && point.z < high),
    ];
    if (high < HEIGHT) wall.push({ r: radiusAt(outside, high), z: high });
    else wall.push({ r: 0, z: HEIGHT });
    const at = ({ r, z }: Point, side: 1 | -1): readonly [number, number] => [
      place.middle + side * r * place.size,
      place.lip - z * place.size,
    ];
    const start = place.lip - low * place.size;
    const path = [
      [-OVER, start] as const,
      ...wall.map((point) => at(point, -1)),
      ...[...wall].reverse().map((point) => at(point, 1)),
      [across + OVER, start] as const,
    ];
    const along = evenly(path);
    return line(Math.max(3, WEIGHT[partial] * 0.62 * scale), along);
  });
}

/** Radii of the strobe disc, as shares of its own radius. */
export const RINGS: Readonly<Record<TunedPartial, { inner: number; outer: number }>> = {
  hum: { inner: 0.46, outer: 0.552 },
  prime: { inner: 0.566, outer: 0.66 },
  tierce: { inner: 0.674, outer: 0.77 },
  quint: { inner: 0.784, outer: 0.88 },
  nominal: { inner: 0.894, outer: 1 },
};

/**
 * Five rings of bars. The lines are closed at the bottom, so that a line coming from above bends
 * down at both ends. The bars stand in the ratio of the partials, see maths/strobe.ts.
 */
export function rings(
  middle: { x: number; y: number; radius: number },
  turns: Readonly<Record<TunedPartial, number>>,
): Formation {
  return each((partial) => {
    const { inner, outer } = RINGS[partial];
    const radius = ((inner + outer) / 2) * middle.radius;
    const ring = line((outer - inner) * middle.radius, (share) => {
      const angle = Math.PI / 2 + share * 2 * Math.PI;
      return [middle.x + radius * Math.cos(angle), middle.y + radius * Math.sin(angle)];
    });
    return { ...ring, bars: 1, turn: turns[partial] };
  });
}

/** Five bells changing places. Each line is the path of one bell, time runs to the right. */
export function weave(
  across: number,
  rows: readonly Row[],
  box: Box,
  step: number,
  shift: number,
  scale: number,
): Formation {
  const lane = box.height / 5;
  return each((partial, i) => {
    const bell = i + 1;
    const places = rows.map((row) => row.indexOf(bell));
    return line(WEIGHT[partial] * scale, (share) => {
      const x = -OVER + share * (across + 2 * OVER);
      const at = Math.max(0, Math.min(rows.length - 1, (x - box.left + shift) / step));
      const before = Math.floor(at);
      const from = places[before] ?? i;
      const to = places[Math.min(rows.length - 1, before + 1)] ?? from;
      // Straight while the row strikes, then across to the next place.
      const t = Math.max(0, Math.min(1, (at - before - 0.25) / 0.5));
      const smooth = t * t * (3 - 2 * t);
      return [x, box.top + (from + (to - from) * smooth + 0.5) * lane];
    });
  });
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

export function blend(a: Formation, b: Formation, t: number): Formation {
  if (t <= 0) return a;
  if (t >= 1) return b;
  return each((partial) => {
    const from = a[partial];
    const to = b[partial];
    const x = new Float32Array(POINTS);
    const y = new Float32Array(POINTS);
    for (let i = 0; i < POINTS; i++) {
      x[i] = mix(from.x[i] ?? 0, to.x[i] ?? 0, t);
      y[i] = mix(from.y[i] ?? 0, to.y[i] ?? 0, t);
    }
    return {
      x,
      y,
      width: mix(from.width, to.width, t),
      bars: mix(from.bars, to.bars, t),
      turn: from.bars > to.bars ? from.turn : to.turn,
    };
  });
}

export function lengthOf({ x, y }: Line): number {
  let sum = 0;
  for (let i = 1; i < POINTS; i++) {
    sum += Math.hypot((x[i] ?? 0) - (x[i - 1] ?? 0), (y[i] ?? 0) - (y[i - 1] ?? 0));
  }
  return sum;
}

/** Dash pattern of a barred line, in pixels: bar, gap and offset. */
export function dashes(partial: TunedPartial, line: Line): { bar: number; gap: number; offset: number } {
  const pair = lengthOf(line) / BAR_PAIRS[partial];
  const gap = (pair / 2) * line.bars;
  return { bar: pair - gap, gap, offset: -line.turn * BAR_PAIRS[partial] * pair };
}
