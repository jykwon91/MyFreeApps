import type { ClientItem } from "../../types/clientItem";
import type { HandKind } from "../../types/guild/handKind";

/** The kind of hand item this is; any item that doesn't fill a hand slot is "not_a_hand_item". */
export function handKind(item: Pick<ClientItem, "slot" | "itemType">): HandKind {
  switch (item.slot) {
    case "two_hand":
      return "two_hand";
    case "held_in_off_hand":
      return "held_in_off_hand";
    case "main_hand":
    case "one_hand":
      return "one_hand";
    case "off_hand":
      return item.itemType === "Shield" ? "shield" : "one_hand";
    default:
      return "not_a_hand_item";
  }
}
