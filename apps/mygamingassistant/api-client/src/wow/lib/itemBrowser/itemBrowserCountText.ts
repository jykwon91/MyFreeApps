/** "1 item" / "1,234 items". */
export function itemBrowserCountText(total: number): string {
  return total === 1 ? "1 item" : `${total.toLocaleString()} items`;
}
