/** A generator's field name as words: "itemLevel" → "item level". */
export function verifiedFieldLabel(field: string): string {
  return field.replace(/([A-Z])/g, " $1").toLowerCase();
}
