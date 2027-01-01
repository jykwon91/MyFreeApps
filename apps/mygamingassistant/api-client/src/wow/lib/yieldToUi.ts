/** Lets the screen draw and handle a touch before the next piece of work: a whole task of searching runs a piece at a time. */
export function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(() => resolve(), 0));
}
