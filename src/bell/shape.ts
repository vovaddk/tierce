/** Geometry of the bell in space. One unit is the lip diameter, y is up, the lip lies at y = 0. */
import { LatheGeometry, Vector2 } from 'three';
import { bellSection, type Point, type Section } from '../maths/profile.ts';

/** The band between the two upper pairs of wires, where the words stand. */
export const BAND = { low: 0.528, high: 0.609 };

/** Moulding wires: height above the lip, half width, how far they stand out. */
const WIRES: readonly (readonly [number, number, number])[] = [
  [0.012, 0.007, 0.004],
  [0.093, 0.006, 0.006],
  [0.134, 0.0045, 0.0045],
  [0.148, 0.007, 0.0075],
  [0.162, 0.0045, 0.0045],
  [0.498, 0.0045, 0.005],
  [0.513, 0.007, 0.008],
  [0.624, 0.007, 0.008],
  [0.639, 0.0045, 0.005],
  [0.7, 0.006, 0.006],
];

/** Half round wires added to the outside, sampled finely enough to catch the light. */
function withWires(outside: readonly Point[]): Point[] {
  const out: Point[] = [];
  outside.forEach((a, i) => {
    const b = outside[i + 1];
    if (!b) {
      out.push(a);
      return;
    }
    const length = Math.hypot(b.r - a.r, b.z - a.z);
    const steps = Math.max(1, Math.ceil(length / 0.0018));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const r = a.r + (b.r - a.r) * t;
      const z = a.z + (b.z - a.z) * t;
      let lift = 0;
      for (const [at, half, height] of WIRES) {
        const x = Math.abs(z - at) / half;
        if (x < 1) lift = Math.max(lift, height * Math.sqrt(1 - x * x));
      }
      out.push({ r: r + (lift * (b.z - a.z)) / length, z: z - (lift * (b.r - a.r)) / length });
    }
  });
  return out;
}

function lathe(points: readonly Point[], segments: number): LatheGeometry {
  return new LatheGeometry(
    points.map((point) => new Vector2(Math.max(0, point.r), point.z)),
    segments,
  );
}

export interface BellShape {
  section: Section;
  outside: LatheGeometry;
  inside: LatheGeometry;
}

export function bellShape(soundBow: number, segments: number): BellShape {
  const section = bellSection(soundBow);
  const outside = lathe(withWires(section.outside), segments);
  // The words are a texture that covers the band alone and is empty at its edges.
  const position = outside.getAttribute('position');
  const uv = outside.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, (position.getY(i) - BAND.low) / (BAND.high - BAND.low));
  }
  const lip = section.outside[0] ?? { r: 0.5, z: 0 };
  const inside = lathe([...[...section.inside].reverse(), lip], segments);
  return { section, outside, inside };
}
