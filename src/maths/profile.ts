/**
 * The section of a bell, drawn once and used for the SVG section, the 3D lathe and the check that
 * the drawn metal weighs what the formula in size.ts says.
 *
 * Unit of length: the lip diameter. Classic proportions: height about three quarters of the
 * diameter and shoulder about half of it (US patent 3,683,845, describing the common church bell),
 * sound bow about 1/13 (see size.ts). The curve between those points is my own drawing.
 */

export interface Point {
  /** Distance from the axis. */
  r: number;
  /** Height above the lip. */
  z: number;
}

/** Outside of the bell from the lip to the middle of the crown. */
const OUTSIDE: readonly Point[] = [
  { r: 0.5, z: 0 },
  { r: 0.4955, z: 0.022 },
  { r: 0.474, z: 0.062 },
  { r: 0.44, z: 0.112 },
  { r: 0.399, z: 0.18 },
  { r: 0.361, z: 0.26 },
  { r: 0.329, z: 0.35 },
  { r: 0.306, z: 0.44 },
  { r: 0.29, z: 0.53 },
  { r: 0.279, z: 0.61 },
  { r: 0.27, z: 0.67 },
  { r: 0.248, z: 0.712 },
  { r: 0.205, z: 0.735 },
  { r: 0.12, z: 0.746 },
  { r: 0, z: 0.75 },
];

/** Wall thickness as a fraction of the sound bow, by height above the lip. */
const THICKNESS: readonly (readonly [z: number, share: number])[] = [
  [0, 0.5],
  [0.022, 0.8],
  [0.062, 1],
  [0.112, 0.92],
  [0.18, 0.64],
  [0.26, 0.47],
  [0.35, 0.39],
  [0.44, 0.355],
  [0.53, 0.35],
  [0.61, 0.37],
  [0.67, 0.42],
  [0.712, 0.47],
  [0.75, 0.5],
];

/** Density of bell metal, kg per cubic metre. 77 % copper and 23 % tin comes to about 8,600. */
export const DENSITY = 8600;

const STEPS_PER_SPAN = 6;

function catmullRom(points: readonly Point[]): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const b = points[i];
    const c = points[i + 1];
    if (!b || !c) continue;
    const a = points[i - 1] ?? b;
    const d = points[i + 2] ?? c;
    for (let s = 0; s < STEPS_PER_SPAN; s++) {
      const t = s / STEPS_PER_SPAN;
      const curve = (p: number, q: number, u: number, v: number): number =>
        0.5 * (2 * q + (u - p) * t + (2 * p - 5 * q + 4 * u - v) * t * t + (3 * q - p - 3 * u + v) * t ** 3);
      out.push({ r: curve(a.r, b.r, c.r, d.r), z: curve(a.z, b.z, c.z, d.z) });
    }
  }
  const last = points.at(-1);
  if (last) out.push({ ...last });
  return out;
}

/** Slope at every knot, limited so that the curve never overshoots (Fritsch and Butland, 1984). */
const SLOPES = THICKNESS.map(([z, share], i) => {
  const before = THICKNESS[i - 1];
  const after = THICKNESS[i + 1];
  if (!before || !after) return 0;
  const left = (share - before[1]) / (z - before[0]);
  const right = (after[1] - share) / (after[0] - z);
  return left * right <= 0 ? 0 : (2 * left * right) / (left + right);
});

function thicknessShare(z: number): number {
  for (let i = 1; i < THICKNESS.length; i++) {
    const from = THICKNESS[i - 1];
    const to = THICKNESS[i];
    if (from && to && z <= to[0]) {
      const span = to[0] - from[0];
      const t = Math.max(0, (z - from[0]) / span);
      const start = (SLOPES[i - 1] ?? 0) * span;
      const end = (SLOPES[i] ?? 0) * span;
      const rise = to[1] - from[1];
      return from[1] + t * (start + t * (3 * rise - 2 * start - end + t * (start + end - 2 * rise)));
    }
  }
  return THICKNESS.at(-1)?.[1] ?? 0;
}

export interface Section {
  /** Lip to crown along the outside. */
  outside: Point[];
  /** Lip to crown along the inside, point for point with the outside. */
  inside: Point[];
}

/** `cut` gives metal removed from the inside at a height, in lip diameters. */
export function bellSection(soundBow: number, cut: (z: number) => number = () => 0): Section {
  const outside = catmullRom(OUTSIDE);
  const inside = outside.map((point, i): Point => {
    const before = outside[Math.max(0, i - 1)] ?? point;
    const after = outside[Math.min(outside.length - 1, i + 1)] ?? point;
    const length = Math.hypot(after.r - before.r, after.z - before.z);
    const thickness = Math.max(0, thicknessShare(point.z) * soundBow - cut(point.z));
    const r = point.r - (thickness * (after.z - before.z)) / length;
    const z = point.z + (thickness * (after.r - before.r)) / length;
    return { r: Math.max(0, r), z };
  });
  // Under the sound bow the wall is cut straight across to the lip.
  const bow = outside.findIndex((point) => point.z >= 0.07);
  const lip = outside[0];
  const end = inside[bow];
  if (lip && end) {
    for (let i = 0; i < bow; i++) {
      const t = (i + 1) / (bow + 1);
      inside[i] = { r: lip.r + (end.r - lip.r) * t, z: lip.z + (end.z - lip.z) * t };
    }
  }
  return { outside, inside };
}

/** Closed outline of one half of the bell: up the outside, back down the inside. */
export function outline(section: Section): Point[] {
  return [...section.outside, ...[...section.inside].reverse()];
}

/** Volume swept by the outline around the axis, in cubic lip diameters (Pappus / Green). */
export function volume(section: Section): number {
  const points = outline(section);
  let sum = 0;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    if (b) sum += (b.z - a.z) * (a.r * a.r + a.r * b.r + b.r * b.r);
  });
  return Math.abs((Math.PI / 3) * sum);
}

export const HEIGHT = 0.75;

/** Radius of the inner wall at a height, for placing the cutter. */
export function insideAt(section: Section, z: number): Point {
  let best = section.inside[0] ?? { r: 0, z: 0 };
  for (const point of section.inside) if (Math.abs(point.z - z) < Math.abs(best.z - z)) best = point;
  return best;
}
