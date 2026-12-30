import { Engine } from '../audio/engine.ts';
import { glow, planStroke, type Stroke } from '../audio/plan.ts';
import { midiToHz } from '../maths/notes.ts';
import { TUNED, type TunedPartial } from '../maths/partials.ts';
import { sizeOf } from '../maths/size.ts';
import { currentDeviations } from '../maths/specification.ts';
import type { Store } from '../state.ts';

export interface StrikeOptions {
  only?: TunedPartial;
  without?: TunedPartial;
  force?: number;
  /** Where the line was touched, 0 to 1 across the window. */
  from?: number;
}

interface Struck {
  stroke: Stroke;
  /** Milliseconds on the page's clock. */
  heardAt: number;
  from: number;
}

/** The whole bell is voice 0, the bells of the ring are 1 to 5, and a partial alone has its own. */
const VOICE: Readonly<Record<TunedPartial, number>> = {
  nominal: 11,
  quint: 12,
  tierce: 13,
  prime: 14,
  hum: 15,
};

/** Strikes the visitor's bell and knows, at any moment, how much of each partial is left. */
export class Player {
  readonly engine = new Engine();
  /** Pressed at this moment, by pointer or key. */
  readonly held = new Set<TunedPartial>();
  /** Lets the clapper of the 3D bell set off first. Returns the seconds until it lands. */
  swing: (force: number) => number = () => 0;
  readonly #store: Store;
  readonly #listeners = new Set<() => void>();
  #whole: Struck | undefined;
  readonly #alone = new Map<TunedPartial, Struck>();

  constructor(store: Store) {
    this.#store = store;
    store.watch((state) => {
      const deviations = currentDeviations(state);
      this.engine.detune(deviations);
      for (const partial of TUNED) this.engine.detune(deviations, VOICE[partial]);
    });
  }

  onStrike(listener: () => void): void {
    this.#listeners.add(listener);
  }

  /** Whole bell, whole bell without one partial, or one partial by itself. */
  async strike({ only, without, force = 1, from = 0.5 }: StrikeOptions = {}): Promise<void> {
    // The first sound needs the audio device to wake up. The line does not wait for it.
    const waking = only !== undefined && !this.held.has(only);
    if (waking) this.hold(only, true);
    const audible = await this.engine.start();
    if (waking) this.hold(only, false);
    const { state } = this.#store;
    const strike = midiToHz(state.midi);
    const stroke = planStroke({
      strike,
      diameter: sizeOf(strike, state.wall).diameter,
      deviations: currentDeviations(state),
      force,
      ...(without && { muted: new Set([without]) }),
      ...(only && { only }),
    });
    const delay = only ? 0 : this.swing(force);
    if (audible) this.engine.play(stroke, this.engine.now + delay, only ? VOICE[only] : 0);
    const struck = {
      stroke,
      heardAt: performance.now() + (delay + (audible ? this.engine.latency : 0)) * 1000,
      from,
    };
    if (only) this.#alone.set(only, struck);
    else {
      this.#whole = struck;
      this.#alone.clear();
      if (audible) for (const partial of TUNED) this.engine.release(VOICE[partial]);
    }
    this.#tell();
  }

  hold(partial: TunedPartial, on: boolean): void {
    if (on) this.held.add(partial);
    else this.held.delete(partial);
    this.#tell();
  }

  silence(): void {
    this.engine.silence();
    this.#whole = undefined;
    this.#alone.clear();
    this.#tell();
  }

  /** Seconds since the whole bell was last heard. */
  get since(): number {
    return this.#whole ? (performance.now() - this.#whole.heardAt) / 1000 : Infinity;
  }

  /** The stroke a partial still sounds from, if any. */
  sounding(partial: TunedPartial): { level: number; seconds: number; from: number } {
    let best = { level: 0, seconds: Infinity, from: 0.5 };
    for (const struck of [this.#whole, this.#alone.get(partial)]) {
      if (!struck) continue;
      const seconds = (performance.now() - struck.heardAt) / 1000;
      const level = glow(struck.stroke, partial, seconds);
      if (level > best.level) best = { level, seconds, from: struck.from };
    }
    return best;
  }

  /** How much of a partial is left from a stroke on the whole bell. */
  whole(partial: TunedPartial): number {
    return this.#whole ? glow(this.#whole.stroke, partial, this.since) : 0;
  }

  /** 0 to 1. A partial that is held down shows its full colour. */
  glow(partial: TunedPartial): number {
    return this.held.has(partial) ? 1 : this.sounding(partial).level;
  }

  /** True from the blow until every partial has faded from sight. */
  get glowing(): boolean {
    // A stroke that has been played but not yet reached the ear counts too.
    const onItsWay = [this.#whole, ...this.#alone.values()].some(
      (struck) => struck !== undefined && struck.heardAt > performance.now(),
    );
    return onItsWay || TUNED.some((partial) => this.glow(partial) > 0);
  }

  #tell(): void {
    for (const listener of this.#listeners) listener();
  }
}
