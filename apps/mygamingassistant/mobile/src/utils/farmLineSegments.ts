import type { FarmLine } from "@mygamingassistant/api-client/wow/types/gold/farmLine";
import type { FarmPart } from "@mygamingassistant/api-client/wow/types/gold/farmPart";
import type { FarmLineSegments } from "../types/FarmLineSegments";

/** A mark that joined the words to the item ("Thick Leather, another 1g an hour") has no item to join once the words go under it. */
const LEADING_JOINER = /^[,;:]\s*/;

/** Cuts a farm line at its item (a line has at most one). Words that open after the item lose the mark that tied them to it. */
export function farmLineSegments(line: FarmLine): FarmLineSegments {
  const at = line.parts.findIndex((part) => part.kind === "item");
  if (at < 0) return { before: line.parts, item: null, after: [] };
  const item = line.parts[at] as Extract<FarmPart, { kind: "item" }>;
  const after = line.parts.slice(at + 1);
  const [first, ...rest] = after;
  const opening: FarmPart[] = first?.kind === "text" ? [{ ...first, text: first.text.replace(LEADING_JOINER, "") }, ...rest] : after;
  return { before: line.parts.slice(0, at), item, after: opening };
}
