/** Markup filled in while building, so that the page is complete before, and without, any script. */
import { bellDrawing, innerWalls, LABEL, wholeSectionPath } from './drawing.ts';
import { facts } from './facts.ts';
import { HIGHEST_FIRST, METAL } from './lines/formations.ts';
import { TUNED_RATIO, type TunedPartial } from './maths/partials.ts';
import { bellSection } from './maths/profile.ts';
import { soundBowRatio, WALLS } from './maths/size.ts';
import { DEFAULTS } from './state.ts';

const values = facts(DEFAULTS);
const out = (key: string, tag = 'span'): string => `<${tag} data-out="${key}">${values[key] ?? ''}</${tag}>`;
const line = (partial: TunedPartial, style = ''): string =>
  `<i class="line" data-line="${partial}"${style && ` style="${style}"`}></i>`;

const HEARD: Readonly<Record<TunedPartial, string>> = {
  nominal: 'is loudest at the stroke, and the ear follows it.',
  quint: 'is faint. The clapper strikes near a place where it stands still.',
  tierce: 'gives a bell its grave colour, and this foundry its name.',
  prime: 'should be the note itself. A bell from the mould is not there yet.',
  hum: 'is the last to fade. A real one hums on after this page stops.',
};

/** Words that sit in a line of the first screen. */
const SAID: Partial<Record<TunedPartial, string>> = {
  nominal: '<p class="said" data-gap>Touch a line to hear it.</p>',
  tierce: '<h1 class="said" data-gap>Tierce is a bell foundry. Hear your bell before it is cast.</h1>',
  hum: '<button class="do all-five needs-js" type="button" data-strike>Strike all five</button>',
};

function rows(): string {
  return HIGHEST_FIRST.map(
    (partial) => `
      <div class="row row-${partial}">
        ${line(partial)}
        <button type="button" data-only="${partial}" data-touch>
          <span class="hz" data-gap>${out(`hz-${partial}`)}</span>
          <span class="huge" data-gap>${LABEL[partial]}</span>
        </button>
        ${SAID[partial] ?? ''}
      </div>`,
  ).join('');
}

/** Five lines at their pitch: an octave is as high here as an octave there. */
function ladder(): string {
  return HIGHEST_FIRST.map((partial) => {
    const height = (Math.log2(TUNED_RATIO[partial]) + 1) / 2;
    return `<li style="--at:${((1 - height) * 100).toFixed(2)}%">${line(partial)}<p data-gap><b>${LABEL[partial]}</b> ${HEARD[partial]}</p></li>`;
  }).join('');
}

const LIES: Readonly<Record<TunedPartial, string>> = {
  nominal: 'nominal<span>, at the lip</span>',
  tierce: 'tierce',
  prime: 'prime',
  hum: 'hum',
  quint: 'quint<span>, at the shoulder</span>',
};

const medium = bellSection(soundBowRatio('medium'));

export const BUILT: Readonly<Record<string, string>> = {
  rows: rows(),
  ladder: ladder(),
  metal: HIGHEST_FIRST.map(
    (partial) => `<li data-gap style="--z:${METAL[partial][0]}">${LIES[partial]}</li>`,
  ).join(''),
  labels: HIGHEST_FIRST.map(
    (partial) =>
      `<li data-label="${partial}"><button type="button" data-only="${partial}" aria-label="Play the ${partial} alone">${LABEL[partial]} ${out(`label-${partial}`)}</button></li>`,
  ).join(''),
  lathe: `<svg viewBox="-520 -780 1040 800" aria-hidden="true"><path class="l-bell" data-lathe-bell d="${wholeSectionPath(medium)}"/><path class="l-old" data-lathe-old d="${innerWalls(medium)}"/><path class="l-post" d="M0 20V-690"/><g data-lathe-tool><path class="l-arm" data-lathe-arm d="M0 0H200"/><path class="l-tip" data-lathe-tip d="M0 -20L40 0L0 20Z"/></g></svg>`,
  walls: WALLS.map(
    (wall) =>
      `<label><input type="radio" name="wall" value="${wall}"${wall === DEFAULTS.wall ? ' checked' : ''} /><span><b>${wall}</b> ${out(`wall-${wall}`)}</span></label>`,
  ).join(''),
  bell: bellDrawing(values.words ?? ''),
  ...Object.fromEntries(HIGHEST_FIRST.map((partial) => [`line_${partial}`, line(partial)])),
  ...Object.fromEntries(
    ['ear', 'proof', 'note', 'mass', 'diameter', 'height', 'verdict', 'price'].map((key) => [
      key,
      values[key] ?? '',
    ]),
  ),
  noteHz: values['note-hz'] ?? '',
  courseNote: values['course-note'] ?? '',
};
