/**
 * Size and weight of a bell from its note.
 *
 * Bells of one shape scale: frequency goes with 1 / diameter and mass with diameter cubed. Both
 * constants were fitted to every bronze bell of standard shape and over 20 kg in Dove's Guide for
 * Church Bell Ringers that has a measured weight, nominal and diameter: 38,034 bells in the
 * download of 29 December 2026, https://dove.cccbr.org.uk/downloads (CC BY-SA 4.0).
 *
 * nominal x diameter: 10th percentile 770, median 829, 90th percentile 956 (Hz m).
 * mass / (nominal x diameter^4): median 0.716 (kg / Hz m^4).
 * The second form is Ben Kipling's; Hibbert's own regression over 7,165 bells gives 0.715:
 * https://www.hibberts.co.uk/bell-weights-diameters-and-frequencies/
 */

export const WALLS = ['light', 'medium', 'heavy'] as const;
export type Wall = (typeof WALLS)[number];

const NOMINAL_TIMES_DIAMETER: Readonly<Record<Wall, number>> = { light: 770, medium: 829, heavy: 956 };
const MASS_CONSTANT = 0.716;

/**
 * Sound bow thickness as a fraction of the lip diameter. A thicker wall of the same shape sounds
 * higher in proportion, so the ratio follows the constant above. The anchor is 1 : 13.4 for a
 * medium wall. Real bells in the Glockenbuch Bonn and Waldbröl run from 1 : 11.5 to 1 : 14.7.
 */
const MEDIUM_SOUND_BOW = 1 / 13.4;

export interface BellSize {
  /** Lip diameter in metres. */
  diameter: number;
  /** Kilograms. */
  mass: number;
  /** Thickness of the sound bow in metres. */
  soundBow: number;
}

export function soundBowRatio(wall: Wall): number {
  return (MEDIUM_SOUND_BOW * NOMINAL_TIMES_DIAMETER[wall]) / NOMINAL_TIMES_DIAMETER.medium;
}

export function massFrom(nominalHz: number, diameter: number): number {
  return MASS_CONSTANT * nominalHz * diameter ** 4;
}

export function sizeOf(strikeHz: number, wall: Wall): BellSize {
  const nominal = 2 * strikeHz;
  const diameter = NOMINAL_TIMES_DIAMETER[wall] / nominal;
  return { diameter, mass: massFrom(nominal, diameter), soundBow: soundBowRatio(wall) * diameter };
}
