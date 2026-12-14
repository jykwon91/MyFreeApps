import type { ClientItem } from "../../types/clientItem";
import { handKind } from "./handKind";

/**
 * Whether `proposed` replaces `worn` like with like. A shield, a held-in-off-hand item, a one-hand weapon
 * and a two-hander are different loadouts, so a weapon's damage never "upgrades" a tank's shield, and a
 * two-hander never replaces a one-hander (which would drop the off hand).
 */
export function isLikeForLike(
  worn: Pick<ClientItem, "slot" | "itemType">,
  proposed: Pick<ClientItem, "slot" | "itemType">,
): boolean {
  return handKind(worn) === handKind(proposed);
}
