/** The rows of the first screen, the other places that strike, and the note that is only in the ear. */
import { animate } from '../frame.ts';
import { midiToHz } from '../maths/notes.ts';
import { strikeComesFromUpperPartials, TUNED, type TunedPartial } from '../maths/partials.ts';
import type { Store } from '../state.ts';
import { all, find } from './dom.ts';
import type { Player } from './player.ts';

const partialOf = (element: HTMLElement): TunedPartial => element.dataset.only as TunedPartial;

export function touch(player: Player): void {
  const rows = all('[data-touch]');
  let strumming = false;
  /** A mouse button sounds going down. The click that follows it must not sound again. */
  let sounded = false;

  const letGo = (): void => {
    for (const partial of [...player.held]) player.hold(partial, false);
    strumming = false;
  };
  for (const row of rows) {
    const partial = partialOf(row);
    row.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      player.hold(partial, true);
      // With a mouse the button can be drawn across all five lines like a hand across strings.
      strumming = event.pointerType === 'mouse';
      sounded = strumming;
      if (!strumming) return;
      if (row.hasPointerCapture(event.pointerId)) row.releasePointerCapture(event.pointerId);
      void player.strike({ only: partial, from: event.clientX / innerWidth });
    });
    row.addEventListener('pointerenter', (event) => {
      if (!strumming || event.buttons !== 1 || player.held.has(partial)) return;
      for (const other of [...player.held]) player.hold(other, false);
      player.hold(partial, true);
      void player.strike({ only: partial, from: event.clientX / innerWidth });
    });
    row.addEventListener('click', (event) => {
      const already = sounded && event.detail > 0;
      sounded = false;
      if (already) return;
      // A press of a key has no place of its own: the wave then starts at the name.
      const from = event.detail === 0 ? 0.85 : event.clientX / innerWidth;
      void player.strike({ only: partial, from });
    });
  }
  for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, letGo);

  for (const button of all('[data-only]:not([data-touch])')) {
    button.addEventListener('click', () => void player.strike({ only: partialOf(button) }));
  }
  for (const button of all('[data-strike]')) button.addEventListener('click', () => void player.strike());
  find('[data-without-prime]').addEventListener('click', () => void player.strike({ without: 'prime' }));

  const labels = TUNED.map((partial) => ({ partial, element: find(`[data-label="${partial}"]`) }));
  player.onStrike(
    animate(find('.labels'), () => {
      for (const { partial, element } of labels)
        element.classList.toggle('sounding', player.glow(partial) > 0.02);
      return player.glowing;
    }),
  );
}

/** The strike note is heard while the nominal and its relatives sound, and in no partial alone. */
export function ear(store: Store, player: Player): void {
  const row = find('[data-ear]');
  player.onStrike(
    animate(row, () => {
      const inRange = strikeComesFromUpperPartials(midiToHz(store.state.midi) * 2);
      row.style.setProperty('--ear', inRange ? player.whole('nominal').toFixed(3) : '0');
      return player.glowing;
    }),
  );
}
