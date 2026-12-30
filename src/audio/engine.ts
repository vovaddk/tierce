import type { Deviations } from '../maths/partials.ts';
import { TUNED } from '../maths/partials.ts';
import { createOutput, playStroke, type Voice } from './graph.ts';
import type { Stroke } from './plan.ts';

const MAX_VOICES = 8;

interface Playing {
  voice: Voice;
  /** Striking the same bell again replaces its old sound. */
  bell: number;
}

/** The live side of the sound. The context is made on the first user action and not before. */
export class Engine {
  #context: AudioContext | undefined;
  #output: GainNode | undefined;
  #volume = 0.7;
  #playing: Playing[] = [];

  /** False where the browser has no Web Audio; the rings then show the stroke alone. */
  get available(): boolean {
    return typeof AudioContext !== 'undefined';
  }

  get started(): boolean {
    return this.#context !== undefined;
  }

  get now(): number {
    return this.#context?.currentTime ?? 0;
  }

  /** Seconds between scheduling a sound and hearing it. */
  get latency(): number {
    return (this.#context?.baseLatency ?? 0) + (this.#context?.outputLatency ?? 0);
  }

  get voices(): number {
    return this.#playing.length;
  }

  /** Must be called from a click or a key press the first time. */
  async start(): Promise<boolean> {
    if (!this.available) return false;
    if (!this.#context) {
      this.#context = new AudioContext({ latencyHint: 'interactive' });
      this.#output = createOutput(this.#context, this.#gain());
    }
    if (this.#context.state !== 'running') {
      try {
        // Some browsers never answer when they do not count the press as a user action.
        await Promise.race([this.#context.resume(), new Promise((done) => setTimeout(done, 400))]);
      } catch {
        return false;
      }
    }
    return this.#context.state === 'running';
  }

  /** Lets the audio hardware sleep while nothing sounds and the page is hidden. */
  async suspend(): Promise<void> {
    if (this.#context?.state === 'running') await this.#context.suspend();
  }

  async resume(): Promise<void> {
    if (this.#context?.state === 'suspended') await this.#context.resume();
  }

  play(stroke: Stroke, when: number, bell = 0): void {
    if (!this.#context || !this.#output) return;
    const at = Math.max(when, this.#context.currentTime);
    for (const old of this.#playing.filter((playing) => playing.bell === bell)) this.#release(old, at);
    while (this.#playing.length >= MAX_VOICES) {
      const oldest = this.#playing[0];
      if (!oldest) break;
      this.#release(oldest, at);
    }
    const playing: Playing = { voice: playStroke(this.#context, this.#output, stroke, at), bell };
    this.#playing.push(playing);
    void playing.voice.ended.then(() => {
      this.#playing = this.#playing.filter((other) => other !== playing);
    });
  }

  /** The bell that is sounding follows the cutter. */
  detune(deviations: Deviations, bell = 0): void {
    for (const playing of this.#playing) {
      if (playing.bell !== bell) continue;
      for (const partial of TUNED) playing.voice.detune(partial, deviations[partial], this.now);
    }
  }

  /** Fades one bell out, if it sounds. */
  release(bell: number): void {
    for (const playing of this.#playing.filter((candidate) => candidate.bell === bell)) {
      this.#release(playing, this.now);
    }
  }

  silence(): void {
    for (const playing of [...this.#playing]) this.#release(playing, this.now);
  }

  get volume(): number {
    return this.#volume;
  }

  set volume(value: number) {
    this.#volume = value;
    if (this.#context) this.#output?.gain.setTargetAtTime(this.#gain(), this.#context.currentTime, 0.02);
  }

  /** The control moves evenly in loudness rather than in amplitude. */
  #gain(): number {
    return this.#volume ** 2 * 1.6;
  }

  #release(playing: Playing, at: number): void {
    playing.voice.release(at);
    this.#playing = this.#playing.filter((other) => other !== playing);
  }
}
