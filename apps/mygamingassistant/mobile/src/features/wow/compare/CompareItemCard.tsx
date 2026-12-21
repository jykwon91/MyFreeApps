import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { INPUT_MODE, type InputMode } from "@mygamingassistant/api-client/wow/data/itemInputModes";
import type { ClientItemsState } from "@mygamingassistant/api-client/wow/hooks/useClientItems";
import { useItemSearch } from "@mygamingassistant/api-client/wow/hooks/useItemSearch";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { resetToGameFiles } from "@mygamingassistant/api-client/wow/lib/itemNumbers";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { fromClientData, fromParsedText } from "@mygamingassistant/api-client/wow/lib/toCompareItem";
import type { ParsedTooltip } from "@mygamingassistant/api-client/wow/parsing/parseTooltipText";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import type { CompareItem } from "@mygamingassistant/api-client/wow/types/compareItem";
import type { CompareSettings } from "@mygamingassistant/api-client/wow/types/compareSettings";
import { FormField, MIN_TOUCH_TARGET, useAnnouncement, useTheme } from "@platform/mobile";
import X from "lucide-react-native/icons/x";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { COMPARE_ICON_SIZE, COMPARE_MESSAGES, COMPARE_REMOVE_GLYPH_SIZE, COMPARE_TEST_IDS } from "../../../constants/wowCompare";
import GameIcon from "../shared/GameIcon";
import CompareDetails from "./CompareDetails";
import CompareInput from "./CompareInput";
import CompareItemSource from "./CompareItemSource";
import CompareNotices from "./CompareNotices";

interface CompareItemCardProps {
  item: CompareItem;
  position: number;
  canRemove: boolean;
  settings: CompareSettings;
  /** The earlier card holding the same game-file item, if any. */
  sameAsPosition: number | null;
  list: ClientItemsState;
  onChange: (item: CompareItem) => void;
  onRemove: (id: string) => void;
}

/** One item being compared: its name, where its numbers came from, a way to add it, and its numbers to fix. */
export default function CompareItemCard({ item, position, canRemove, settings, sameAsPosition, list, onChange, onRemove }: CompareItemCardProps) {
  const { colors, spacing, radius } = useTheme();
  const icons = useWowIconFile();
  const itemLabel = COMPARE_COPY.itemLabel(position);
  const ready = list.status === "ready" ? list.list : null;
  const picked = item.origin && ready ? (ready.byId.get(item.origin.itemId) ?? null) : null;
  // The search keeps its query and filters while the sheet is shut, so "Change item" comes back to them.
  const search = useItemSearch(ready, settings.classId, settings.bracket);
  const [mode, setMode] = useState<InputMode>(INPUT_MODE.SEARCH);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [announcement, setAnnouncement] = useState({ text: "", count: 0 });
  // The count makes the same words said again (pasting twice) heard again.
  useAnnouncement(announcement.text, "polite", { repeatKey: announcement.count });
  const announce = (text: string) => setAnnouncement((last) => ({ text, count: last.count + 1 }));

  function pick(record: ClientItem) {
    setIsSearchOpen(false);
    // Picking the same item again keeps whatever the player already changed.
    if (item.origin?.itemId === record.id || !ready) return;
    onChange(fromClientData(item.id, record, ready.clientBuild));
    announce(COMPARE_COPY.selected(record.name));
  }

  function enterByHand() {
    const query = search.query.trim();
    if (query && item.origin === null) onChange({ ...item, name: query });
    setIsDetailsOpen(true);
  }

  function readText(parsed: ParsedTooltip) {
    const next = fromParsedText(item.id, { ...parsed, name: parsed.name || item.name });
    onChange(next);
    // Nothing read leaves the numbers to type, so they are open for it.
    if (Object.keys(next.stats).length === 0) setIsDetailsOpen(true);
    announce(COMPARE_MESSAGES.readNotice(itemLabel));
  }

  return (
    <View
      style={{ gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={COMPARE_TEST_IDS.card}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.sm }}>
        {item.origin ? <GameIcon icon={icons.status === "ready" ? itemIcon(item.origin.itemId, icons.data) : null} kind="item" size={COMPARE_ICON_SIZE} /> : null}
        <View style={{ flex: 1 }}>
          <FormField label={COMPARE_COPY.itemNameLabel(itemLabel)} onChangeText={(name) => onChange({ ...item, name })} testID={COMPARE_TEST_IDS.name} value={item.name} />
        </View>
        {canRemove ? (
          <Pressable
            accessibilityLabel={COMPARE_COPY.removeItem(itemLabel)}
            accessibilityRole="button"
            onPress={() => onRemove(item.id)}
            style={{ minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" }}
          >
            <X color={colors.mutedForeground} size={COMPARE_REMOVE_GLYPH_SIZE} />
          </Pressable>
        ) : null}
      </View>
      <CompareItemSource item={item} onReset={() => onChange(resetToGameFiles(item))} sameAsPosition={sameAsPosition} />
      <CompareInput
        classId={settings.classId}
        isSearchOpen={isSearchOpen}
        itemLabel={itemLabel}
        list={list}
        mode={mode}
        onEnterByHand={enterByHand}
        onMode={setMode}
        onPick={pick}
        onRead={readText}
        onSearchOpen={setIsSearchOpen}
        picked={picked}
        search={search}
      />
      <CompareDetails isOpen={isDetailsOpen} item={item} itemLabel={itemLabel} onChange={onChange} onToggle={() => setIsDetailsOpen((open) => !open)} />
      <CompareNotices unparsedEffects={item.unparsedEffects} warnings={item.warnings} />
    </View>
  );
}
