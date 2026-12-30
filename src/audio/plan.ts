/**
 * What one stroke of the clapper sounds like, as plain numbers. graph.ts turns this into Web Audio
 * nodes; the tests and the glowing rings read the same list.
 */
import { shiftByCents } from '../maths/notes.ts';
import {
  type Deviations,
  IN_TUNE,
  type PartialName,
  PARTIALS,
  type TunedPartial,
} from '../maths/partials.ts';

/** The bell whose published decay times are used in partials.ts. */
const REFERENCE = { diameter: 1.06, strike: 382.2 };

/** A stroke is faded out after this long, although a real hum would go on. */
export const LONGEST = 32;

export interface Tone {
  partial: PartialName;
  follows: TunedPartial;
  /** Target frequency in Hz; the deviation is applied through detune. */
  frequency: number;
  /** Cents from the target. */
  detune: number;
  level: number;
  /** Seconds to fall by 60 dB. */
  decay: number;
}

export interface Stroke {
  tones: Tone[];
  /** Centre of the short knock of the clapper, Hz. */
  knock: number;
  /** 0 to 1. */
  force: number;
}

export interface StrokeOptions {
  strike: number;
  diameter: number;
  deviations?: Readonly<Deviations>;
  muted?: ReadonlySet<TunedPartial>;
  /** Only this partial, as when a tuner listens to one at a time. */
  only?: TunedPartial;
  force?: number;
}

/** Parts of the split partial: unequal, so that it beats without vanishing. */
const HALVES = [
  { side: -0.5, share: 0.62 },
  { side: 0.5, share: 0.38 },
] as const;

export function planStroke(options: StrokeOptions): Stroke {
  const deviations = options.deviations ?? IN_TUNE;
  const longer = Math.sqrt(options.diameter / REFERENCE.diameter);
  const tones = PARTIALS.filter((partial) => {
    if (options.only) return partial.name === options.only;
    // Muting the nominal alone would leave its relatives, so only that partial itself goes.
    return !options.muted?.has(partial.name as TunedPartial);
  }).flatMap((partial) =>
    HALVES.map(({ side, share }): Tone => {
      const split = partial.split * (options.strike / REFERENCE.strike);
      return {
        partial: partial.name,
        follows: partial.follows,
        frequency: options.strike * partial.ratio + side * split,
        detune: deviations[partial.follows],
        level: (options.only ? 0.7 : partial.level) * share,
        decay: partial.decay * longer,
      };
    }),
  );
  return { tones, knock: options.strike * 6, force: options.force ?? 1 };
}

/** Frequency that is really heard for a tone. */
export function sounding(tone: Tone): number {
  return shiftByCents(tone.frequency, tone.detune);
}

/**
 * How bright the ring of a partial glows, 0 to 1. The ear hears level in decibels, so the glow
 * falls evenly over the first 45 dB.
 */
export function glow(stroke: Stroke, partial: TunedPartial, seconds: number): number {
  const tone = stroke.tones.find((candidate) => candidate.partial === partial);
  if (!tone || seconds < 0 || seconds > LONGEST) return 0;
  const ending = Math.min(1, (LONGEST - seconds) / 2);
  return Math.max(0, 1 - (60 * seconds) / (tone.decay * 45)) * ending * stroke.force;
}
