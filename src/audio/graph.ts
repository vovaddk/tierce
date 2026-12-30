/** Builds the Web Audio nodes of one stroke. Works on a live and on an offline context alike. */
import type { TunedPartial } from '../maths/partials.ts';
import { LONGEST, type Stroke } from './plan.ts';

const ATTACK = 0.003;
/** Nine partials at full level add up to about 3.2; this leaves room for a second bell. */
const HEADROOM = 0.2;

export interface Voice {
  /** Moves a sounding partial, while the cutter is at work. */
  detune(partial: TunedPartial, cents: number, when: number): void;
  /** Fades the voice out quickly and frees it. */
  release(when: number): void;
  readonly ended: Promise<void>;
}

const knocks = new WeakMap<BaseAudioContext, AudioBuffer>();

function knockBuffer(context: BaseAudioContext): AudioBuffer {
  let buffer = knocks.get(context);
  if (!buffer) {
    buffer = context.createBuffer(1, Math.ceil(context.sampleRate * 0.08), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = (Math.random() * 2 - 1) * Math.exp(-i / (context.sampleRate * 0.012));
    }
    knocks.set(context, buffer);
  }
  return buffer;
}

export function playStroke(
  context: BaseAudioContext,
  output: AudioNode,
  stroke: Stroke,
  when: number,
): Voice {
  const sum = context.createGain();
  sum.gain.value = HEADROOM * stroke.force;
  sum.connect(output);

  const sources: { node: OscillatorNode; follows: TunedPartial }[] = [];
  const nodes: AudioNode[] = [sum];
  let last: AudioScheduledSourceNode | undefined;
  let lastStop = 0;

  for (const tone of stroke.tones) {
    if (tone.frequency >= context.sampleRate / 2) continue;
    const oscillator = context.createOscillator();
    oscillator.frequency.value = tone.frequency;
    oscillator.detune.value = tone.detune;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, when);
    envelope.gain.linearRampToValueAtTime(tone.level, when + ATTACK);
    envelope.gain.setTargetAtTime(0, when + ATTACK, tone.decay / Math.log(1000));
    const stop = when + Math.min(LONGEST, tone.decay * 1.1);
    envelope.gain.setTargetAtTime(0, stop - 0.6, 0.12);
    oscillator.connect(envelope).connect(sum);
    oscillator.start(when);
    oscillator.stop(stop);
    sources.push({ node: oscillator, follows: tone.follows });
    nodes.push(envelope);
    if (stop > lastStop) {
      lastStop = stop;
      last = oscillator;
    }
  }

  const knock = context.createBufferSource();
  knock.buffer = knockBuffer(context);
  const band = context.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = Math.min(stroke.knock, context.sampleRate / 3);
  band.Q.value = 0.8;
  const knockLevel = context.createGain();
  knockLevel.gain.value = stroke.tones.length > 2 ? 0.55 : 0.12;
  knock.connect(band).connect(knockLevel).connect(sum);
  knock.start(when);
  nodes.push(band, knockLevel);

  const ended = new Promise<void>((resolve) => {
    (last ?? knock).addEventListener('ended', () => {
      for (const node of nodes) node.disconnect();
      resolve();
    });
  });

  return {
    detune(partial, cents, at) {
      for (const source of sources) {
        if (source.follows === partial) source.node.detune.setTargetAtTime(cents, at, 0.03);
      }
    },
    release(at) {
      sum.gain.setTargetAtTime(0, at, 0.05);
      for (const source of sources) source.node.stop(at + 0.4);
      knock.stop(at + 0.4);
    },
    ended,
  };
}

/** Keeps several strokes at once from clipping. Returns the node to play into. */
export function createOutput(context: BaseAudioContext, volume: number): GainNode {
  const level = context.createGain();
  level.gain.value = volume;
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 4;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.2;
  level.connect(limiter).connect(context.destination);
  return level;
}
