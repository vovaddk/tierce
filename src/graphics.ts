/** What this machine can draw with. Asked once, because every question opens a context. */
export type Graphics = 'none' | 'processor' | 'card';

function opens(options?: WebGLContextAttributes): boolean {
  const context = document.createElement('canvas').getContext('webgl2', options);
  context?.getExtension('WEBGL_lose_context')?.loseContext();
  return context !== null;
}

/**
 * Without a graphics card most browsers offer no WebGL at all. Some imitate it on the processor,
 * as the browser of the tests does. The queue of that imitation fills with the lines faster than
 * it empties, and the first call of the 3D bell then waits for all of it: 53 seconds, measured in
 * Chromium with SwiftShader. So the page draws the lines another way there.
 */
export const graphics: Graphics = opens({ failIfMajorPerformanceCaveat: true })
  ? 'card'
  : opens()
    ? 'processor'
    : 'none';
