/** Ties the state to the texts and controls that show it, to the address bar and to the live region. */
import { facts, spokenDeviations } from '../facts.ts';
import { HIGHEST_NOTE, LOWEST_NOTE, midiToHz, noteNameSpoken } from '../maths/notes.ts';
import { formatCentimetres, formatMass } from '../maths/specification.ts';
import { sizeOf, type Wall } from '../maths/size.ts';
import { cleanInscription, serialise, type Store } from '../state.ts';
import { all, find, radios, settled } from './dom.ts';
import type { Player } from './player.ts';

function bindTexts(store: Store): void {
  const targets = new Map<string, HTMLElement[]>();
  for (const element of all('[data-out]')) {
    const key = element.dataset.out ?? '';
    targets.set(key, [...(targets.get(key) ?? []), element]);
  }
  store.watch((state) => {
    for (const [key, text] of Object.entries(facts(state))) {
      for (const element of targets.get(key) ?? []) {
        if (element.textContent !== text) element.textContent = text;
      }
    }
  });
}

function bindNote(store: Store, player: Player): void {
  const slider = find<HTMLInputElement>('[data-note]');
  slider.min = String(LOWEST_NOTE);
  slider.max = String(HIGHEST_NOTE);
  slider.addEventListener('input', () => store.set({ midi: slider.valueAsNumber }));
  // Before the first strike the page stays silent, whatever the visitor moves.
  slider.addEventListener('change', () => {
    if (player.engine.started) void player.strike();
  });
  store.watch(({ midi, wall }) => {
    const { diameter, mass } = sizeOf(midiToHz(midi), wall);
    slider.value = String(midi);
    slider.setAttribute(
      'aria-valuetext',
      `${noteNameSpoken(midi)}, ${formatCentimetres(diameter)} across, ${formatMass(mass)}`,
    );
  });
}

function bindWall(store: Store, player: Player): void {
  const showWall = radios('wall', (value) => {
    store.set({ wall: value as Wall });
    if (player.engine.started) void player.strike();
  });
  store.watch(({ wall }) => showWall(wall));
}

/** The words may run over several lines; a long one shrinks until it fits the width. */
function bindWords(store: Store): void {
  const field = find<HTMLTextAreaElement>('[data-inscription]');
  const pen = document.createElement('canvas').getContext('2d');
  const fit = (): void => {
    field.style.setProperty('--fit', '1');
    const { fontWeight, fontStretch, fontFamily, letterSpacing, fontSize } = getComputedStyle(field);
    if (pen) {
      pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
      const size = parseFloat(fontSize);
      // The canvas knows neither the width of the letters nor their spacing, so both are added here.
      const wider = parseFloat(fontStretch) / 100;
      const widest = Math.max(
        1,
        ...field.value
          .toLocaleUpperCase('en-GB')
          .split(' ')
          .map((word) => pen.measureText(word).width * wider + word.length * parseFloat(letterSpacing)),
      );
      const free = field.clientWidth - size * 0.12;
      field.style.setProperty('--fit', Math.min(1, free / widest).toFixed(3));
    }
    if (!CSS.supports('field-sizing', 'content')) {
      field.style.height = 'auto';
      field.style.height = `${field.scrollHeight}px`;
    }
  };
  field.addEventListener('input', () => {
    const clean = cleanInscription(field.value);
    if (clean !== field.value.toLocaleUpperCase('en-GB')) field.value = clean;
    store.set({ inscription: clean.trimEnd() });
    fit();
  });
  field.value = store.state.inscription;
  fit();
  void document.fonts.ready.then(fit);
  new ResizeObserver(settled(60, fit)).observe(document.documentElement);
}

function bindAddress(store: Store): void {
  const write = settled(250, () => {
    history.replaceState(null, '', `${location.pathname}${serialise(store.state)}${location.hash}`);
  });
  store.watch((state, previous) => {
    if (state !== previous) write();
  });
}

function bindSpeech(store: Store): void {
  const live = find('[data-spoken]');
  const say = settled(900, () => {
    const { state } = store;
    const { diameter, mass } = sizeOf(midiToHz(state.midi), state.wall);
    live.textContent = `${noteNameSpoken(state.midi)}, ${formatCentimetres(diameter)} across, about ${formatMass(mass)}. ${spokenDeviations(state)}.`;
  });
  store.watch((state, previous) => {
    if (state !== previous) say();
  });
}

export function bind(store: Store, player: Player): void {
  bindTexts(store);
  bindNote(store, player);
  bindWall(store, player);
  bindWords(store);
  bindAddress(store);
  bindSpeech(store);
}
