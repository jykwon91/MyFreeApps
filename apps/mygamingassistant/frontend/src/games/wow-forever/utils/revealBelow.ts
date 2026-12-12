/** How far down the screen something can start before it counts as out of sight. */
const OUT_OF_SIGHT_BELOW = 0.6;

/** Scrolls up to an answer that would otherwise appear off screen under the control just tapped. */
export function revealBelow(element: HTMLElement | null): void {
  if (!element || element.getBoundingClientRect().top <= window.innerHeight * OUT_OF_SIGHT_BELOW) return;
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  element.scrollIntoView?.({ behavior: still ? "auto" : "smooth", block: "start" });
}
