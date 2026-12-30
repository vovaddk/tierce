import { build } from 'vite';
import { planStroke } from '../src/audio/plan.ts';
import { midiToHz } from '../src/maths/notes.ts';
import { TUNED, TUNED_RATIO, type TunedPartial } from '../src/maths/partials.ts';
import { sizeOf } from '../src/maths/size.ts';
import { expect, test } from './helpers.ts';

/** The real audio code, bundled so that a page can render it without a loudspeaker. */
async function bundle(): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: 'error',
    build: {
      write: false,
      minify: false,
      lib: { entry: 'src/audio/graph.ts', formats: ['iife'], name: 'graph' },
    },
  });
  const output = Array.isArray(result) ? result[0] : result;
  if (!output || !('output' in output)) throw new Error('Nothing was built');
  return output.output[0].code;
}

interface Request {
  stroke: ReturnType<typeof planStroke>;
  frequencies: number[];
  seconds: number;
  repeats?: number;
}

/** Runs in the page: renders a stroke and measures the level at each frequency (Goertzel). */
async function measure({ stroke, frequencies, seconds, repeats = 1 }: Request) {
  const { graph } = window as unknown as { graph: typeof import('../src/audio/graph.ts') };
  const rate = 44100;
  const context = new OfflineAudioContext(1, rate * seconds, rate);
  const output = graph.createOutput(context, 1.6);
  for (let i = 0; i < repeats; i++) graph.playStroke(context, output, stroke, 0);
  const samples = (await context.startRendering()).getChannelData(0);
  const from = Math.floor(rate * 0.1);
  const length = Math.min(samples.length - from, rate * 2);
  const level = (frequency: number): number => {
    const step = 2 * Math.cos((2 * Math.PI * frequency) / rate);
    let a = 0;
    let b = 0;
    for (let i = 0; i < length; i++) {
      const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / length);
      const next = (samples[from + i] ?? 0) * window + step * a - b;
      b = a;
      a = next;
    }
    return Math.sqrt(a * a + b * b - step * a * b) / length;
  };
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  return { levels: frequencies.map(level), peak };
}

const strike = midiToHz(69);
const { diameter } = sizeOf(strike, 'medium');
const deviations = { hum: 70, prime: 57, tierce: 36, quint: 76, nominal: 43 };

test.beforeEach(async ({ page }) => {
  await page.goto('favicon.svg');
  await page.goto('about:blank');
  await page.addScriptTag({ content: await bundle() });
});

for (const [name, off] of [
  ['tuned', { hum: 0, prime: 0, tierce: 0, quint: 0, nominal: 0 }],
  ['as cast', deviations],
] as const) {
  test(`the rendered sound has its peaks where the plan puts them, ${name}`, async ({ page }) => {
    // Every tuned partial, searched for in steps of 5 cents.
    const offsets = Array.from({ length: 41 }, (_, i) => (i - 20) * 5);
    const centre = (partial: TunedPartial): number =>
      strike * TUNED_RATIO[partial] * 2 ** (off[partial] / 1200);
    const frequencies = TUNED.flatMap((partial) =>
      offsets.map((cents) => centre(partial) * 2 ** (cents / 1200)),
    );
    const { levels } = await page.evaluate(measure, {
      stroke: planStroke({ strike, diameter, deviations: off }),
      frequencies,
      seconds: 3,
    });
    TUNED.forEach((partial, i) => {
      const part = levels.slice(i * offsets.length, (i + 1) * offsets.length);
      const found = offsets[part.indexOf(Math.max(...part))] ?? 999;
      expect(Math.abs(found), partial).toBeLessThanOrEqual(5);
    });
  });
}

test('without the prime nothing is left at the strike pitch', async ({ page }) => {
  const at = { frequencies: [strike], seconds: 3 };
  const whole = await page.evaluate(measure, { stroke: planStroke({ strike, diameter }), ...at });
  const without = await page.evaluate(measure, {
    stroke: planStroke({ strike, diameter, muted: new Set(['prime']) }),
    ...at,
  });
  expect(without.levels[0] ?? 1).toBeLessThan((whole.levels[0] ?? 0) / 100);
});

test('three bells at once at full volume do not clip', async ({ page }) => {
  const { peak } = await page.evaluate(measure, {
    stroke: planStroke({ strike, diameter }),
    frequencies: [],
    seconds: 1,
    repeats: 3,
  });
  expect(peak).toBeGreaterThan(0.2);
  expect(peak).toBeLessThanOrEqual(1);
});
