import type { RestoreOption } from "../types/restoreOption";

/** A list key for a restore option: an item can be both bought and cooked, so its id alone appears twice. */
export function restoreOptionKey(option: RestoreOption): string {
  return `${option.id}-${option.way}`;
}
