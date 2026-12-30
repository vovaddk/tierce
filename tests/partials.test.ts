import { describe, expect, it } from 'vitest';
import { glow, LONGEST, planStroke, sounding } from '../src/audio/plan.ts';
import { centsBetween, midiToHz, noteName, noteNameSpoken, shiftByCents } from '../src/maths/notes.ts';
import {
  PARTIALS,
  strikeComesFromUpperPartials,
  strikeHz,
  TUNED,
  TUNED_RATIO,
} from '../src/maths/partials.ts';

describe('notes', () => {
  it('follows equal temperament at A4 = 440 Hz', () => {
    expect(midiToHz(69)).toBe(440);
    expect(midiToHz(60)).toBeCloseTo(261.626, 3);
    expect(midiToHz(84)).toBeCloseTo(1046.502, 3);
  });

  it('names notes for the eye and for the ear', () => {
    expect([60, 66, 69, 84].map(noteName)).toEqual(['C4', 'F#4', 'A4', 'C6']);
    expect(noteNameSpoken(66)).toBe('F sharp 4');
    expect(noteNameSpoken(69)).toBe('A 4');
  });

  it('turns cents into hertz and back', () => {
    expect(shiftByCents(440, 1200)).toBeCloseTo(880, 9);
    expect(centsBetween(shiftByCents(523.25, -37), 523.25)).toBeCloseTo(-37, 9);
  });
});

describe('partials', () => {
  // The tenor of Westminster Abbey, recorded on 15 August 2019, in Hz:
  // https://www.hibberts.co.uk/the-tuning-of-westminster-abbey-tenor/
  const abbey = {
    hum: 147.1,
    prime: 294.1,
    tierce: 348.5,
    quint: 440.6,
    nominal: 587.5,
    superquint: 879.7,
    octave: 1212.5,
    i7: 1574.5,
    i8: 1962,
  };

  it.each(PARTIALS.map((partial) => [partial.name, partial.ratio] as const))(
    'puts the %s of a tuned bell where a real one has it',
    (name, ratio) => {
      // A pure tierce lies 16 cents above the tempered one that this bell was tuned to.
      const allowed = name === 'tierce' ? 21 : 5;
      expect(Math.abs(centsBetween(strikeHz(abbey.nominal) * ratio, abbey[name]))).toBeLessThan(allowed);
    },
  );

  it('uses one set of ratios everywhere', () => {
    for (const name of TUNED) {
      expect(PARTIALS.find((partial) => partial.name === name)?.ratio).toBe(TUNED_RATIO[name]);
    }
  });

  it('lets low partials last longer than high ones', () => {
    const decays = PARTIALS.map((partial) => partial.decay);
    expect(decays).toEqual([...decays].sort((a, b) => b - a));
  });

  it('knows where the made-up strike note is strong', () => {
    expect(strikeComesFromUpperPartials(880)).toBe(true);
    expect(strikeComesFromUpperPartials(2000)).toBe(false);
  });
});

describe('a stroke', () => {
  const bell = { strike: 440, diameter: 0.942 };

  it('sounds every partial as two close tones', () => {
    const { tones } = planStroke(bell);
    expect(tones).toHaveLength(PARTIALS.length * 2);
    const hum = tones.filter((tone) => tone.partial === 'hum').map(sounding);
    expect(Math.abs((hum[0] ?? 0) - (hum[1] ?? 0))).toBeGreaterThan(0.1);
    expect(Math.abs((hum[0] ?? 0) - (hum[1] ?? 0))).toBeLessThan(2);
  });

  it('carries the deviation of a partial to those that follow it', () => {
    const { tones } = planStroke({
      ...bell,
      deviations: { hum: 0, prime: 0, tierce: 0, quint: 0, nominal: 40 },
    });
    for (const tone of tones) expect(tone.detune).toBe(tone.follows === 'nominal' ? 40 : 0);
  });

  it('has nothing at the strike pitch once the prime is muted', () => {
    const { tones } = planStroke({ ...bell, muted: new Set(['prime']) });
    const near = tones.filter((tone) => Math.abs(centsBetween(sounding(tone), 440)) < 200);
    expect(near).toEqual([]);
  });

  it('can sound one partial alone', () => {
    const { tones } = planStroke({ ...bell, only: 'tierce' });
    expect(new Set(tones.map((tone) => tone.partial))).toEqual(new Set(['tierce']));
  });

  it('lights the rings and lets them fade, the hum last', () => {
    const stroke = planStroke(bell);
    expect(glow(stroke, 'nominal', -0.1)).toBe(0);
    for (const partial of TUNED) expect(glow(stroke, partial, 0)).toBeGreaterThan(0.95);
    expect(glow(stroke, 'nominal', 8)).toBe(0);
    expect(glow(stroke, 'hum', 8)).toBeGreaterThan(0.7);
    expect(glow(stroke, 'hum', LONGEST)).toBe(0);
  });
});
