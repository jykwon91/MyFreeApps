/** A pattern matching a field label that begins with `text`, which may hold characters RegExp reads as syntax: "Rate (cents/kWh)". */
export function labelStartingWith(text: string): RegExp {
  return new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}`);
}
