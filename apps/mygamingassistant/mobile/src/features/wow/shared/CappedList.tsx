import { formatWhole } from "@mygamingassistant/api-client/wow/lib/character/formatWhole";
import { LoadingButton, useAnnouncement } from "@platform/mobile";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { CHARACTER_LIST_PREVIEW, CHARACTER_MESSAGES } from "../../../constants/wowCharacter";

interface CappedListProps<Item> {
  items: readonly Item[];
  /** What the list is of, for what is said when it grows ("mounts"). */
  noun: string;
  keyOf: (item: Item) => string | number;
  renderItem: (item: Item) => ReactNode;
  /** How many show before "Show all". */
  preview?: number;
}

/** A long list shows its first names, and the rest on "Show all N", which says so aloud. Used wherever a page lists names or rows that can run to hundreds. */
export default function CappedList<Item>({ items, noun, keyOf, renderItem, preview = CHARACTER_LIST_PREVIEW }: CappedListProps<Item>) {
  const [isAll, setIsAll] = useState(false);
  useAnnouncement(isAll ? CHARACTER_MESSAGES.showingAll(formatWhole(items.length), noun) : undefined, "polite");
  const shown = isAll ? items : items.slice(0, preview);
  return (
    <>
      {shown.map((item) => (
        <View key={keyOf(item)}>{renderItem(item)}</View>
      ))}
      {shown.length < items.length ? (
        <LoadingButton onPress={() => setIsAll(true)} variant="secondary">
          {CHARACTER_MESSAGES.showAll(formatWhole(items.length))}
        </LoadingButton>
      ) : null}
    </>
  );
}
