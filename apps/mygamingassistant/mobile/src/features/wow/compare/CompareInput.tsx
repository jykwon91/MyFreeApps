import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { INPUT_MODE, type InputMode } from "@mygamingassistant/api-client/wow/data/itemInputModes";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import type { ClientItemsState } from "@mygamingassistant/api-client/wow/hooks/useClientItems";
import type { ItemSearchState } from "@mygamingassistant/api-client/wow/types/itemSearchState";
import type { ParsedTooltip } from "@mygamingassistant/api-client/wow/parsing/parseTooltipText";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import { LoadingButton, SegmentedControl, SEGMENT_ROLE, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Keyboard, View } from "react-native";
import { COMPARE_INPUT_MODES, COMPARE_TEST_IDS } from "../../../constants/wowCompare";
import CompareSearchSheet from "./CompareSearchSheet";
import CompareTextReader from "./CompareTextReader";
import ComparePickedItem from "./ComparePickedItem";

interface CompareInputProps {
  itemLabel: string;
  classId: WowClassId;
  mode: InputMode;
  onMode: (mode: InputMode) => void;
  list: ClientItemsState;
  search: ItemSearchState;
  /** The game-file item this card holds, once the list has loaded. */
  picked: ClientItem | null;
  isSearchOpen: boolean;
  onSearchOpen: (isOpen: boolean) => void;
  onPick: (item: ClientItem) => void;
  onEnterByHand: () => void;
  onRead: (parsed: ParsedTooltip) => void;
}

const MODE_SEGMENTS = COMPARE_INPUT_MODES.map((mode) => ({ value: mode.id, label: mode.label }));

/** How an item gets into its card: searched for by name in a sheet, or read from pasted tooltip text. */
export default function CompareInput({ itemLabel, classId, mode, onMode, list, search, picked, isSearchOpen, onSearchOpen, onPick, onEnterByHand, onRead }: CompareInputProps) {
  const { spacing } = useTheme();
  // A sheet, even closed, listens to the phone, and six cards may carry one each: it's made on the first search, then kept so that it can slide away.
  const [wasSearchOpened, setWasSearchOpened] = useState(false);

  function openSearch() {
    setWasSearchOpened(true);
    // Left up, a field's keyboard comes back over the screen when the sheet closes (Android).
    Keyboard.dismiss();
    onSearchOpen(true);
  }

  return (
    <View style={{ gap: spacing.md }}>
      <SegmentedControl accessibilityLabel={COMPARE_COPY.howToAdd(itemLabel)} onChange={onMode} role={SEGMENT_ROLE.radio} segments={MODE_SEGMENTS} value={mode} />
      {mode === INPUT_MODE.SEARCH ? (
        <View style={{ gap: spacing.sm }}>
          {picked ? <ComparePickedItem onChange={openSearch} record={picked} /> : null}
          {picked ? null : (
            <LoadingButton onPress={openSearch} testID={COMPARE_TEST_IDS.searchButton} variant="secondary">
              {COMPARE_COPY.searchPlaceholder(itemLabel)}
            </LoadingButton>
          )}
          <LoadingButton onPress={onEnterByHand} variant="secondary">
            {COMPARE_COPY.enterByHand}
          </LoadingButton>
        </View>
      ) : (
        <CompareTextReader onRead={onRead} />
      )}
      {wasSearchOpened ? (
        <CompareSearchSheet
          classId={classId}
          isOpen={isSearchOpen}
          itemLabel={itemLabel}
          list={list}
          onClose={() => onSearchOpen(false)}
          onPasteText={() => {
            onSearchOpen(false);
            onMode(INPUT_MODE.TEXT);
          }}
          onPick={onPick}
          search={search}
        />
      ) : null}
    </View>
  );
}
