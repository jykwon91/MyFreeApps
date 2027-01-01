/** A pattern matching any text that holds `text`, which may hold characters RegExp reads as syntax: "$100.00 (20.0%)". */
export function textContaining(text: string): RegExp {
  return new RegExp(text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"));
}
