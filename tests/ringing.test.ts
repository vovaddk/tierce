import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Ringer } from '../src/audio/ringer.ts';
import {
  applyChange,
  BELL_COUNTS,
  METHODS,
  placeNotation,
  plainCourse,
  rounds,
  sameRow,
  semitonesAboveTenor,
  strikeTimes,
} from '../src/maths/changes.ts';
import { advance, atRest, energy } from '../src/maths/pendulum.ts';

const kinds = METHODS.flatMap((method) => BELL_COUNTS.map((bells) => ({ method, bells })));

describe('change ringing', () => {
  it('writes Plain Bob Minor as ringers do', () => {
    // -16-16-16,12: https://complib.org/method/11349
    expect(placeNotation('bob', 6)).toEqual([
      '-',
      '16',
      '-',
      '16',
      '-',
      '16',
      '-',
      '16',
      '-',
      '16',
      '-',
      '12',
    ]);
    expect(placeNotation('bob', 5)).toEqual(['5', '1', '5', '1', '5', '1', '5', '1', '5', '125']);
  });

  it('gives the known first lead of Plain Bob Minor', () => {
    const rows = plainCourse('bob', 6)
      .slice(0, 13)
      .map((row) => row.join(''));
    expect(rows).toEqual([
      '123456',
      '214365',
      '241635',
      '426153',
      '462513',
      '645231',
      '654321',
      '563412',
      '536142',
      '351624',
      '315264',
      '132546',
      '135264',
    ]);
  });

  it.each([
    ['hunt', 4, 8],
    ['hunt', 5, 10],
    ['hunt', 6, 12],
    ['bob', 4, 24],
    ['bob', 5, 40],
    ['bob', 6, 60],
  ] as const)('%s on %i bells has %i changes', (method, bells, changes) => {
    expect(plainCourse(method, bells)).toHaveLength(changes + 1);
  });

  it.each(kinds)('repeats no row and comes back to rounds: $method on $bells', ({ method, bells }) => {
    const rows = plainCourse(method, bells);
    expect(rows[0]).toEqual(rounds(bells));
    expect(rows.at(-1)).toEqual(rounds(bells));
    const texts = rows.slice(0, -1).map((row) => row.join(''));
    expect(new Set(texts).size).toBe(texts.length);
  });

  it.each(kinds)('moves no bell by more than one place: $method on $bells', ({ method, bells }) => {
    const rows = plainCourse(method, bells);
    for (let r = 1; r < rows.length; r++) {
      for (const bell of rounds(bells)) {
        expect(
          Math.abs((rows[r]?.indexOf(bell) ?? 9) - (rows[r - 1]?.indexOf(bell) ?? 0)),
        ).toBeLessThanOrEqual(1);
      }
    }
  });

  it('refuses a change that leaves a bell alone', () => {
    expect(() => applyChange([1, 2, 3], '-')).toThrow(/no partner/);
    expect(sameRow([1, 2], [1, 2, 3])).toBe(false);
  });

  it('climbs a major scale from the tenor', () => {
    expect(rounds(6).map((bell) => semitonesAboveTenor(bell, 6))).toEqual([9, 7, 5, 4, 2, 0]);
  });

  it('leaves the space of one blow after every second row', () => {
    const blows = strikeTimes([rounds(4), rounds(4), rounds(4)], 0.25);
    const firsts = blows.filter((_, i) => i % 4 === 0).map((blow) => blow.at);
    expect(firsts).toEqual([0, 1, 2.25]);
  });
});

describe('the ringer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('hands every blow over once, ahead of time and at the right moment', () => {
    let now = 10;
    const played: { at: number; when: number; handedAt: number }[] = [];
    const ringer = new Ringer(
      () => now,
      ({ at }, when) => played.push({ at, when, handedAt: now }),
    );
    const blows = Array.from({ length: 20 }, (_, i) => ({ at: i * 0.2 }));
    ringer.start(blows, 0.1);
    for (let i = 0; i < 50; i++) {
      now += 0.1;
      vi.advanceTimersByTime(100);
    }
    expect(played.map((blow) => blow.at)).toEqual(blows.map((blow) => blow.at));
    for (const blow of played) {
      expect(blow.when).toBeCloseTo(10.1 + blow.at, 9);
      expect(blow.handedAt).toBeLessThan(blow.when);
    }
    expect(ringer.heard()).toBe(19);
    ringer.stop();
    expect(ringer.ringing).toBe(false);
  });

  it('counts only what has been heard', () => {
    let now = 0;
    const ringer = new Ringer(
      () => now,
      () => undefined,
    );
    ringer.start([{ at: 0 }, { at: 0.2 }], 0.1);
    expect(ringer.heard()).toBe(-1);
    now = 0.2;
    expect(ringer.heard()).toBe(0);
    expect(ringer.heard(0.15)).toBe(-1);
    ringer.stop();
  });
});

describe('the pendulum', () => {
  const bell = { length: 0.6, damping: 0.9 };

  it('keeps the period of a small swing, 2 pi sqrt(l / g)', () => {
    let swing = { angle: 0.02, velocity: 0 };
    let crossings = 0;
    let seconds = 0;
    while (crossings < 2) {
      const next = advance(swing, { ...bell, damping: 0 }, 1 / 240);
      if (Math.sign(next.angle) !== Math.sign(swing.angle)) crossings++;
      swing = next;
      seconds += 1 / 240;
    }
    expect((seconds / 0.75) * 1).toBeCloseTo(2 * Math.PI * Math.sqrt(0.6 / 9.81), 1);
  });

  it('loses energy and comes to rest', () => {
    let swing = { angle: 0.4, velocity: 0 };
    let before = energy(swing, bell);
    for (let i = 0; i < 40; i++) {
      swing = advance(swing, bell, 0.5);
      const now = energy(swing, bell);
      expect(now).toBeLessThanOrEqual(before + 1e-3);
      before = now;
    }
    for (let i = 0; i < 80; i++) swing = advance(swing, bell, 0.25);
    expect(atRest(swing)).toBe(true);
  });
});
