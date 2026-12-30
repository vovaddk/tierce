/** Equal temperament at A4 = 440 Hz. Notes are MIDI numbers: 60 is middle C (C4). */

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

/** The strike notes the foundry offers: C4 (about 1.6 m across) to C6 (about 0.4 m). */
export const LOWEST_NOTE = 60;
export const HIGHEST_NOTE = 84;

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function centsBetween(hz: number, reference: number): number {
  return 1200 * Math.log2(hz / reference);
}

export function shiftByCents(hz: number, cents: number): number {
  return hz * 2 ** (cents / 1200);
}

export function noteName(midi: number): string {
  return `${NAMES[((midi % 12) + 12) % 12] ?? 'C'}${octave(midi)}`;
}

/** "F sharp 5" reads properly in a screen reader; "F#5" often does not. */
export function noteNameSpoken(midi: number): string {
  return noteName(midi).replace(/^(.)(#?)(.*)$/, (_, letter: string, sharp: string, number: string) =>
    [letter, sharp && 'sharp', number].filter(Boolean).join(' '),
  );
}

function octave(midi: number): number {
  return Math.floor(midi / 12) - 1;
}
