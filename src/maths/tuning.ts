/**
 * Tuning: metal is shaved from the inside of the bell and the partials fall.
 *
 * What is physics: the frequency of a bending mode of a thin wall goes with its thickness, so
 * thinning the whole wall by one per cent lowers every partial by 1200 log2(0.99) = 17 cents.
 * Thinning only a band lowers each partial by its share of the work done in that band. That share
 * is the weight function below; it is never negative, so cutting only lowers pitch here. (In a
 * foundry a cut at the very edge of the lip can raise it, at a cost to the bell.)
 *
 * What is published: hum, prime and quint can be moved largely on their own, because their nodal
 * circles lie at other heights than those of the nominal; the quint has a node near the sound
 * bow; the tierce and the nominal both have their greatest movement at the sound bow and move
 * together. https://www.hibberts.co.uk/the-upper-partials-of-bells/ and
 * https://www.hibberts.co.uk/the-tuning-of-westminster-abbey-tenor/
 *
 * What is a model: the exact heights and widths. No published table of them was found.
 */
import { bellSection, HEIGHT, volume } from './profile.ts';
import { type Deviations, TUNED, type TunedPartial } from './partials.ts';

/** The cutter meets the wall in this many bands between the shoulder and the lip. */
export const BANDS = 24;

/** Height of the first and last band above the lip, in lip diameters. */
const TOP = 0.66;
const BOTTOM = 0.035;

/** One pass of the founder's plan is divided into this many steps. */
export const FULL_DEPTH = 20;
/** The cutter can go this much deeper than planned. */
export const MAX_DEPTH = 35;

type Bump = readonly [height: number, width: number, amount: number];

const SHAPES: Readonly<Record<TunedPartial, readonly Bump[]>> = {
  quint: [[0.58, 0.055, 1]],
  hum: [
    [0.44, 0.06, 1],
    [0.1, 0.05, 0.12],
  ],
  prime: [
    [0.3, 0.055, 1],
    [0.06, 0.04, 0.08],
  ],
  tierce: [
    [0.17, 0.045, 1],
    [0.08, 0.04, 0.45],
  ],
  nominal: [
    [0.07, 0.035, 1],
    [0.17, 0.05, 0.22],
  ],
};

/** The order in which a cutter coming down from the shoulder meets the partials. */
export const CUTTING_ORDER: readonly TunedPartial[] = ['quint', 'hum', 'prime', 'tierce', 'nominal'];

/** Even share of every band, so that no cut is ever free of side effects. */
const EVERYWHERE = 0.04;

export function bandHeight(band: number): number {
  return TOP + ((BOTTOM - TOP) * band) / (BANDS - 1);
}

/** Share of each partial's work in each band; every row adds up to 1. */
export const WEIGHTS: Readonly<Record<TunedPartial, readonly number[]>> = Object.fromEntries(
  TUNED.map((partial) => {
    const raw = Array.from({ length: BANDS }, (_, band) => {
      const z = bandHeight(band);
      return SHAPES[partial].reduce(
        (sum, [height, width, amount]) => sum + amount * Math.exp(-(((z - height) / width) ** 2) / 2),
        EVERYWHERE,
      );
    });
    const total = raw.reduce((sum, value) => sum + value, 0);
    return [partial, raw.map((value) => value / total)];
  }),
) as unknown as Record<TunedPartial, number[]>;

/** Cents lost for a fraction `thinning` of the wall, taken over the whole height. */
export function centsForThinning(thinning: number): number {
  return -1200 * Math.log2(1 - thinning);
}

const CENTS_PER_UNIT = 1200 / Math.LN2;

/**
 * The founder's plan: how much of the wall to take from each band so that every partial lands on
 * its target. Thinning cannot be negative, so this is a non-negative least squares problem, solved
 * by projected coordinate descent over five smooth cuts, one centred on each partial.
 */
export function planCuts(cast: Deviations): number[] {
  const cuts = CUTTING_ORDER.map((partial) => {
    const peak = Math.max(...WEIGHTS[partial]);
    return WEIGHTS[partial].map((weight) => Math.max(0, weight / peak - 0.2) / 0.8);
  });
  const matrix = CUTTING_ORDER.map((partial) =>
    cuts.map((cut) => CENTS_PER_UNIT * dot(WEIGHTS[partial], cut)),
  );
  // An already flat partial has nothing to gain: aim at zero change for it.
  const target = CUTTING_ORDER.map((partial) => Math.max(0, cast[partial]));
  const amounts = CUTTING_ORDER.map(() => 0);

  for (let sweep = 0; sweep < 4000; sweep++) {
    let moved = 0;
    amounts.forEach((amount, j) => {
      let gradient = 0;
      let curvature = 0;
      matrix.forEach((row, i) => {
        const slope = row[j] ?? 0;
        gradient += slope * (dot(row, amounts) - (target[i] ?? 0));
        curvature += slope * slope;
      });
      const next = Math.max(0, amount - gradient / curvature);
      moved = Math.max(moved, Math.abs(next - amount));
      amounts[j] = next;
    });
    if (moved < 1e-9) break;
  }
  return Array.from({ length: BANDS }, (_, band) =>
    cuts.reduce((sum, cut, j) => sum + (amounts[j] ?? 0) * (cut[band] ?? 0), 0),
  );
}

function dot(a: readonly number[], b: readonly number[]): number {
  return a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0);
}

/** Work done so far: steps per band, 0 = untouched, 20 = the plan, up to 35. */
export type Cuts = readonly number[];

export const UNCUT: Cuts = Array.from({ length: BANDS }, () => 0);
export const FULLY_CUT: Cuts = Array.from({ length: BANDS }, () => FULL_DEPTH);

export function sameCuts(a: Cuts, b: Cuts): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

/** Bring the cutter down to a band. Metal already gone does not come back. */
export function cutDownTo(cuts: Cuts, lastBand: number, depth = FULL_DEPTH): Cuts {
  return cuts.map((done, band) => (band <= lastBand ? Math.max(done, depth) : done));
}

/** The lowest band the cutter has reached, or -1. */
export function reachedBand(cuts: Cuts): number {
  return cuts.findLastIndex((done) => done > 0);
}

export function deviationsAfter(cast: Deviations, plan: readonly number[], cuts: Cuts): Deviations {
  const thinning = plan.map((share, band) => (share * (cuts[band] ?? 0)) / FULL_DEPTH);
  return Object.fromEntries(
    TUNED.map((partial) => [partial, cast[partial] - CENTS_PER_UNIT * dot(WEIGHTS[partial], thinning)]),
  ) as Deviations;
}

/** Removed wall at any height, in lip diameters, for drawing and weighing. */
export function cutProfile(plan: readonly number[], cuts: Cuts, soundBow: number): (z: number) => number {
  const plain = bellSection(soundBow);
  const depth = plan.map((share, band) => {
    const z = bandHeight(band);
    const i = plain.outside.reduce(
      (best, point, k) => (Math.abs(point.z - z) < Math.abs((plain.outside[best]?.z ?? 0) - z) ? k : best),
      0,
    );
    const outer = plain.outside[i];
    const inner = plain.inside[i];
    const wall = outer && inner ? Math.hypot(outer.r - inner.r, outer.z - inner.z) : 0;
    return (wall * share * (cuts[band] ?? 0)) / FULL_DEPTH;
  });
  return (z) => {
    const position = ((z - TOP) / (BOTTOM - TOP)) * (BANDS - 1);
    if (position <= -1 || position >= BANDS || z > HEIGHT) return 0;
    const below = Math.floor(position);
    const t = position - below;
    return (depth[below] ?? 0) * (1 - t) + (depth[below + 1] ?? 0) * t;
  };
}

/** Fraction of the bell's metal that has been turned to shavings. */
export function shavingsShare(plan: readonly number[], cuts: Cuts, soundBow: number): number {
  const before = volume(bellSection(soundBow));
  const after = volume(bellSection(soundBow, cutProfile(plan, cuts, soundBow)));
  return Math.max(0, (before - after) / before);
}
