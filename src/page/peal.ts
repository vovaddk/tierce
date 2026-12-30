/** Five bells rung in changes. The five lines are their paths. */
import { planStroke, type Stroke } from '../audio/plan.ts';
import { Ringer } from '../audio/ringer.ts';
import { BELLS } from '../facts.ts';
import { animate, reducedMotion } from '../frame.ts';
import type { Station } from '../lines/canvas.ts';
import { HIGHEST_FIRST, POINTS, weave } from '../lines/formations.ts';
import { type Method, plainCourse, semitonesAboveTenor, strikeTimes } from '../maths/changes.ts';
import { midiToHz } from '../maths/notes.ts';
import { sizeOf } from '../maths/size.ts';
import type { Store } from '../state.ts';
import { all, find, radios } from './dom.ts';
import type { Player } from './player.ts';
import { lineScale } from './stations.ts';

const PACES = [
  { gap: 0.42, name: 'slow' },
  { gap: 0.34, name: 'steady' },
  { gap: 0.27, name: 'medium' },
  { gap: 0.22, name: 'brisk' },
  { gap: 0.18, name: 'quick' },
] as const;
/** Seconds after the last blow before the course counts as over. */
const RING_OUT = 1.5;
/** Seconds for the colour of a blow to fade. */
const FADE = 1.1;
/** Rows are drawn no closer than this many pixels; a longer course moves past instead. */
const CLOSEST = 44;

export interface Peal {
  station: Station;
  onStart: (listener: () => void) => void;
}

export function peal(store: Store, player: Player): Peal {
  const stage = find('[data-station="weave"]');
  const button = find('[data-peal]');
  const label = find('[data-out="peal-label"]', button);
  const pace = find<HTMLInputElement>('[data-pace]');
  const figures = all('[data-row] span');
  const { engine } = player;
  let rows = plainCourse(store.state.method, BELLS);
  let blows = strikeTimes(rows, 1);
  let strokes = new Map<number, Stroke>();
  let shift = 0;
  let shownRow = -1;
  let shownBlow = -1;

  let audible = false;
  const clock = (): number => (audible ? engine.now : performance.now() / 1000);
  const ringer = new Ringer<{ at: number; bell: number }>(clock, (blow, when) => {
    const stroke = strokes.get(blow.bell);
    if (audible && stroke) engine.play(stroke, when, blow.bell);
  });

  const show = (blow: number): void => {
    if (blow === shownBlow) return;
    shownBlow = blow;
    const now = blows[Math.max(0, blow)];
    const row = now?.row ?? 0;
    if (row !== shownRow) {
      shownRow = row;
      figures.forEach((figure, i) => (figure.textContent = String(rows[row]?.[i] ?? '')));
    }
    figures.forEach((figure, i) => figure.classList.toggle('now', blow >= 0 && i === blow % BELLS));
  };

  const stop = (): void => {
    if (!ringer.ringing) return;
    ringer.stop();
    engine.silence();
    label.textContent = 'Ring the course';
    show(-1);
    shownRow = -1;
    show(-1);
  };

  const ring = async (): Promise<void> => {
    audible = await engine.start();
    player.silence();
    const { midi, wall } = store.state;
    strokes = new Map(
      Array.from({ length: BELLS }, (_, i) => {
        const strike = midiToHz(midi + semitonesAboveTenor(i + 1, BELLS));
        return [i + 1, planStroke({ strike, diameter: sizeOf(strike, wall).diameter, force: 0.5 })];
      }),
    );
    blows = strikeTimes(rows, PACES[pace.valueAsNumber - 1]?.gap ?? 0.27);
    label.textContent = 'Stop ringing';
    ringer.start(blows, 0.25);
    wake();
    for (const listener of started) listener();
  };
  const started = new Set<() => void>();

  const heard = (): number => ringer.heard(audible ? engine.latency : 0);
  const wake = animate(stage, () => {
    if (!ringer.ringing) return false;
    show(heard());
    if (ringer.elapsed > (blows.at(-1)?.at ?? 0) + RING_OUT) stop();
    return ringer.ringing;
  });

  button.addEventListener('click', () => {
    if (ringer.ringing) stop();
    else void ring();
  });
  // The ear cannot follow a course that the timers of a hidden page have pulled apart.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });

  const sayPace = (): void =>
    pace.setAttribute('aria-valuetext', PACES[pace.valueAsNumber - 1]?.name ?? 'medium');
  pace.addEventListener('input', sayPace);
  pace.addEventListener('change', () => {
    if (ringer.ringing) void ring();
  });
  sayPace();

  const showMethod = radios('method', (value) => store.set({ method: value as Method }));
  store.watch((state, previous) => {
    showMethod(state.method);
    if (state !== previous && state.method === previous.method) return;
    stop();
    rows = plainCourse(state.method, BELLS);
    blows = strikeTimes(rows, 1);
    shift = 0;
  });

  /** Place in the course, in rows. */
  const place = (): number => {
    const blow = heard();
    return blow < 0 ? 0 : blow / BELLS;
  };
  /** Seconds since a bell last struck. */
  const since = (bell: number): number => {
    for (let i = heard(); i >= 0 && i > heard() - 2 * BELLS; i--) {
      const blow = blows[i];
      if (blow?.bell === bell) return ringer.elapsed - (audible ? engine.latency : 0) - blow.at;
    }
    return Infinity;
  };

  let step = CLOSEST;
  let left = 0;
  const station: Station = {
    element: stage,
    shows: 'line',
    level: () => 0,
    moving: () => ringer.ringing,
    form(seconds, width, height) {
      const box = stage.getBoundingClientRect();
      left = Math.max(28, width * 0.028);
      const free = width - 2 * left;
      step = Math.max(CLOSEST, free / (rows.length - 1));
      const furthest = Math.max(0, (rows.length - 1) * step - free);
      const wanted = ringer.ringing ? Math.max(0, Math.min(furthest, place() * step - free * 0.35)) : 0;
      shift += (wanted - shift) * (reducedMotion.matches ? 1 : 1 - Math.exp(-seconds * 3));
      return weave(
        width,
        rows,
        { left, top: box.top, width, height: box.height },
        step,
        shift,
        lineScale(width, height),
      );
    },
    over(pen, lines) {
      if (!ringer.ringing) return;
      pen.strokeStyle = 'oklch(0.72 0.19 50)';
      HIGHEST_FIRST.forEach((partial, i) => {
        const age = since(i + 1);
        if (age < 0 || age > FADE) return;
        const { x, y, width } = lines[partial];
        const row = Math.floor(place());
        // The bell may have struck late in the row before.
        const own = blows.slice(0, heard() + 1).findLast((blow) => blow.bell === i + 1)?.row ?? row;
        const at = left - shift + own * step;
        pen.beginPath();
        for (let p = 0; p < POINTS; p++) {
          if (Math.abs((x[p] ?? 0) - at) <= step * 0.42) pen.lineTo(x[p] ?? 0, y[p] ?? 0);
        }
        // The colour narrows as it fades: over black a thinner coat would turn brown.
        pen.lineWidth = (Math.max(width, 7) + 7) * Math.sqrt(1 - age / FADE);
        pen.stroke();
      });
    },
  };
  return { station, onStart: (listener) => started.add(listener) };
}
