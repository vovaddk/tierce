/** One animation loop for the page. It runs only while something visible still has to move. */

/** Return true to be called again on the next frame. */
export type Task = (seconds: number, now: number) => boolean;

interface Entry {
  task: Task;
  awake: boolean;
  visible: boolean;
}

const entries = new Set<Entry>();
let request = 0;
let last = 0;

function tick(now: number): void {
  request = 0;
  const seconds = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
  last = now;
  for (const entry of entries) {
    if (entry.awake && entry.visible) entry.awake = entry.task(seconds, now);
  }
  schedule();
}

function schedule(): void {
  const busy = !document.hidden && [...entries].some((entry) => entry.awake && entry.visible);
  if (busy && !request) request = requestAnimationFrame(tick);
  if (!busy) {
    cancelAnimationFrame(request);
    request = 0;
    last = 0;
  }
}

document.addEventListener('visibilitychange', schedule);

/** Registers a task that sleeps while `element` is off screen. Returns a function that wakes it. */
export function animate(element: Element, task: Task): () => void {
  const entry: Entry = { task, awake: true, visible: false };
  entries.add(entry);
  new IntersectionObserver(
    (changes) => {
      entry.visible = changes.at(-1)?.isIntersecting ?? false;
      schedule();
    },
    { rootMargin: '80px' },
  ).observe(element);
  return () => {
    entry.awake = true;
    schedule();
  };
}

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
