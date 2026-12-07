/** "Showing 12 of 150": how many of a profession page's rows pass its filters. */
export function professionCountText(shown: number, total: number): string {
  return `Showing ${shown} of ${total}`;
}
