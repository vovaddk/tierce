import { describe, expect, it } from 'vitest';
import {
  bell,
  blend,
  dashes,
  each,
  type Formation,
  HIGHEST_FIRST,
  lengthOf,
  level,
  METAL,
  POINTS,
  RINGS,
  rings,
  WAVES,
  weave,
} from '../src/lines/formations.ts';
import { METHODS, plainCourse } from '../src/maths/changes.ts';
import { TUNED_RATIO } from '../src/maths/partials.ts';
import { bellSection, HEIGHT } from '../src/maths/profile.ts';
import { soundBowRatio, WALLS } from '../src/maths/size.ts';
import { BAR_PAIRS } from '../src/maths/strobe.ts';

const ACROSS = 1200;
const heights = each((_, i) => 100 + i * 180);
const section = bellSection(soundBowRatio('medium'));
const place = { middle: 600, lip: 700, size: 600 };
const box = { left: 30, top: 200, width: ACROSS, height: 400 };
const still = each(() => 0);
const course = plainCourse('hunt', 5);

const formations: Record<string, Formation> = {
  level: level(ACROSS, heights, 1),
  bell: bell(ACROSS, section, place, 1),
  rings: rings({ x: 600, y: 400, radius: 380 }, still),
  weave: weave(ACROSS, course, box, 114, 0, 1),
};

describe('every formation', () => {
  it.each(Object.entries(formations))('has the same points in each line: %s', (_, formation) => {
    for (const partial of HIGHEST_FIRST) {
      const { x, y, width } = formation[partial];
      expect(x).toHaveLength(POINTS);
      expect(y).toHaveLength(POINTS);
      expect([...x, ...y].every(Number.isFinite)).toBe(true);
      expect(width).toBeGreaterThan(0);
    }
  });

  it('blends from one to the next without a jump', () => {
    const { level: a, bell: b } = formations;
    if (!a || !b) throw new Error('missing');
    expect(blend(a, b, 0)).toBe(a);
    expect(blend(a, b, 1)).toBe(b);
    const half = blend(a, b, 0.5).tierce;
    expect(half.y[180]).toBeCloseTo(((a.tierce.y[180] ?? 0) + (b.tierce.y[180] ?? 0)) / 2, 3);
  });
});

describe('the straight lines', () => {
  it('are heavier the deeper the partial', () => {
    const widths = HIGHEST_FIRST.map((partial) => formations.level?.[partial].width ?? 0);
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
  });

  it('swing in the ratio of the partials', () => {
    for (const partial of HIGHEST_FIRST) {
      expect(WAVES[partial] / WAVES.hum).toBeCloseTo(TUNED_RATIO[partial] / TUNED_RATIO.hum, 6);
    }
  });

  it('swing by no more than asked, and not yet where the wave has not arrived', () => {
    const waves = each(() => ({ height: 50, phase: 1, from: 0, reach: 0.4 }));
    const { x, y } = level(ACROSS, heights, 1, waves).hum;
    let most = 0;
    for (let i = 0; i < POINTS; i++) {
      const off = Math.abs((y[i] ?? 0) - heights.hum);
      most = Math.max(most, off);
      if ((x[i] ?? 0) > ACROSS * 0.41) expect(off).toBeLessThan(1e-3);
    }
    expect(most).toBeGreaterThan(40);
    expect(most).toBeLessThanOrEqual(50);
  });
});

describe('the bell drawn by five lines', () => {
  it('gives every height of the wall to exactly one partial', () => {
    const bands = HIGHEST_FIRST.map((partial) => METAL[partial]).sort((a, b) => a[0] - b[0]);
    expect(bands[0]?.[0]).toBe(0);
    expect(bands.at(-1)?.[1]).toBe(HEIGHT);
    for (let i = 1; i < bands.length; i++) expect(bands[i]?.[0]).toBe(bands[i - 1]?.[1]);
  });

  it.each(WALLS)('is as wide as the lip and as high as the bell, wall: %s', (wall) => {
    const { nominal, quint } = bell(ACROSS, bellSection(soundBowRatio(wall)), place, 1);
    expect(nominal.y[0]).toBeCloseTo(place.lip, 3);
    expect(Math.min(...quint.y)).toBeCloseTo(place.lip - HEIGHT * place.size, 0);
    // The line of the nominal leaves the lip half a diameter to the left of the middle.
    const leaves = nominal.x.findIndex((_, i) => (nominal.y[i] ?? 0) < place.lip - 0.5);
    expect(Math.abs((nominal.x[leaves] ?? 0) - (place.middle - place.size / 2))).toBeLessThan(12);
  });
});

describe('the disc', () => {
  it('is five closed rings that do not touch', () => {
    const { x, y } = rings({ x: 0, y: 0, radius: 100 }, still).hum;
    expect(x[0]).toBeCloseTo(x[POINTS - 1] ?? 1, 3);
    expect(y[0]).toBeCloseTo(y[POINTS - 1] ?? 1, 3);
    const outwards = [...HIGHEST_FIRST].reverse();
    for (let i = 1; i < outwards.length; i++) {
      const inner = outwards[i - 1];
      const outer = outwards[i];
      if (inner && outer) expect(RINGS[outer].inner).toBeGreaterThan(RINGS[inner].outer);
    }
  });

  it('carries whole bars only, and a full turn brings them back', () => {
    for (const partial of HIGHEST_FIRST) {
      const line = {
        ...rings(
          { x: 0, y: 0, radius: 300 },
          each(() => 1),
        )[partial],
      };
      const { bar, gap, offset } = dashes(partial, line);
      expect(lengthOf(line) / (bar + gap)).toBeCloseTo(BAR_PAIRS[partial], 6);
      expect(bar).toBeCloseTo(gap, 6);
      expect(Math.abs(offset / (bar + gap)) % 1).toBeCloseTo(0, 6);
    }
  });
});

describe('the paths of the bells', () => {
  it.each(METHODS)('put every bell in its place in every row: %s', (method) => {
    const rows = plainCourse(method, 5);
    const step = 60;
    const drawn = weave(ACROSS, rows, box, step, 200, 1);
    HIGHEST_FIRST.forEach((partial, i) => {
      const { x, y } = drawn[partial];
      for (let p = 0; p < POINTS; p++) {
        const at = ((x[p] ?? 0) - box.left + 200) / step;
        const row = Math.round(at);
        // While a row strikes, a quarter of a step on either side, the path is level.
        if (Math.abs(at - row) > 0.24 || row < 0 || row >= rows.length) continue;
        const lane = Math.floor((((y[p] ?? 0) - box.top) / box.height) * 5);
        expect(rows[row]?.[lane]).toBe(i + 1);
      }
    });
  });
});
