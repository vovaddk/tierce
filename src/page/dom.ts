/* The caller names the kind of element, as with querySelector itself. */
/* eslint-disable @typescript-eslint/no-unnecessary-type-parameters */
export function find<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`The page has no ${selector}`);
  return element;
}

export function all<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T[] {
  return [...root.querySelectorAll<T>(selector)];
}

/** Calls back once things have been quiet for a while. */
export function settled(wait: number, action: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(action, wait);
  };
}

/** The radio buttons of one switch: reads and sets the chosen value. */
export function radios(name: string, chosen: (value: string) => void): (value: string | undefined) => void {
  const inputs = all<HTMLInputElement>(`[data-switch="${name}"] input`);
  for (const input of inputs) input.addEventListener('change', () => chosen(input.value));
  return (value) => {
    for (const input of inputs) input.checked = input.value === value;
  };
}
