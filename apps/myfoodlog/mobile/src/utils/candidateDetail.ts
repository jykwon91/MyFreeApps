/** The line under a place's name: its cuisine and address, whichever it has. */
export function candidateDetail(address: string | null, cuisine: string | null): string | null {
  const parts = [cuisine, address].filter((part): part is string => part !== null && part !== "");
  return parts.length === 0 ? null : parts.join(" · ");
}
