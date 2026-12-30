/** Drawings as strings of SVG: the build puts them in the page, the browser redraws them later. */
import type { TunedPartial } from './maths/partials.ts';
import { bellSection, outline, type Point, type Section } from './maths/profile.ts';
import { soundBowRatio } from './maths/size.ts';

const n = (value: number): string => String(Math.round(value * 10) / 10);

export const LABEL: Readonly<Record<TunedPartial, string>> = {
  hum: 'Hum',
  prime: 'Prime',
  tierce: 'Tierce',
  quint: 'Quint',
  nominal: 'Nominal',
};

/** Section drawings are in thousandths of the lip diameter, z upwards, lip at y = 0. */
const at = (point: Point, side: 1 | -1 = 1): string => `${n(point.r * 1000 * side)} ${n(-point.z * 1000)}`;

function halfPath(section: Section, side: 1 | -1): string {
  return `M${outline(section)
    .map((point) => at(point, side))
    .join('L')}Z`;
}

export function wholeSectionPath(section: Section): string {
  return halfPath(section, 1) + halfPath(section, -1);
}

/** The inner wall as it was cast, for the dotted line that shows what has been taken off. */
export function innerWalls(section: Section): string {
  const points = section.inside.slice(0, -6);
  return ([1, -1] as const).map((side) => `M${points.map((point) => at(point, side)).join('L')}`).join('');
}

/** Outside of the whole bell, for the view from the front. */
export function silhouettePath(section: Section): string {
  const right = section.outside.map((point) => at(point));
  const left = [...section.outside].reverse().map((point) => at(point, -1));
  return `M${[...right, ...left].join('L')}Z`;
}

/** The bell from the front, shown until the 3D bell is ready, or instead of it. */
export function bellDrawing(words: string): string {
  const section = bellSection(soundBowRatio('medium'));
  const wire = (z: number): string => {
    const r =
      section.outside.reduce((best, p) => (Math.abs(p.z - z) < Math.abs(best.z - z) ? p : best)).r * 1000;
    return `<path d="M${n(-r)} ${n(-z * 1000)}Q0 ${n(-z * 1000 + r * 0.16)} ${n(r)} ${n(-z * 1000)}"/>`;
  };
  return (
    `<svg class="bell-drawing" viewBox="-560 -960 1120 1120" aria-hidden="true">` +
    `<rect class="stock" x="-330" y="-930" width="660" height="120" rx="60"/>` +
    `<rect class="stock" x="-70" y="-830" width="140" height="96"/>` +
    `<circle class="clapper" cx="0" cy="18" r="62"/>` +
    `<path class="bronze" d="${silhouettePath(section)}"/>` +
    `<g class="wires">${[0.06, 0.13, 0.145, 0.5, 0.515, 0.62, 0.635].map(wire).join('')}</g>` +
    `<text class="words" y="-552" data-out="words">${words}</text>` +
    `</svg>`
  );
}
