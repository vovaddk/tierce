import { describe, expect, it } from 'vitest';
import { bellSection, DENSITY, insideAt, volume } from '../src/maths/profile.ts';
import { massFrom, sizeOf, soundBowRatio, WALLS } from '../src/maths/size.ts';
import { formatCentimetres, formatMass, guidePrice, specify, asText } from '../src/maths/specification.ts';
import { DEFAULTS } from '../src/state.ts';

describe('size and weight', () => {
  // Tenors in Dove's Guide for Church Bell Ringers, https://dove.cccbr.org.uk (CC BY-SA 4.0),
  // download of 29 December 2026: nominal in Hz, lip diameter in metres, weight in kilograms.
  const bells = [
    ['Exeter Cathedral', 460, 1.829, 3684],
    ["St Paul's Cathedral, London", 468, 1.753, 3125],
    ['Beverley Minster', 526, 1.553, 2105],
    ['Leeds Minster', 518, 1.537, 2057],
    ['Lincoln Cathedral', 600, 1.308, 1212],
    ['Truro Cathedral', 544, 1.464, 1719],
    ['York Minster, ring of twelve', 456, 1.721, 3020],
    ['Loughborough, All Saints', 567, 1.397, 1549],
  ] as const;

  it.each(bells)('weighs %s to within 15 percent', (_, nominal, diameter, mass) => {
    expect(Math.abs(massFrom(nominal, diameter) / mass - 1)).toBeLessThan(0.15);
  });

  it.each(bells)('finds the width of %s between a light and a heavy wall', (_, nominal, diameter) => {
    const slack = 0.03;
    expect(diameter).toBeGreaterThan(sizeOf(nominal / 2, 'light').diameter * (1 - slack));
    expect(diameter).toBeLessThan(sizeOf(nominal / 2, 'heavy').diameter * (1 + slack));
  });

  it('halves the width and leaves an eighth of the metal for an octave', () => {
    const low = sizeOf(261.63, 'medium');
    const high = sizeOf(523.25, 'medium');
    expect(low.diameter / high.diameter).toBeCloseTo(2, 3);
    expect(low.mass / high.mass).toBeCloseTo(8, 2);
  });

  it('makes a heavier wall wider and heavier for the same note', () => {
    const [light, medium, heavy] = WALLS.map((wall) => sizeOf(440, wall));
    expect(light?.mass).toBeLessThan(medium?.mass ?? 0);
    expect(medium?.mass).toBeLessThan(heavy?.mass ?? 0);
    expect(medium?.diameter).toBeLessThan(heavy?.diameter ?? 0);
  });
});

describe('the drawn section', () => {
  it.each(WALLS)('holds as much metal as the formula says, for a %s wall', (wall) => {
    const { diameter, mass } = sizeOf(440, wall);
    const drawn = volume(bellSection(soundBowRatio(wall))) * DENSITY * diameter ** 3;
    expect(Math.abs(drawn / mass - 1)).toBeLessThan(0.03);
  });

  it('is thickest at the sound bow and rises without a dent', () => {
    const { outside, inside } = bellSection(1 / 13);
    const thickness = outside.map((point, i) => {
      const inner = inside[i] ?? point;
      return { z: point.z, wall: Math.hypot(point.r - inner.r, point.z - inner.z) };
    });
    const thickest = thickness.reduce((a, b) => (b.wall > a.wall ? b : a));
    expect(thickest.wall).toBeCloseTo(1 / 13, 2);
    expect(thickest.z).toBeGreaterThan(0.04);
    expect(thickest.z).toBeLessThan(0.1);
    for (let i = 1; i < inside.length; i++) {
      expect(inside[i]?.z ?? 0).toBeGreaterThanOrEqual((inside[i - 1]?.z ?? 0) - 1e-9);
      expect(inside[i]?.r ?? 0).toBeLessThanOrEqual((inside[i - 1]?.r ?? 0) + 1e-9);
    }
  });

  it('finds the inner wall for the cutter', () => {
    const section = bellSection(1 / 13);
    const wall = insideAt(section, 0.3);
    expect(wall.z).toBeCloseTo(0.3, 1);
    expect(wall.r).toBeLessThan(0.35);
  });
});

describe('the specification', () => {
  it('gives five partials with 5 cents either way', () => {
    const spec = specify(DEFAULTS);
    expect(spec.partials.map((line) => Math.round(line.target))).toEqual([220, 440, 528, 660, 880]);
    const prime = spec.partials[1];
    expect(prime?.low).toBeCloseTo(438.73, 2);
    expect(prime?.high).toBeCloseTo(441.27, 2);
  });

  it('writes numbers the way a founder would', () => {
    expect(formatMass(496.23)).toBe('496 kg');
    expect(formatMass(2863.9)).toBe('2,860 kg');
    expect(formatMass(61.42)).toBe('61 kg');
    expect(formatCentimetres(0.942)).toBe('94.2 cm');
    expect(formatCentimetres(1.584)).toBe('158 cm');
    expect(guidePrice(496)).toBe(19300);
  });

  it('can be copied as text and says that it is no offer', () => {
    const text = asText(specify({ ...DEFAULTS, inscription: '' }));
    expect(text).toContain('A4, 440.0 Hz');
    expect(text).toContain('Inscription: none');
    expect(text).toContain('Not an offer');
  });
});
