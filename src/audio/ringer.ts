/**
 * Plays a long list of strokes on the audio clock. A timer only looks a little way ahead and hands
 * over what is due, so a busy page cannot disturb the rhythm.
 */
export interface Blow {
  at: number;
}

const AHEAD = 0.4;
const EVERY = 100;

export class Ringer<T extends Blow> {
  readonly #clock: () => number;
  readonly #play: (blow: T, when: number) => void;
  #blows: readonly T[] = [];
  #next = 0;
  #origin = 0;
  #timer: ReturnType<typeof setInterval> | undefined;

  constructor(clock: () => number, play: (blow: T, when: number) => void) {
    this.#clock = clock;
    this.#play = play;
  }

  get ringing(): boolean {
    return this.#timer !== undefined;
  }

  /** Seconds since the first blow. */
  get elapsed(): number {
    return this.#clock() - this.#origin;
  }

  start(blows: readonly T[], delay = 0.15): void {
    this.stop();
    this.#blows = blows;
    this.#next = 0;
    this.#origin = this.#clock() + delay;
    this.#timer = setInterval(() => this.look(), EVERY);
    this.look();
  }

  stop(): void {
    clearInterval(this.#timer);
    this.#timer = undefined;
  }

  look(): void {
    const until = this.elapsed + AHEAD;
    for (let blow = this.#blows[this.#next]; blow && blow.at <= until; blow = this.#blows[this.#next]) {
      this.#play(blow, this.#origin + blow.at);
      this.#next++;
    }
  }

  /** Index of the last blow that has already been heard, or -1. */
  heard(latency = 0): number {
    const now = this.elapsed - latency;
    let i = this.#next - 1;
    for (let blow = this.#blows[i]; blow && blow.at > now; blow = this.#blows[i]) i--;
    return i;
  }
}
