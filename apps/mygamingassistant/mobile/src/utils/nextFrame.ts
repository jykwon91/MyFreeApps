/** Resolves after the next frame, so what was just set on screen (a "Reading…") is drawn before blocking work starts. */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}
