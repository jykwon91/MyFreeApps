export function dependentsLabel(count: number): string {
  if (count === 0) return "No dependents";
  if (count === 1) return "1 dependent";
  return `${count} dependents`;
}
