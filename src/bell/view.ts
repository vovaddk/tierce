/** The bell in 3D: the one picture of the page. */
import {
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  TorusGeometry,
  WebGLRenderer,
} from 'three';
import { animate, reducedMotion } from '../frame.ts';
import { graphics } from '../graphics.ts';
import { midiToHz } from '../maths/notes.ts';
import { advance, atRest, type Pendulum, type Swing } from '../maths/pendulum.ts';
import { insideAt } from '../maths/profile.ts';
import { sizeOf, soundBowRatio, type Wall } from '../maths/size.ts';
import type { Store } from '../state.ts';
import { insideBronze, outsideBronze, roomLight } from './bronze.ts';
import { Inscription } from './inscription.ts';
import { bellShape } from './shape.ts';

/** Heights above the lip. */
const PIVOT = 0.885;
const CLAPPER_PIVOT = 0.66;
const BALL = { radius: 0.06, height: 0.055 };
/** Seconds from the press to the sound: long enough to see the clapper go, too short to feel late. */
const TRAVEL = 0.13;

/** What the square stage shows, in lip diameters, and where the eye is: a little below, in radians. */
const FRAMING = { centre: 0.415, height: 1.12, pitch: -0.12 };
/** Without a graphics card a frame takes far too long. Fewer pixels then bring the movement back. */
const SLOW = 0.055;
const COARSEST = 0.4;

const smallBell = sizeOf(midiToHz(84), 'light').diameter;
const largeBell = sizeOf(midiToHz(60), 'heavy').diameter;

/** The drawn size hints at the real one without leaving the disc. */
function drawnScale(diameter: number): number {
  return 0.8 + (0.24 * Math.log(diameter / smallBell)) / Math.log(largeBell / smallBell);
}

export class BellView {
  readonly #store: Store;
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #camera = new PerspectiveCamera(24, 1, 0.1, 20);
  readonly #hanging = new Group();
  readonly #turning = new Group();
  readonly #clapper = new Group();
  readonly #outside: Mesh;
  readonly #inside: Mesh;
  readonly #words: Inscription;
  readonly #stage: HTMLElement;
  #wake: () => void = () => undefined;
  readonly #segments: number;
  /** Share of the full number of pixels, and how many slow frames came in a row. */
  #detail = graphics === 'card' ? 1 : COARSEST;
  #slow = 0;
  #wall: Wall | undefined;
  #limit = 0.5;
  #bell: Swing = { angle: 0, velocity: 0 };
  #strike: Swing = { angle: 0, velocity: 0 };
  #side: 1 | -1 = 1;
  #turn = 0;
  #spin = 0;
  #size: number;
  #dirty = true;
  /** Told whenever the bell has been turned, in degrees from 0 to 360. */
  onTurn: (degrees: number) => void = () => undefined;

  constructor(store: Store, stage: HTMLElement) {
    this.#store = store;
    this.#stage = stage;
    this.#renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    // Asking for the log of every shader makes the page wait for the graphics card.
    this.#renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.#renderer.toneMapping = NeutralToneMapping;
    this.#renderer.toneMappingExposure = 1.05;
    this.#renderer.domElement.setAttribute('aria-hidden', 'true');
    this.#segments = matchMedia('(max-width: 60rem)').matches ? 96 : 160;
    this.#scene.environment = roomLight(this.#renderer);

    this.#words = new Inscription(Math.min(8, this.#renderer.capabilities.getMaxAnisotropy()));
    this.#outside = new Mesh(undefined, outsideBronze(this.#words.texture));
    this.#inside = new Mesh(undefined, insideBronze());
    this.#build();
    this.#size = this.#wantedSize();
    this.#shapeFor(store.state.wall);
    this.#words.write(store.state.inscription);
  }

  #build(): void {
    const iron = new MeshStandardMaterial({ color: 0x14191a, metalness: 0.55, roughness: 0.5 });
    const wood = new MeshStandardMaterial({ color: 0x0b1110, metalness: 0, roughness: 0.62 });

    const stock = new Mesh(new CapsuleGeometry(0.058, 0.54, 8, 24), wood);
    stock.rotation.z = Math.PI / 2;
    stock.scale.z = 1.1;
    this.#hanging.position.y = PIVOT;
    this.#hanging.add(stock, this.#turning);
    for (const x of [-0.075, 0.075]) {
      const strap = new Mesh(new TorusGeometry(0.066, 0.011, 10, 40), iron);
      strap.position.x = x;
      strap.rotation.y = Math.PI / 2;
      const loop = new Mesh(new TorusGeometry(0.034, 0.013, 10, 32), iron);
      loop.position.set(x, 0.775 - PIVOT, 0);
      loop.scale.y = 1.4;
      this.#hanging.add(strap, loop);
    }

    this.#turning.position.y = -PIVOT;
    this.#turning.add(this.#outside, this.#inside);

    const reach = CLAPPER_PIVOT - BALL.height;
    const rod = new Mesh(new CylinderGeometry(0.014, 0.02, reach, 16), iron);
    rod.position.y = -reach / 2;
    const ball = new Mesh(new SphereGeometry(BALL.radius, 32, 24), iron);
    ball.position.y = -reach;
    ball.scale.y = 1.15;
    const flight = new Mesh(new CylinderGeometry(0.024, 0.017, 0.1, 16), iron);
    flight.position.y = -reach - BALL.radius - 0.035;
    this.#clapper.position.y = CLAPPER_PIVOT - PIVOT;
    this.#clapper.add(rod, ball, flight);
    this.#hanging.add(this.#clapper);
    this.#scene.add(this.#hanging);
  }

  #shapeFor(wall: Wall): void {
    if (wall === this.#wall) return;
    this.#wall = wall;
    const { section, outside, inside } = bellShape(soundBowRatio(wall), this.#segments);
    this.#outside.geometry.dispose();
    this.#inside.geometry.dispose();
    this.#outside.geometry = outside;
    this.#inside.geometry = inside;
    const gap = insideAt(section, 0.06).r - BALL.radius;
    this.#limit = Math.asin(gap / (CLAPPER_PIVOT - BALL.height));
  }

  #wantedSize(): number {
    const { midi, wall } = this.#store.state;
    return drawnScale(sizeOf(midiToHz(midi), wall).diameter);
  }

  /** Compiles the shaders, then takes the place of the drawing. */
  async start(): Promise<void> {
    const canvas = this.#renderer.domElement;
    const { centre, height, pitch } = FRAMING;
    const distance = height / 2 / Math.tan((this.#camera.fov * Math.PI) / 360);
    this.#camera.position.set(0, centre + Math.sin(pitch) * distance, Math.cos(pitch) * distance);
    this.#camera.lookAt(0, centre, 0);
    await this.#renderer.compileAsync(this.#scene, this.#camera);
    canvas.addEventListener('webglcontextlost', () => delete this.#stage.dataset.live);
    canvas.addEventListener('webglcontextrestored', () => this.#changed());
    this.#stage.append(canvas);
    // The first picture is the slow one, so it is made while the stage is still off screen.
    this.#frame(0);
    this.#wake = animate(this.#stage, (seconds) => this.#frame(seconds));
    new ResizeObserver(() => this.#changed()).observe(this.#stage);
    this.#draggable(this.#stage);
    this.#store.watch((state, previous) => {
      if (state !== previous) this.#changed();
    });
    void document.fonts.load('800 40px "Mona Sans Variable"').then(() => {
      this.#words.forget();
      this.#changed();
    });
  }

  #changed(): void {
    this.#dirty = true;
    this.#wake();
  }

  /** Sends the clapper off. Returns the seconds until it touches the bell. */
  swing(force: number): number {
    if (reducedMotion.matches || !this.#seen()) return 0;
    this.#side = this.#side === 1 ? -1 : 1;
    const way = this.#side * this.#limit - this.#strike.angle;
    this.#strike.velocity = (way / TRAVEL) * 1.04;
    this.#bell.velocity += this.#side * 0.32 * force;
    this.#changed();
    return TRAVEL;
  }

  /** The clapper sets off first only where it can be seen to. */
  #seen(): boolean {
    const box = this.#stage.getBoundingClientRect();
    return this.#stage.dataset.live !== undefined && box.bottom > 0 && box.top < innerHeight;
  }

  /** Turns the bell about its axis to an angle in degrees. */
  turnTo(degrees: number): void {
    this.#spin = 0;
    this.#turn = (degrees * Math.PI) / 180;
    this.#changed();
  }

  #draggable(stage: HTMLElement): void {
    let from: { x: number; time: number } | undefined;
    stage.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      from = { x: event.clientX, time: event.timeStamp };
      this.#spin = 0;
      stage.setPointerCapture(event.pointerId);
    });
    stage.addEventListener('pointermove', (event) => {
      if (!from) return;
      const way = ((event.clientX - from.x) / stage.clientWidth) * Math.PI;
      const time = Math.max(1, event.timeStamp - from.time) / 1000;
      this.#turn += way;
      this.#spin = Math.max(-6, Math.min(6, way / time));
      from = { x: event.clientX, time: event.timeStamp };
      this.#changed();
    });
    const drop = (event: PointerEvent): void => {
      if (from && event.timeStamp - from.time > 80) this.#spin = 0;
      from = undefined;
      this.#changed();
    };
    stage.addEventListener('pointerup', drop);
    stage.addEventListener('pointercancel', drop);
  }

  #frame(seconds: number): boolean {
    const { state } = this.#store;
    this.#shapeFor(state.wall);
    this.#words.write(state.inscription);

    const moving = this.#move(seconds);
    if (!moving && !this.#dirty) return false;
    this.#dirty = false;

    this.#slow = seconds > SLOW ? this.#slow + 1 : 0;
    if (this.#slow > 3) {
      this.#detail = Math.max(COARSEST, this.#detail * 0.7);
      this.#slow = 0;
    }
    const ratio = Math.min(2, devicePixelRatio) * this.#detail;
    const side = this.#stage.clientWidth;
    const canvas = this.#renderer.domElement;
    if (canvas.width !== Math.floor(side * ratio) || this.#renderer.getPixelRatio() !== ratio) {
      this.#renderer.setPixelRatio(ratio);
      this.#renderer.setSize(side, side, false);
    }
    this.#hanging.rotation.z = this.#bell.angle;
    this.#hanging.scale.setScalar(this.#size);
    this.#hanging.position.y = 0.4 + (PIVOT - 0.4) * this.#size;
    this.#turning.rotation.y = this.#turn;
    this.#clapper.rotation.z = this.#strike.angle;
    this.#renderer.render(this.#scene, this.#camera);
    this.#stage.dataset.live = '';
    return moving;
  }

  #move(seconds: number): boolean {
    const { midi, wall } = this.#store.state;
    const { diameter } = sizeOf(midiToHz(midi), wall);
    const hung: Pendulum = { length: 0.62 * diameter, damping: 0.9 };
    const clapper: Pendulum = { length: 0.6 * diameter, damping: 1.6 };

    this.#bell = atRest(this.#bell) ? { angle: 0, velocity: 0 } : advance(this.#bell, hung, seconds);
    this.#strike = atRest(this.#strike) ? { angle: 0, velocity: 0 } : advance(this.#strike, clapper, seconds);
    if (Math.abs(this.#strike.angle) > this.#limit) {
      const side = Math.sign(this.#strike.angle);
      this.#strike.angle = side * this.#limit;
      if (this.#strike.velocity * side > 0) this.#strike.velocity *= -0.28;
    }

    const size = this.#wantedSize();
    this.#size = reducedMotion.matches
      ? size
      : this.#size + (size - this.#size) * (1 - Math.exp(-seconds * 9));
    if (Math.abs(size - this.#size) < 5e-4) this.#size = size;

    if (this.#spin !== 0 && !reducedMotion.matches) {
      this.#spin *= Math.exp(-seconds * 2.4);
      if (Math.abs(this.#spin) < 0.02) this.#spin = 0;
      this.#turn += this.#spin * seconds;
    }
    this.onTurn(((((this.#turn * 180) / Math.PI) % 360) + 360) % 360);
    return (
      this.#size !== size || this.#spin !== 0 || this.#bell.velocity !== 0 || this.#strike.velocity !== 0
    );
  }
}
