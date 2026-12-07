import { formatWhole } from "@mygamingassistant/api-client/wow/lib/character/formatWhole";
import { LoadingButton, useAnnouncement } from "@platform/mobile";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { CAPPED_LIST_MESSAGES, CAPPED_LIST_PREVIEW } from "../../../constants/wowCappedList";

interface CappedListProps<Item> {
  items: readonly Item[];
  /** What the list is of, for what is said when it grows ("mounts"). */
  noun: string;
  keyOf: (item: Item) => string | number;
  renderItem: (item: Item) => ReactNode;
  /** How many show before "Show all". */
  preview?: number;
  /** Whether the button names what it shows ("Show all 12 bundles") rather than just the count ("Show all 12"). */
  isButtonNamed?: boolean;
}

/** A long list shows its first names, and the rest on "Show all N", which says so aloud. Used wherever a page lists names or rows that can run to hundreds. */
export default function CappedList<Item>({ items, noun, keyOf, renderItem, preview = CAPPED_LIST_PREVIEW, isButtonNamed = false }: CappedListProps<Item>) {
  const [isAll, setIsAll] = useState(false);
  const total = formatWhole(items.length);
  useAnnouncement(isAll ? CAPPED_LIST_MESSAGES.showingAll(total, noun) : undefined, "polite");
  const shown = isAll ? items : items.slice(0, preview);
  return (
    <>
      {shown.map((item) => (
        <View key={keyOf(item)}>{renderItem(item)}</View>
      ))}
      {shown.length < items.length ? (
        <LoadingButton onPress={() => setIsAll(true)} variant="secondary">
          {isButtonNamed ? CAPPED_LIST_MESSAGES.showAllNamed(total, noun) : CAPPED_LIST_MESSAGES.showAll(total)}
        </LoadingButton>
      ) : null}
    </>
  );
}
