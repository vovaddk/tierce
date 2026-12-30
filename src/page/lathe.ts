import { innerWalls, wholeSectionPath } from '../drawing.ts';
import { spokenDeviations } from '../facts.ts';
import { METAL } from '../lines/formations.ts';
import { MAX_SEED } from '../maths/casting.ts';
import { midiToHz } from '../maths/notes.ts';
import { TUNED } from '../maths/partials.ts';
import { bellSection, insideAt } from '../maths/profile.ts';
import { sizeOf, soundBowRatio } from '../maths/size.ts';
import { castingOf } from '../maths/specification.ts';
import {
  bandHeight,
  cutDownTo,
  cutProfile,
  FULL_DEPTH,
  reachedBand,
  sameCuts,
  UNCUT,
} from '../maths/tuning.ts';
import type { Store } from '../state.ts';
import { find, radios } from './dom.ts';
import type { Player } from './player.ts';

/** The cuts are a few millimetres deep. Drawn at this many times that, they can be seen. */
const EXAGGERATION = 10;
/** Length of the drawn tip, in thousandths of the lip diameter. */
const TIP = 40;
/** While the cutter moves, the bell is struck again as soon as the last stroke is this old. */
const RESTRIKE = 0.9;

export function lathe(store: Store, player: Player): void {
  const root = find('[data-lathe]');
  const cutter = find<HTMLInputElement>('[data-cutter]', root);
  const bell = find('[data-lathe-bell]', root);
  const old = find('[data-lathe-old]', root);
  const tool = find('[data-lathe-tool]', root);
  const arm = find('[data-lathe-arm]', root);
  const tip = find('[data-lathe-tip]', root);
  const labels = TUNED.map((partial) => ({ partial, element: find(`[data-label="${partial}"]`) }));
  let depth = FULL_DEPTH;

  const draw = (): void => {
    const { state } = store;
    const soundBow = soundBowRatio(state.wall);
    const cut = cutProfile(castingOf(state.seed).plan, state.cuts, soundBow);
    const section = bellSection(soundBow, (z) => cut(z) * EXAGGERATION);
    bell.setAttribute('d', wholeSectionPath(section));
    old.setAttribute('d', innerWalls(bellSection(soundBow)));
    old.toggleAttribute('hidden', sameCuts(state.cuts, UNCUT));

    const z = bandHeight(Math.max(0, cutter.valueAsNumber - 1));
    const reach = insideAt(section, z).r * 1000 - TIP;
    tool.setAttribute('transform', `translate(0 ${-z * 1000})`);
    arm.setAttribute('d', `M0 0H${reach}`);
    tip.setAttribute('transform', `translate(${reach} 0)`);
    for (const { partial, element } of labels) {
      const [low, high] = METAL[partial];
      element.toggleAttribute('data-near', cutter.value !== '0' && z > low && z <= high);
    }
    const height = Math.max(0, z) * sizeOf(midiToHz(state.midi), state.wall).diameter * 100;
    cutter.setAttribute(
      'aria-valuetext',
      `${height.toFixed(0)} cm above the lip. ${spokenDeviations(state)}`,
    );
  };

  let fromCutter = false;
  cutter.addEventListener('input', () => {
    const cuts = cutDownTo(store.state.cuts, cutter.valueAsNumber - 1, depth);
    if (sameCuts(cuts, store.state.cuts)) {
      draw();
      return;
    }
    fromCutter = true;
    store.set({ cuts });
    fromCutter = false;
    if (player.since > RESTRIKE) void player.strike({ force: 0.6 });
  });

  store.watch((state) => {
    if (!fromCutter) cutter.value = String(reachedBand(state.cuts) + 1);
    draw();
  });

  const showDepth = radios('depth', (value) => {
    depth = Number(value);
    // A new depth is a new pass, and a pass begins at the shoulder.
    cutter.value = '0';
    draw();
  });
  showDepth(String(depth));

  find('[data-recast]').addEventListener('click', () => {
    store.set({ seed: (store.state.seed % MAX_SEED) + 1, cuts: UNCUT });
    void player.strike();
  });
  find('[data-uncut]').addEventListener('click', () => {
    store.set({ cuts: UNCUT });
    if (player.engine.started) void player.strike();
  });
}
