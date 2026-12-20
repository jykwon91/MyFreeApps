import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { itemQuality } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { QUALITY_LABELS } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Keyboard, Pressable, Text } from "react-native";
import { ITEM_MESSAGES, ITEM_SHEET_TEST_IDS } from "../../../constants/wowItems";
import { useWowQualityColors } from "../../../hooks/useWowQualityColors";
import type { ItemNameWeight } from "../../../types/ItemNameWeight";
import ItemSheet from "./ItemSheet";

interface ItemNameLinkProps {
  itemId: number;
  name: string;
  /** What a screen reader and the details sheet call the item when `name` is shortened for the eye ("Waylaid Crate: Apprentice Herbs" for "Apprentice Herbs"). */
  fullName?: string;
  /** Said after the name and quality, when something beside the link belongs to it ("× 200" for a stack of rewards). */
  detail?: string;
  weight?: ItemNameWeight;
}

/** An item's name that opens its details sheet. It takes its quality colour once the icon map has loaded. */
export default function ItemNameLink({ itemId, name, fullName = name, detail = "", weight = "600" }: ItemNameLinkProps) {
  const { colors, fontSize } = useTheme();
  const qualityColors = useWowQualityColors();
  const icons = useWowIconFile();
  const quality = icons.status === "ready" ? itemQuality(itemId, icons.data) : null;
  const [isOpen, setIsOpen] = useState(false);
  // A sheet, even closed, listens to the phone, and a list may carry hundreds of names: it's made on the first tap, then kept so that it can slide away.
  const [wasOpened, setWasOpened] = useState(false);
  return (
    <>
      <Pressable
        accessibilityHint={ITEM_MESSAGES.nameHint}
        accessibilityLabel={[fullName, quality ? QUALITY_LABELS[quality] : "", detail].filter(Boolean).join(", ")}
        accessibilityRole="button"
        onPress={() => {
          // Left up, a field's keyboard comes back over the screen when the sheet closes (Android).
          Keyboard.dismiss();
          setWasOpened(true);
          setIsOpen(true);
        }}
        style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
        testID={ITEM_SHEET_TEST_IDS.link}
      >
        <Text style={{ fontSize: fontSize.md, fontWeight: weight, color: quality ? qualityColors[quality] : colors.foreground }}>{name}</Text>
      </Pressable>
      {wasOpened ? <ItemSheet isOpen={isOpen} itemId={itemId} name={fullName} onRequestClose={() => setIsOpen(false)} /> : null}
    </>
  );
}
