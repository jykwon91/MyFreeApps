/** The height of a line of text of `fontSize` at the system text scale: what a loading bar standing in for it must be, so the page doesn't jump when the text arrives. */
export function scaledTextHeight(fontSize: number, fontScale: number): number {
  return Math.ceil(fontSize * fontScale);
}
