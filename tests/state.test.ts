import { describe, expect, it } from 'vitest';
import { courseNote, facts, verdict } from '../src/facts.ts';
import { BUILT } from '../src/markup.ts';
import { TUNED_RATIO } from '../src/maths/partials.ts';
import { cutDownTo, FULLY_CUT, UNCUT } from '../src/maths/tuning.ts';
import { cleanInscription, DEFAULTS, parse, serialise, Store } from '../src/state.ts';

describe('the address', () => {
  it('stays plain for a plain visit', () => {
    expect(serialise(DEFAULTS)).toBe('');
    expect(parse('')).toEqual(DEFAULTS);
  });

  it('brings a whole configuration back', () => {
    const state = {
      ...DEFAULTS,
      midi: 72,
      wall: 'heavy' as const,
      seed: 41,
      cuts: cutDownTo(cutDownTo(UNCUT, 12, 10), 4, 30),
      inscription: "ST MARY'S & ST JOHN 2027",
      method: 'bob' as const,
    };
    expect(parse(serialise(state))).toEqual(state);
    expect(parse(serialise({ ...state, cuts: FULLY_CUT })).cuts).toEqual(FULLY_CUT);
    expect(parse(serialise({ ...state, inscription: '' })).inscription).toBe('');
  });

  it.each([
    '?note=1e3&wall=glass&casting=-4&cut=zz&method=grandsire',
    '?note=&casting=99999&cut=%00%00&method=',
    '?note=59&casting=0&cut=000000000000000000000000000000',
    '?note[]=70&constructor=1&__proto__=2',
  ])('falls back safely on nonsense: %s', (search) => {
    expect(parse(search)).toEqual(DEFAULTS);
  });

  it('keeps markup out of the inscription', () => {
    expect(parse('?text=<img src=x onerror=alert(1)>').inscription).toBe('IMG SRCX ONERRORALERT1');
    expect(cleanInscription('  Élise   ringt 1887!  ')).toBe('ÉLISE RINGT 1887 ');
    expect(cleanInscription('a'.repeat(90))).toHaveLength(28);
  });
});

describe('what the page says', () => {
  it('tells sharp, tuned, too deep and spoilt castings apart', () => {
    expect(verdict(DEFAULTS)).toContain('came out sharp');
    expect(verdict({ ...DEFAULTS, cuts: FULLY_CUT })).toContain('All five stand still');
    expect(verdict({ ...DEFAULTS, cuts: cutDownTo(UNCUT, 23, 30) })).toContain('cut too deep');
    expect(verdict({ ...DEFAULTS, cuts: cutDownTo(UNCUT, 8) })).toContain('still sharp');
    // Casting 6 has a flat prime.
    expect(verdict({ ...DEFAULTS, seed: 6 })).toContain('The prime of this casting came out flat');
  });

  it('counts the changes of a course', () => {
    expect(courseNote('hunt')).toContain('10 changes');
    expect(courseNote('bob')).toContain('40 changes');
    expect(courseNote('bob')).toContain('120 orders');
  });

  it('takes back the proof where the ear follows the prime', () => {
    expect(facts(DEFAULTS).proof).toContain('Take the prime away');
    expect(facts({ ...DEFAULTS, midi: 84 }).proof).toContain('too small for the proof');
  });

  it('shows the first screen as cast, and as tuned once it is', () => {
    expect(facts(DEFAULTS)['hz-hum']).toBe('229\u00a0Hz');
    const tuned = facts({ ...DEFAULTS, cuts: FULLY_CUT });
    for (const partial of ['hum', 'prime', 'tierce', 'quint', 'nominal'] as const) {
      expect(tuned[`label-${partial}`]).toBe('still');
      const hz = 440 * TUNED_RATIO[partial];
      expect(Math.abs(parseFloat(tuned[`hz-${partial}`] ?? '') / hz - 1)).toBeLessThan(0.004);
    }
  });

  it('fills every built part of the page', () => {
    for (const [name, markup] of Object.entries(BUILT)) {
      expect(markup, name).not.toBe('');
      expect(markup, name).not.toMatch(/undefined|NaN/);
    }
  });
});

describe('the store', () => {
  it('tells its watchers now and after a change', () => {
    const store = new Store(DEFAULTS);
    const seen: number[] = [];
    store.watch((state) => seen.push(state.midi));
    store.set({ midi: 70 });
    expect(seen).toEqual([69, 70]);
  });
});
