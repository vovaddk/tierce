import type { TunedPartial } from './partials.ts';

/**
 * Pairs of black and white bars on each ring. They stand in the ratio of the partials, as on a
 * mechanical strobe tuner, where a disc turning at one speed freezes every octave at once.
 */
export const BAR_PAIRS: Readonly<Record<TunedPartial, number>> = {
  hum: 10,
  prime: 20,
  tierce: 24,
  quint: 30,
  nominal: 40,
};

/** Beyond this the ring turns no faster, so that nothing on the page can flicker. */
export const MAX_CENTS = 110;

/** Radians per second for each cent. */
const SPEED = 0.002;

/** Sharp turns clockwise (positive), flat anticlockwise, in tune stands still. */
export function ringSpeed(cents: number): number {
  return SPEED * Math.max(-MAX_CENTS, Math.min(MAX_CENTS, cents));
}

/** How often a fixed point of the ring changes between black and white, per second. */
export function changesPerSecond(partial: TunedPartial, cents: number): number {
  return (Math.abs(ringSpeed(cents)) / (2 * Math.PI)) * 2 * BAR_PAIRS[partial];
}

/** With reduced motion the ring stands still, turned by this many degrees instead. */
export function restingAngle(cents: number): number {
  return Math.max(-MAX_CENTS, Math.min(MAX_CENTS, cents)) * 0.4;
}
