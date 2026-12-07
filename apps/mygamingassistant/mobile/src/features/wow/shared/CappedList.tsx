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
  /** The button's words when "Show all 12" needs the noun ("Show all 12 bundles"). */
  showAllLabel?: string;
}

/** A long list shows its first names, and the rest on "Show all N", which says so aloud. Used wherever a page lists names or rows that can run to hundreds. */
export default function CappedList<Item>({ items, noun, keyOf, renderItem, preview = CAPPED_LIST_PREVIEW, showAllLabel }: CappedListProps<Item>) {
  const [isAll, setIsAll] = useState(false);
  useAnnouncement(isAll ? CAPPED_LIST_MESSAGES.showingAll(formatWhole(items.length), noun) : undefined, "polite");
  const shown = isAll ? items : items.slice(0, preview);
  return (
    <>
      {shown.map((item) => (
        <View key={keyOf(item)}>{renderItem(item)}</View>
      ))}
      {shown.length < items.length ? (
        <LoadingButton onPress={() => setIsAll(true)} variant="secondary">
          {showAllLabel ?? CAPPED_LIST_MESSAGES.showAll(formatWhole(items.length))}
        </LoadingButton>
      ) : null}
    </>
  );
}
