import { DEFAULT_SEED, MAX_SEED } from './maths/casting.ts';
import { type Method, METHODS } from './maths/changes.ts';
import { HIGHEST_NOTE, LOWEST_NOTE } from './maths/notes.ts';
import { WALLS } from './maths/size.ts';
import type { Configuration } from './maths/specification.ts';
import { BANDS, type Cuts, FULLY_CUT, MAX_DEPTH, sameCuts, UNCUT } from './maths/tuning.ts';

/** Everything that makes one bell, plus the method its ring is rung in. This, and only this, is in the URL. */
export interface State extends Configuration {
  method: Method;
}

export const MAX_INSCRIPTION = 28;

export const DEFAULTS: State = {
  midi: 69,
  wall: 'medium',
  seed: DEFAULT_SEED,
  cuts: UNCUT,
  inscription: 'I CALL THE LIVING',
  method: 'hunt',
};

/** Capital letters, digits and simple points: what a foundry has letter stamps for. */
export function cleanInscription(text: string): string {
  return text
    .toLocaleUpperCase('en-GB')
    .replace(/[^\p{Script=Latin}0-9 .,:'&-]/gu, '')
    .replace(/\s+/g, ' ')
    .trimStart()
    .slice(0, MAX_INSCRIPTION);
}

function encodeCuts(cuts: Cuts): string {
  if (sameCuts(cuts, FULLY_CUT)) return 'tuned';
  return cuts.map((depth) => depth.toString(36)).join('');
}

function decodeCuts(text: string | null): Cuts {
  if (text === 'tuned') return FULLY_CUT;
  if (text?.length !== BANDS || !/^[0-9a-z]+$/.test(text)) return UNCUT;
  return Array.from(text, (digit) => Math.min(MAX_DEPTH, parseInt(digit, 36)));
}

function whole(text: string | null, low: number, high: number, fallback: number): number {
  if (text === null || !/^\d{1,5}$/.test(text)) return fallback;
  const value = Number(text);
  return value >= low && value <= high ? value : fallback;
}

export function parse(search: string): State {
  const query = new URLSearchParams(search);
  const inscription = query.get('text');
  return {
    midi: whole(query.get('note'), LOWEST_NOTE, HIGHEST_NOTE, DEFAULTS.midi),
    wall: WALLS.find((wall) => wall === query.get('wall')) ?? DEFAULTS.wall,
    seed: whole(query.get('casting'), 1, MAX_SEED, DEFAULTS.seed),
    cuts: decodeCuts(query.get('cut')),
    inscription: inscription === null ? DEFAULTS.inscription : cleanInscription(inscription).trimEnd(),
    method: METHODS.find((method) => method === query.get('method')) ?? DEFAULTS.method,
  };
}

/** Only what differs from the default, so that a plain visit keeps a plain address. */
export function serialise(state: State): string {
  const query = new URLSearchParams();
  if (state.midi !== DEFAULTS.midi) query.set('note', String(state.midi));
  if (state.wall !== DEFAULTS.wall) query.set('wall', state.wall);
  if (state.seed !== DEFAULTS.seed) query.set('casting', String(state.seed));
  if (!sameCuts(state.cuts, DEFAULTS.cuts)) query.set('cut', encodeCuts(state.cuts));
  if (state.inscription !== DEFAULTS.inscription) query.set('text', state.inscription);
  if (state.method !== DEFAULTS.method) query.set('method', state.method);
  const text = query.toString();
  return text ? `?${text}` : '';
}

type Listener = (state: State, previous: State) => void;

export class Store {
  #state: State;
  readonly #listeners = new Set<Listener>();

  constructor(initial: State) {
    this.#state = initial;
  }

  get state(): State {
    return this.#state;
  }

  set(change: Partial<State>): void {
    const previous = this.#state;
    this.#state = { ...previous, ...change };
    for (const listener of this.#listeners) listener(this.#state, previous);
  }

  /** Calls back now and after every change. */
  watch(listener: Listener): void {
    this.#listeners.add(listener);
    listener(this.#state, this.#state);
  }
}
