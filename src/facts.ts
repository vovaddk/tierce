/** Every changing piece of text on the page, by the name in its data-out attribute. */
import { plainCourse } from './maths/changes.ts';
import { midiToHz } from './maths/notes.ts';
import {
  ALLOWED_CENTS,
  type Deviations,
  strikeComesFromUpperPartials,
  strikeHz,
  TUNED,
  TUNED_RATIO,
} from './maths/partials.ts';
import { soundBowRatio, sizeOf, WALLS } from './maths/size.ts';
import {
  castingOf,
  currentDeviations,
  formatCentimetres,
  formatHz,
  formatMass,
  formatPrice,
  specify,
} from './maths/specification.ts';
import { deviationsAfter, FULLY_CUT, reachedBand, sameCuts, shavingsShare, UNCUT } from './maths/tuning.ts';
import { LABEL } from './drawing.ts';
import type { State } from './state.ts';

export function wholeCents(cents: number): number {
  return Math.round(cents);
}

export function isInTune(cents: number): boolean {
  return Math.abs(cents) <= ALLOWED_CENTS;
}

export function direction(cents: number): string {
  if (isInTune(cents)) return 'in tune';
  return cents > 0 ? 'sharp' : 'flat';
}

export function describe(cents: number): string {
  return isInTune(cents) ? 'in tune' : `${Math.abs(wholeCents(cents))} cents ${direction(cents)}`;
}

function list(items: readonly string[]): string {
  return items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1) ?? ''}`;
}

function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** What the founder would say about the bell on the lathe. */
export function verdict(state: State): string {
  const { cast, plan } = castingOf(state.seed);
  const now = currentDeviations(state);
  const names = (test: (cents: number) => boolean, from: Deviations): string[] =>
    TUNED.filter((partial) => test(from[partial])).map((partial) => LABEL[partial].toLowerCase());
  const bornFlat = names((cents) => cents < -ALLOWED_CENTS, cast);
  if (bornFlat.length > 0) {
    return `The ${list(bornFlat)} of this casting came out flat, and no cut will raise it. We would melt this bell and cast another.`;
  }
  const best = deviationsAfter(cast, plan, FULLY_CUT);
  if (!TUNED.every((partial) => isInTune(best[partial]))) {
    return 'The tierce of this casting came out too high above the nominal. The two fall together, so one of them will always miss. We would melt this bell and cast another.';
  }
  if (sameCuts(state.cuts, UNCUT)) {
    return 'Every partial of this casting came out sharp. Shaving can bring all five home.';
  }
  const flat = names((cents) => cents < -ALLOWED_CENTS, now);
  if (flat.length > 0) {
    return `${sentenceCase(list(flat))} cut too deep: now flat. The metal is on the floor and cannot go back.`;
  }
  const sharp = names((cents) => cents > ALLOWED_CENTS, now);
  const { diameter, mass } = sizeOf(midiToHz(state.midi), state.wall);
  const kilos = shavingsShare(plan, state.cuts, soundBowRatio(state.wall)) * mass;
  const shavings = `${kilos < 10 ? kilos.toFixed(1) : kilos.toFixed(0)} kg of shavings on the floor`;
  if (sharp.length === 0) {
    return `All five stand still. The bell is in tune, with ${shavings}.`;
  }
  const height = Math.max(0, (0.66 - (0.625 * Math.max(0, reachedBand(state.cuts))) / 23) * diameter * 100);
  return `${sentenceCase(list(sharp))} still sharp. The cutter has reached ${height.toFixed(0)} cm above the lip, with ${shavings}.`;
}

/** The same numbers for a screen reader, in one sentence. */
export function spokenDeviations(state: State): string {
  const now = currentDeviations(state);
  return TUNED.map((partial) => `${LABEL[partial]} ${describe(now[partial])}`).join(', ');
}

export const BELLS = 5;

export function courseNote(method: State['method']): string {
  const changes = plainCourse(method, BELLS).length - 1;
  return method === 'hunt'
    ? `Plain Hunt: ${changes} changes, and the five are back where they began.`
    : `Plain Bob: ${changes} changes before the five come round. There are 120 orders in all.`;
}

/** What a bell sounds now, as whole hertz: the visitor reads it across the room. */
export function wholeHz(hz: number): string {
  return `${hz.toFixed(0)}\u00a0Hz`;
}

export function facts(state: State): Record<string, string> {
  const spec = specify(state);
  const now = currentDeviations(state);
  const nominal = spec.strike * 2 * 2 ** (now.nominal / 1200);
  const out: Record<string, string> = {
    note: spec.note,
    'note-hz': `${formatHz(spec.strike)} Hz`,
    ear: wholeHz(strikeHz(nominal)),
    proof: strikeComesFromUpperPartials(nominal)
      ? 'Take the prime away. It is the only line near that pitch, and the note is still there.'
      : 'Your bell is too small for the proof: its upper tones lie so high that the ear follows the prime instead. Choose F#5 or lower and take the prime away.',
    mass: formatMass(spec.mass),
    diameter: formatCentimetres(spec.diameter),
    height: formatCentimetres(spec.height),
    verdict: verdict(state),
    'course-note': courseNote(state.method),
    price: `${formatPrice(spec.price)}, at invented rates`,
    words: spec.inscription,
  };
  for (const partial of TUNED) {
    out[`label-${partial}`] = isInTune(now[partial])
      ? 'still'
      : `${now[partial] > 0 ? '+' : '\u2212'}${Math.abs(wholeCents(now[partial]))}`;
    out[`hz-${partial}`] = wholeHz(spec.strike * TUNED_RATIO[partial] * 2 ** (now[partial] / 1200));
  }
  for (const wall of WALLS) {
    const other = sizeOf(spec.strike, wall);
    out[`wall-${wall}`] = `${formatCentimetres(other.diameter)}, ${formatMass(other.mass)}`;
  }
  return out;
}
