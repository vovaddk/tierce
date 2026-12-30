import { asCast } from './casting.ts';
import { midiToHz, noteName, shiftByCents } from './notes.ts';
import { ALLOWED_CENTS, type Deviations, TUNED, TUNED_RATIO, type TunedPartial } from './partials.ts';
import { HEIGHT } from './profile.ts';
import { sizeOf, type Wall } from './size.ts';
import { type Cuts, deviationsAfter, planCuts } from './tuning.ts';

export interface Configuration {
  midi: number;
  wall: Wall;
  seed: number;
  cuts: Cuts;
  inscription: string;
}

export interface PartialLine {
  partial: TunedPartial;
  target: number;
  low: number;
  high: number;
}

export interface Specification {
  note: string;
  strike: number;
  partials: PartialLine[];
  /** Metres. */
  diameter: number;
  height: number;
  soundBow: number;
  /** Kilograms. */
  mass: number;
  wall: Wall;
  inscription: string;
  /** Pounds, invented rates. */
  price: number;
}

/** Invented prices: a sum per kilogram of bell metal, and one for the moulds and the tuning. */
export const PRICE_PER_KILO = 34;
export const PRICE_FOR_WORK = 2400;

export function guidePrice(mass: number): number {
  return Math.round((mass * PRICE_PER_KILO + PRICE_FOR_WORK) / 100) * 100;
}

export function specify(configuration: Configuration): Specification {
  const strike = midiToHz(configuration.midi);
  const size = sizeOf(strike, configuration.wall);
  return {
    note: noteName(configuration.midi),
    strike,
    partials: TUNED.map((partial) => {
      const target = strike * TUNED_RATIO[partial];
      return {
        partial,
        target,
        low: shiftByCents(target, -ALLOWED_CENTS),
        high: shiftByCents(target, ALLOWED_CENTS),
      };
    }),
    diameter: size.diameter,
    height: size.diameter * HEIGHT,
    soundBow: size.soundBow,
    mass: size.mass,
    wall: configuration.wall,
    inscription: configuration.inscription,
    price: guidePrice(size.mass),
  };
}

const plans = new Map<number, { cast: Deviations; plan: number[] }>();

export function castingOf(seed: number): { cast: Deviations; plan: number[] } {
  let found = plans.get(seed);
  if (!found) {
    const cast = asCast(seed);
    found = { cast, plan: planCuts(cast) };
    plans.set(seed, found);
  }
  return found;
}

export function currentDeviations(configuration: Pick<Configuration, 'seed' | 'cuts'>): Deviations {
  const { cast, plan } = castingOf(configuration.seed);
  return deviationsAfter(cast, plan, configuration.cuts);
}

export function formatHz(hz: number): string {
  return hz < 1000 ? hz.toFixed(1) : hz.toFixed(0);
}

/** Weights are estimates, so they are given to three figures and no more. */
export function formatMass(kilos: number): string {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(kilos)) - 2);
  return `${(Math.round(kilos / step) * step).toLocaleString('en-GB')} kg`;
}

export function formatCentimetres(metres: number): string {
  return `${(metres * 100).toFixed(metres < 1 ? 1 : 0)} cm`;
}

export function formatPrice(pounds: number): string {
  return `£${pounds.toLocaleString('en-GB')}`;
}

/** One fact to a line and no columns: mail programs would only pull them apart. */
export function asText(specification: Specification): string {
  const s = specification;
  return [
    'BELL SPECIFICATION',
    'Tierce, an invented foundry. Not an offer.',
    '',
    `Strike note: ${s.note}, ${formatHz(s.strike)} Hz (A4 = 440 Hz)`,
    `Wall: ${s.wall}, sound bow ${(s.soundBow * 1000).toFixed(0)} mm`,
    `Lip diameter: ${formatCentimetres(s.diameter)}`,
    `Height: ${formatCentimetres(s.height)} without the crown staple`,
    `Weight: about ${formatMass(s.mass)}`,
    'Metal: 77% copper, 23% tin',
    `Inscription: ${s.inscription || 'none'}`,
    '',
    `Partials, each tuned to within ${ALLOWED_CENTS} cents:`,
    ...s.partials.map(
      (line) =>
        `${line.partial}: ${formatHz(line.target)} Hz (${formatHz(line.low)} to ${formatHz(line.high)})`,
    ),
    '',
    `Guide price: ${formatPrice(s.price)} (invented rates)`,
  ].join('\n');
}
