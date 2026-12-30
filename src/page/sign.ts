/** Small jitters of a thumb do not count as a change of direction. */
const STEP = 6;

/** The sign stands over the text, so it leaves on the way down and returns on the way up. */
export function sign(button: HTMLElement): void {
  let last = scrollY;
  addEventListener(
    'scroll',
    () => {
      const way = scrollY - last;
      if (Math.abs(way) < STEP) return;
      last = scrollY;
      button.classList.toggle('away', way > 0 && scrollY > button.offsetHeight);
    },
    { passive: true },
  );
}
