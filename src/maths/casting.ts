import { type Deviations, IN_TUNE, TUNED, type TunedPartial } from './partials.ts';

/**
 * Example deviations of a bell as it comes out of the pit, in cents from the target.
 *
 * Founders cast a little thick, so that most partials start sharp and can be lowered. The ranges
 * follow the published figures for the Berlin Freedom Bell before tuning (hum +50, prime +88,
 * tierce +16, quint +99 from its nominal, https://www.hibberts.co.uk/the-upper-partials-of-bells/).
 * The numbers themselves are drawn from a seed. They are examples, not measurements.
 */
const RANGE: Readonly<Record<TunedPartial, readonly [low: number, high: number]>> = {
  hum: [34, 84],
  prime: [38, 96],
  tierce: [30, 52],
  quint: [44, 104],
  nominal: [24, 46],
};

/** About one casting in five has a partial that is already flat, which no cutting can mend. */
const FLAT_CHANCE = 0.2;

export const DEFAULT_SEED = 2;
export const MAX_SEED = 9999;

/** Mulberry32: small, repeatable, good enough for examples. */
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function asCast(seed: number): Deviations {
  const next = random(seed);
  const deviations: Deviations = { ...IN_TUNE };
  for (const partial of TUNED) {
    const [low, high] = RANGE[partial];
    deviations[partial] = Math.round(low + (high - low) * next());
  }
  if (next() < FLAT_CHANCE) {
    const partial: TunedPartial = next() < 0.5 ? 'prime' : 'hum';
    deviations[partial] = -Math.round(12 + 26 * next());
  }
  return deviations;
}
