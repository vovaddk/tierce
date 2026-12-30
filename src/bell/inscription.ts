/** The words cast round the bell, drawn as a height map: white stands out, black is the wall. */
import { CanvasTexture, ClampToEdgeWrapping, RepeatWrapping } from 'three';
import { BAND } from './shape.ts';

const WIDTH = 4096;
/** Mean radius of the band, in lip diameters. */
const RADIUS = 0.286;
const HEIGHT = Math.round((WIDTH * (BAND.high - BAND.low)) / (2 * Math.PI * RADIUS));
const FONT = '"Mona Sans Variable", "Segoe UI", sans-serif';

export class Inscription {
  readonly texture: CanvasTexture;
  readonly #canvas = document.createElement('canvas');
  #text: string | undefined;

  constructor(anisotropy: number) {
    this.#canvas.width = WIDTH;
    this.#canvas.height = HEIGHT;
    this.texture = new CanvasTexture(this.#canvas);
    this.texture.wrapS = RepeatWrapping;
    this.texture.wrapT = ClampToEdgeWrapping;
    // The middle of the words faces the visitor.
    this.texture.offset.x = 0.5;
    this.texture.anisotropy = anisotropy;
  }

  /** The next write draws again, for when the typeface has arrived. */
  forget(): void {
    this.#text = undefined;
  }

  write(text: string): void {
    if (text === this.#text) return;
    this.#text = text;
    const pen = this.#canvas.getContext('2d');
    if (!pen) return;
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, WIDTH, HEIGHT);
    pen.fillStyle = pen.strokeStyle = pen.shadowColor = '#fff';
    pen.shadowBlur = 5;
    pen.textAlign = 'center';
    pen.textBaseline = 'alphabetic';
    if ('letterSpacing' in pen) pen.letterSpacing = '9px';

    let size = HEIGHT * 0.64;
    const measure = (): number => {
      pen.font = `800 ${size}px ${FONT}`;
      return text ? pen.measureText(text).width : 0;
    };
    const ornament = HEIGHT;
    // Twice round at least, so that some words are always in view.
    const limit = WIDTH / 2 - ornament * 1.3;
    const width = measure();
    if (width > limit) size *= limit / width;
    const copies = text ? Math.max(2, Math.floor(WIDTH / (measure() + ornament * 1.6))) : 12;
    const step = WIDTH / copies;
    for (let i = -1; i <= copies; i++) {
      const x = WIDTH / 2 + i * step;
      if (text) pen.fillText(text, x, HEIGHT / 2 + size * 0.36);
      this.#ornament(pen, x + step / 2);
    }
    this.texture.needsUpdate = true;
  }

  #ornament(pen: CanvasRenderingContext2D, x: number): void {
    const y = HEIGHT / 2;
    pen.lineWidth = HEIGHT * 0.055;
    for (const r of [0.31, 0.19]) {
      pen.beginPath();
      pen.arc(x, y, HEIGHT * r, 0, Math.PI * 2);
      pen.stroke();
    }
    pen.beginPath();
    pen.arc(x, y, HEIGHT * 0.08, 0, Math.PI * 2);
    pen.fill();
  }
}
