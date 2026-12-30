import { graphics } from './graphics.ts';
import { drawLines } from './lines/canvas.ts';
import { bind } from './page/bind.ts';
import { all, find } from './page/dom.ts';
import { copying, enquiry } from './page/enquiry.ts';
import { lathe } from './page/lathe.ts';
import { peal } from './page/peal.ts';
import { Player } from './page/player.ts';
import { sign } from './page/sign.ts';
import { stationsOf } from './page/stations.ts';
import { ear, touch } from './page/touch.ts';
import { parse, Store } from './state.ts';

const store = new Store(parse(location.search));
const player = new Player(store);

bind(store, player);
lathe(store, player);
enquiry(store);
copying(store);

const { station, onStart } = peal(store, player);
const stations = stationsOf(store, player, station);
const wake = drawLines(find<HTMLCanvasElement>('[data-lines]'), stations.list);
player.onStrike(wake);
onStart(wake);
store.watch(wake);
touch(player);
ear(store, player);
requestAnimationFrame(() => document.documentElement.classList.add('drawn'));

const hold = find('[data-hold]');
hold.addEventListener('click', () => {
  stations.held = !stations.held;
  hold.setAttribute('aria-pressed', String(stations.held));
  wake();
});

const volume = find<HTMLInputElement>('[data-volume]');
volume.addEventListener('input', () => {
  player.engine.volume = volume.valueAsNumber / 100;
});

sign(find('.sign'));
const parts = find('#parts');
for (const link of all('a', parts)) link.addEventListener('click', () => parts.hidePopover());

document.addEventListener('visibilitychange', () => {
  void (document.hidden ? player.engine.suspend() : player.engine.resume());
});

async function hangBell(stage: HTMLElement): Promise<void> {
  // Asked before the download: three.js would log an error, and the drawing is already in place.
  if (graphics === 'none') throw new Error('this browser has no WebGL 2');
  const { BellView } = await import('./bell/view.ts');
  const view = new BellView(store, stage);
  await view.start();
  player.swing = (force) => view.swing(force);
  const turn = find<HTMLInputElement>('[data-turn]');
  turn.addEventListener('input', () => view.turnTo(turn.valueAsNumber));
  view.onTurn = (degrees) => {
    if (document.activeElement !== turn) turn.value = String(degrees);
  };
}

/** The bell comes late on the page, so its code is fetched when the visitor is on the way there. */
const stage = find('[data-stage]');
new IntersectionObserver(
  (entries, observer) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    hangBell(stage).catch((error: unknown) => {
      console.info('The bell stays a drawing:', error instanceof Error ? error.message : error);
    });
  },
  { rootMargin: '150% 0px' },
).observe(stage);
