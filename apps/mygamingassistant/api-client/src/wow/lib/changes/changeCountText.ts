/** "1 change" / "1,234 changes", with " · showing N" when only the first `shown` are on screen. */
export function changeCountText(total: number, shown: number = total): string {
  const count = total === 1 ? "1 change" : `${total.toLocaleString()} changes`;
  return total > shown ? `${count} · showing ${shown.toLocaleString()}` : count;
}
