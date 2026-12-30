/**
 * The partial tones of a church bell.
 *
 * Names, order and target intervals: B. Hibbert, "The Sound of Bells",
 * https://www.hibberts.co.uk/?p=657 (hum -2400, prime -1200, tierce -900, quint -500 cents
 * from the nominal). Founders tune to the pure ratios below; the cents in the table above are
 * the same intervals rounded to equal temperament.
 *
 * The partials above the nominal follow from the thickness of the bell and cannot be tuned one
 * by one. Their intervals here are the ones measured on the Westminster Abbey tenor on
 * 15 August 2019: https://www.hibberts.co.uk/the-tuning-of-westminster-abbey-tenor/
 */

export const TUNED = ['hum', 'prime', 'tierce', 'quint', 'nominal'] as const;
export type TunedPartial = (typeof TUNED)[number];

export type PartialName = TunedPartial | 'superquint' | 'octave' | 'i7' | 'i8';

export interface Partial {
  name: PartialName;
  /** Frequency divided by the strike frequency (half the nominal). */
  ratio: number;
  /** Which tuned partial it moves with when metal is removed. */
  follows: TunedPartial;
  /** Peak level when a clapper strikes the sound bow, linear, chosen by ear. */
  level: number;
  /** Seconds until inaudible (60 dB down) for a bell 1.06 m across. */
  decay: number;
  /** Frequency gap between the two halves of the split partial, in Hz, for the same bell. */
  split: number;
}

const above = (cents: number): number => 2 * 2 ** (cents / 1200);

/*
 * Decay of hum, prime and tierce: the 678 kg bell of the Kreuzbergkirche in Bonn, 92, 35 and 23
 * seconds (Glockenbuch Bonn, Erzbistum Köln, p. 11). The other decays, all levels and the
 * splitting are choices made for this page: the quint is quiet because its node lies near the
 * sound bow, and the upper partials are loud and short.
 */
export const PARTIALS: readonly Partial[] = [
  { name: 'hum', ratio: 1 / 2, follows: 'hum', level: 0.3, decay: 92, split: 0.21 },
  { name: 'prime', ratio: 1, follows: 'prime', level: 0.36, decay: 35, split: 0.43 },
  { name: 'tierce', ratio: 6 / 5, follows: 'tierce', level: 0.42, decay: 23, split: 0.62 },
  { name: 'quint', ratio: 3 / 2, follows: 'quint', level: 0.12, decay: 12, split: 0.5 },
  { name: 'nominal', ratio: 2, follows: 'nominal', level: 0.8, decay: 9, split: 0.9 },
  { name: 'superquint', ratio: above(698.9), follows: 'nominal', level: 0.5, decay: 5, split: 1.1 },
  { name: 'octave', ratio: above(1254.3), follows: 'nominal', level: 0.36, decay: 3.4, split: 1.3 },
  { name: 'i7', ratio: above(1706.5), follows: 'nominal', level: 0.2, decay: 2.3, split: 1.6 },
  { name: 'i8', ratio: above(2087.5), follows: 'nominal', level: 0.12, decay: 1.7, split: 1.9 },
];

export const TUNED_RATIO: Readonly<Record<TunedPartial, number>> = {
  hum: 1 / 2,
  prime: 1,
  tierce: 6 / 5,
  quint: 3 / 2,
  nominal: 2,
};

/** Deviation from the target of each tuned partial, in cents. Positive is sharp. */
export type Deviations = Record<TunedPartial, number>;

export const IN_TUNE: Readonly<Deviations> = { hum: 0, prime: 0, tierce: 0, quint: 0, nominal: 0 };

/**
 * Hibbert gives 10 cents as the normal tuning tolerance for a church bell. The foundry on this
 * page promises half of that.
 */
export const ALLOWED_CENTS = 5;

/**
 * The strike note is not in the metal: the ear builds it from the nominal and the partials above
 * it, about an octave below the nominal. https://www.hibberts.co.uk/?p=456
 */
export function strikeHz(nominalHz: number): number {
  return nominalHz / 2;
}

/**
 * The same source: the effect is strong while the nominal lies between about 500 and 1500 Hz.
 * Above that the ear follows the prime instead.
 */
export function strikeComesFromUpperPartials(nominalHz: number): boolean {
  return nominalHz >= 500 && nominalHz <= 1500;
}
