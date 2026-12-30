import { describe, expect, it } from 'vitest';
import { verdict } from '../src/facts.ts';
import { asCast, MAX_SEED } from '../src/maths/casting.ts';
import { ALLOWED_CENTS, IN_TUNE, TUNED } from '../src/maths/partials.ts';
import { BAR_PAIRS, changesPerSecond, MAX_CENTS, restingAngle, ringSpeed } from '../src/maths/strobe.ts';
import {
  BANDS,
  centsForThinning,
  CUTTING_ORDER,
  cutDownTo,
  cutProfile,
  deviationsAfter,
  FULLY_CUT,
  planCuts,
  reachedBand,
  sameCuts,
  shavingsShare,
  UNCUT,
  WEIGHTS,
} from '../src/maths/tuning.ts';
import { DEFAULTS } from '../src/state.ts';

const seeds = Array.from({ length: 400 }, (_, i) => i + 1);
const sharpSeeds = seeds.filter((seed) => TUNED.every((partial) => asCast(seed)[partial] > 0));

describe('castings', () => {
  it('come out the same for the same number', () => {
    expect(asCast(7)).toEqual(asCast(7));
    expect(asCast(7)).not.toEqual(asCast(8));
    expect(Object.values(asCast(MAX_SEED)).every(Number.isFinite)).toBe(true);
  });

  it('are spoilt now and then', () => {
    const spoilt = 1 - sharpSeeds.length / seeds.length;
    expect(spoilt).toBeGreaterThan(0.1);
    expect(spoilt).toBeLessThan(0.3);
  });
});

describe('tuning', () => {
  it('shares out the work of every partial completely', () => {
    for (const partial of TUNED) {
      expect(WEIGHTS[partial].reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
      expect(Math.min(...WEIGHTS[partial])).toBeGreaterThan(0);
    }
  });

  it('knows that one percent off the whole wall is 17 cents', () => {
    expect(centsForThinning(0.01)).toBeCloseTo(17.4, 1);
  });

  it('brings a sharp casting home, unless its tierce is too high above the nominal', () => {
    let missed = 0;
    for (const seed of sharpSeeds) {
      const cast = asCast(seed);
      const after = deviationsAfter(cast, planCuts(cast), FULLY_CUT);
      for (const partial of ['hum', 'prime', 'quint'] as const)
        expect(Math.abs(after[partial])).toBeLessThan(1);
      if (Math.max(Math.abs(after.tierce), Math.abs(after.nominal)) <= ALLOWED_CENTS) continue;
      missed++;
      // These two have their work at the same height, so no plan can part them.
      expect(cast.tierce - cast.nominal).toBeGreaterThan(10);
      expect(after.tierce).toBeGreaterThan(0);
      expect(after.nominal).toBeLessThan(0);
      expect(verdict({ ...DEFAULTS, seed })).toContain('one of them will always miss');
    }
    expect(missed / sharpSeeds.length).toBeLessThan(0.2);
  });

  it('never raises a partial', () => {
    for (const seed of seeds.slice(0, 60)) {
      const cast = asCast(seed);
      const plan = planCuts(cast);
      let before = deviationsAfter(cast, plan, UNCUT);
      expect(Math.min(...plan)).toBeGreaterThanOrEqual(0);
      for (let band = 0; band < BANDS; band++) {
        const now = deviationsAfter(cast, plan, cutDownTo(UNCUT, band));
        for (const partial of TUNED) expect(now[partial]).toBeLessThanOrEqual(before[partial] + 1e-9);
        before = now;
      }
    }
  });

  it('leaves a flat partial flat', () => {
    const cast = { ...asCast(2), prime: -20 };
    expect(deviationsAfter(cast, planCuts(cast), FULLY_CUT).prime).toBeLessThanOrEqual(-20);
  });

  it('stops the rings one after another as the cutter comes down', () => {
    const cast = asCast(2);
    const plan = planCuts(cast);
    const stopsAt = CUTTING_ORDER.map((partial) =>
      Array.from({ length: BANDS }, (_, band) => band).find(
        (band) => Math.abs(deviationsAfter(cast, plan, cutDownTo(UNCUT, band))[partial]) <= ALLOWED_CENTS,
      ),
    );
    expect(stopsAt).not.toContain(undefined);
    expect(stopsAt).toEqual([...stopsAt].sort((a, b) => (a ?? 0) - (b ?? 0)));
  });

  it('does not put metal back', () => {
    const deep = cutDownTo(UNCUT, 10, 30);
    expect(sameCuts(cutDownTo(deep, 4, 10), deep)).toBe(true);
    expect(reachedBand(deep)).toBe(10);
    expect(reachedBand(UNCUT)).toBe(-1);
  });

  it('turns a small part of the bell to shavings', () => {
    const plan = planCuts(asCast(2));
    const share = shavingsShare(plan, FULLY_CUT, 1 / 13.4);
    expect(share).toBeGreaterThan(0.005);
    expect(share).toBeLessThan(0.1);
    expect(cutProfile(plan, UNCUT, 1 / 13.4)(0.3)).toBe(0);
  });
});

describe('strobe rings', () => {
  it('stand still for a partial in tune and turn the way it is wrong', () => {
    expect(ringSpeed(IN_TUNE.hum)).toBe(0);
    expect(ringSpeed(30)).toBeGreaterThan(0);
    expect(ringSpeed(-30)).toBe(-ringSpeed(30));
    expect(ringSpeed(60)).toBeCloseTo(2 * ringSpeed(30), 12);
  });

  it('never change more than three times a second at any point', () => {
    for (const partial of TUNED) {
      for (const cents of [MAX_CENTS, 400, -400]) expect(changesPerSecond(partial, cents)).toBeLessThan(3);
    }
  });

  it('carry bars in the ratio of the partials', () => {
    expect(TUNED.map((partial) => BAR_PAIRS[partial] / BAR_PAIRS.prime)).toEqual([0.5, 1, 1.2, 1.5, 2]);
  });

  it('lean by an angle when they may not turn', () => {
    expect(restingAngle(0)).toBe(0);
    expect(restingAngle(50)).toBeCloseTo(20, 9);
    expect(Math.abs(restingAngle(9999))).toBeLessThan(90);
  });
});
