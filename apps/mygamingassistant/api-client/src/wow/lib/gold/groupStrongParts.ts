import type { FarmPart } from "../../types/gold/farmPart";
import type { FarmPartGroup } from "../../types/gold/farmPartGroup";

/** Cuts a line's parts into runs of stressed and plain parts, in order, so a stressed run can be drawn as one piece. */
export function groupStrongParts(parts: readonly FarmPart[]): FarmPartGroup[] {
  const groups: FarmPartGroup[] = [];
  for (const part of parts) {
    const isStrong = part.kind !== "auction" && part.strong === true;
    const last = groups[groups.length - 1];
    if (last && last.isStrong === isStrong) last.parts.push(part);
    else groups.push({ isStrong, parts: [part] });
  }
  return groups;
}
