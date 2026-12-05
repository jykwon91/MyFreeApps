import type { WholeNumberDraft } from "../types/WholeNumberDraft";

export function parseWholeNumberDraft(text: string, min: number, max: number): WholeNumberDraft {
  const trimmed = text.trim();
  if (trimmed === "") return { kind: "empty" };
  const value = /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
  return value >= min && value <= max ? { kind: "valid", value } : { kind: "invalid" };
}
