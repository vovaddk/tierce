/** Draws the five lines behind the page and leads them from one part to the next. */
import { animate, reducedMotion } from '../frame.ts';
import { graphics } from '../graphics.ts';
import type { TunedPartial } from '../maths/partials.ts';
import { blend, dashes, type Formation, HIGHEST_FIRST, type Line, POINTS } from './formations.ts';

const INK = 'oklch(0.17 0.015 172)';
const HOT = 'oklch(0.72 0.19 50)';
/** Clear space around words that interrupt a line, in pixels. */
const GAP = 10;

export interface Station {
  /** The part of the page this formation belongs to. */
  element: HTMLElement;
  form(seconds: number, width: number, height: number): Formation;
  /** How strongly a partial sounds here, 0 to 1. */
  level(partial: TunedPartial): number;
  /** What turns orange: the row the line lies in, the line itself, or the gaps between its bars. */
  shows: 'row' | 'line' | 'bars';
  /** True while something moves without being touched. */
  moving?: () => boolean;
  /** Drawn on top once the lines have arrived. */
  over?: (pen: CanvasRenderingContext2D, lines: Formation) => void;
}

function trace(pen: CanvasRenderingContext2D, { x, y }: Line): void {
  pen.beginPath();
  pen.moveTo(x[0] ?? 0, y[0] ?? 0);
  for (let i = 1; i < POINTS; i++) pen.lineTo(x[i] ?? 0, y[i] ?? 0);
}

export function drawLines(canvas: HTMLCanvasElement, stations: readonly Station[]): () => void {
  // The option keeps this canvas on the processor. With a graphics card that is half as fast.
  const context = canvas.getContext('2d', { willReadFrequently: graphics !== 'card' });
  if (!context) return () => undefined;
  const pen = context;
  const gaps = [...document.querySelectorAll<HTMLElement>('[data-gap]')];
  /** The lines change with the part, not with the drawing in it, which may lie further down. */
  const parts = stations.map(({ element }) => element.closest('section') ?? element);
  let width = 0;
  let height = 0;

  const fit = (): void => {
    const ratio = Math.min(2, devicePixelRatio);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  /** Everything but the places where words stand in the way of a line. */
  function clipWords(): void {
    for (const gap of gaps) {
      const box = gap.getBoundingClientRect();
      if (box.width === 0 || box.bottom < 0 || box.top > height) continue;
      // One clip for each: where two gaps overlap, one shared path would open a hole.
      pen.beginPath();
      pen.rect(0, 0, width, height);
      pen.rect(box.left - GAP, box.top - 2, box.width + 2 * GAP, box.height + 4);
      pen.clip('evenodd');
    }
  }

  function paint(lines: Formation, from: Station, to: Station, t: number): void {
    const share = (shows: Station['shows'], partial: TunedPartial): number =>
      Math.max(
        from.shows === shows ? from.level(partial) * (1 - t) : 0,
        to.shows === shows ? to.level(partial) * t : 0,
      );
    const row = (from.shows === 'row' && t < 1 ? from : to).element.getBoundingClientRect();
    HIGHEST_FIRST.forEach((partial, i) => {
      const level = share('row', partial);
      if (level === 0) return;
      pen.globalAlpha = level;
      pen.fillStyle = HOT;
      const top = Math.round(row.top + (row.height * i) / 5);
      pen.fillRect(0, top, width, Math.round(row.top + (row.height * (i + 1)) / 5) - top);
    });

    pen.save();
    clipWords();
    pen.lineJoin = 'round';
    for (const partial of HIGHEST_FIRST) {
      const line = lines[partial];
      trace(pen, line);
      pen.lineWidth = line.width;
      const between = share('bars', partial);
      if (between > 0) {
        // Mixed with the paper and not see-through: rings on their way to the next part overlap.
        pen.strokeStyle = `color-mix(in oklab, ${HOT} ${(between * 100).toFixed(1)}%, white)`;
        pen.stroke();
      }
      if (line.bars > 0) {
        const { bar, gap, offset } = dashes(partial, line);
        pen.setLineDash([bar, gap]);
        pen.lineDashOffset = offset;
      }
      pen.globalAlpha = 1;
      pen.strokeStyle = INK;
      pen.stroke();
      const own = share('line', partial);
      if (own > 0) {
        // The colour fills the line from its middle, so that ink and orange never mix to brown.
        pen.lineWidth = line.width * Math.sqrt(own);
        pen.strokeStyle = HOT;
        pen.stroke();
      }
      pen.setLineDash([]);
      pen.globalAlpha = 1;
    }
    if (from === to || t === 0) from.over?.(pen, lines);
    else if (t === 1) to.over?.(pen, lines);
    pen.restore();
  }

  const wake = animate(canvas, (seconds) => {
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) fit();
    pen.clearRect(0, 0, width, height);
    const tops = parts.map((part) => part.getBoundingClientRect());
    const seen = new Set<Station>();

    if (reducedMotion.matches) {
      // Nothing travels: every part shows its own lines in its own place.
      stations.forEach((station, i) => {
        const box = tops[i];
        if (!box || box.bottom < 0 || box.top > height) return;
        seen.add(station);
        pen.save();
        pen.beginPath();
        pen.rect(0, box.top, width, box.height);
        pen.clip();
        paint(station.form(seconds, width, height), station, station, 0);
        pen.restore();
      });
    } else {
      let to = stations[0];
      let from = to;
      let t = 1;
      stations.forEach((station, i) => {
        const box = tops[i];
        if (i === 0 || !box) return;
        const way = (height * 0.66 - box.top) / (height * 0.58);
        if (way <= 0) return;
        from = stations[i - 1];
        to = station;
        t = Math.min(1, way);
      });
      if (!from || !to) return false;
      const smooth = t * t * (3 - 2 * t);
      if (smooth < 1) seen.add(from);
      seen.add(to);
      const arrived = to.form(seconds, width, height);
      paint(
        from === to || smooth >= 1 ? arrived : blend(from.form(seconds, width, height), arrived, smooth),
        from,
        to,
        smooth,
      );
    }
    return [...seen].some(
      (station) => station.moving?.() === true || HIGHEST_FIRST.some((partial) => station.level(partial) > 0),
    );
  });

  addEventListener('scroll', wake, { passive: true });
  new ResizeObserver(wake).observe(document.body);
  new ResizeObserver(wake).observe(canvas);
  reducedMotion.addEventListener('change', wake);
  return wake;
}
