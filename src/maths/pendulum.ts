/** A swinging bell or clapper: a damped pendulum, stepped in small fixed steps. */
export interface Swing {
  /** Radians from rest. */
  angle: number;
  /** Radians per second. */
  velocity: number;
}

export interface Pendulum {
  /** Distance from the pivot to the centre of oscillation, in metres. */
  length: number;
  /** Fraction of velocity lost per second. */
  damping: number;
}

const GRAVITY = 9.81;
const STEP = 1 / 240;

/** Semi-implicit Euler: stable at this step, and it does not gain energy. */
export function advance(swing: Swing, pendulum: Pendulum, seconds: number): Swing {
  let { angle, velocity } = swing;
  let left = Math.min(seconds, 0.25);
  while (left > 1e-9) {
    const dt = Math.min(STEP, left);
    velocity += (-(GRAVITY / pendulum.length) * Math.sin(angle) - pendulum.damping * velocity) * dt;
    angle += velocity * dt;
    left -= dt;
  }
  return { angle, velocity };
}

export function energy(swing: Swing, pendulum: Pendulum): number {
  return 0.5 * swing.velocity ** 2 + (GRAVITY / pendulum.length) * (1 - Math.cos(swing.angle));
}

export function atRest(swing: Swing): boolean {
  return Math.abs(swing.angle) < 4e-4 && Math.abs(swing.velocity) < 2e-3;
}
