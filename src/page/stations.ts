/** What the five lines draw in each part of the page. */
import { reducedMotion } from '../frame.ts';
import {
  bell,
  type Formation,
  HIGHEST_FIRST,
  each,
  level,
  rings,
  type Wave,
  WAVES,
} from '../lines/formations.ts';
import type { Station } from '../lines/canvas.ts';
import { midiToHz } from '../maths/notes.ts';
import type { TunedPartial } from '../maths/partials.ts';
import { bellSection, HEIGHT } from '../maths/profile.ts';
import { sizeOf, soundBowRatio } from '../maths/size.ts';
import { currentDeviations } from '../maths/specification.ts';
import { restingAngle, ringSpeed } from '../maths/strobe.ts';
import type { Store } from '../state.ts';
import { find } from './dom.ts';
import type { Player } from './player.ts';

/** Turns of the wave of the hum in a second. A point of a line then moves under 3 times a second. */
const SWING = 0.34;
/** Seconds a ring needs to take up a new speed: different, so that they stop one after another. */
const INERTIA: Readonly<Record<TunedPartial, number>> = {
  quint: 0.18,
  hum: 0.32,
  prime: 0.5,
  tierce: 0.72,
  nominal: 1,
};

export function lineScale(width: number, height: number): number {
  return Math.max(0.6, Math.min(1.25, Math.min(width / 1200, height / 820)));
}

export interface Stations {
  list: Station[];
  held: boolean;
}

export function stationsOf(store: Store, player: Player, weave: Station): Stations {
  const part = (name: string): HTMLElement => find(`[data-station="${name}"]`);

  /** Straight lines through the markers of one part. They swing by a share of the free height. */
  const straight = (name: string, shows: Station['shows'], room: number): Station => {
    const element = part(name);
    const marks = each((partial) => find(`[data-line="${partial}"]`, element));
    return {
      element,
      shows,
      level: (partial) => player.glow(partial),
      moving: () => player.glowing,
      form(_, width, height) {
        const heights = each((partial) => {
          const box = marks[partial].getBoundingClientRect();
          return box.top + box.height / 2;
        });
        const free = Math.abs(heights.hum - heights.nominal) / 4;
        const waves = each((partial): Wave => {
          const { level: loud, seconds, from } = player.sounding(partial);
          return {
            height: reducedMotion.matches ? 0 : loud ** 1.4 * free * room,
            // Slower than the tone by the same factor for every line.
            phase: 2 * Math.PI * SWING * Math.sqrt(WAVES[partial] / WAVES.hum) * Math.min(seconds, 60),
            from,
            reach: seconds * 2.4,
          };
        });
        return level(width, heights, lineScale(width, height), waves);
      },
    };
  };

  const metal = part('bell');
  const smallest = sizeOf(midiToHz(84), 'light').diameter;
  const largest = sizeOf(midiToHz(60), 'heavy').diameter;
  const share = (): number => {
    const { midi, wall } = store.state;
    const { diameter } = sizeOf(midiToHz(midi), wall);
    // The drawing hints at the real size: true scale would leave the small bells a dot.
    return 0.55 + (0.45 * Math.log(diameter / smallest)) / Math.log(largest / smallest);
  };
  let size = share();
  let wanted = size;
  store.watch(() => (wanted = share()));
  const contour: Station = {
    element: metal,
    shows: 'line',
    level: (partial) => player.glow(partial),
    moving: () => player.glowing || size !== wanted,
    form(seconds, width, height) {
      size = reducedMotion.matches ? wanted : size + (wanted - size) * (1 - Math.exp(-seconds * 9));
      if (Math.abs(size - wanted) < 1e-3) size = wanted;
      metal.style.setProperty('--scale', size.toFixed(4));
      const box = metal.getBoundingClientRect();
      const phone = width < 768 || height > width;
      return bell(
        width,
        bellSection(soundBowRatio(store.state.wall)),
        { middle: width * (phone ? 0.6 : 0.5), lip: box.bottom, size: (box.height / HEIGHT) * size },
        lineScale(width, height),
      );
    },
  };

  const disc = part('rings');
  const speed = each(() => 0);
  const angle = each(() => 0);
  const stations: Stations = { list: [], held: false };
  const strobe: Station = {
    element: disc,
    shows: 'bars',
    level: (partial) => player.glow(partial),
    moving: () => player.glowing || HIGHEST_FIRST.some((partial) => speed[partial] !== 0) || strobeWants(),
    form(seconds): Formation {
      const deviations = currentDeviations(store.state);
      for (const partial of HIGHEST_FIRST) {
        if (reducedMotion.matches) {
          speed[partial] = 0;
          angle[partial] = restingAngle(deviations[partial]) / 360;
          continue;
        }
        const target = targetSpeed(partial);
        const inertia = stations.held ? 0.1 : INERTIA[partial];
        speed[partial] += (target - speed[partial]) * (1 - Math.exp(-seconds / inertia));
        if (Math.abs(target - speed[partial]) < 1e-4) speed[partial] = target;
        angle[partial] = (angle[partial] + (speed[partial] * seconds) / (2 * Math.PI)) % 1;
      }
      const box = disc.getBoundingClientRect();
      return rings(
        { x: box.left + box.width / 2, y: box.top + box.height / 2, radius: box.width / 2 },
        angle,
      );
    },
  };
  function targetSpeed(partial: TunedPartial): number {
    const cents = currentDeviations(store.state)[partial];
    return stations.held || Math.abs(cents) < 0.5 ? 0 : ringSpeed(cents);
  }
  function strobeWants(): boolean {
    return !reducedMotion.matches && HIGHEST_FIRST.some((partial) => targetSpeed(partial) !== speed[partial]);
  }

  stations.list = [
    straight('rows', 'row', 0.34),
    straight('ladder', 'line', 0.2),
    contour,
    strobe,
    weave,
    straight('bronze', 'line', 0.3),
    straight('ruled', 'line', 0.05),
  ];
  return stations;
}
