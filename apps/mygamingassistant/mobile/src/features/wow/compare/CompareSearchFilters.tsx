import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { ITEM_SEARCH_FILTER_SLOTS } from "@mygamingassistant/api-client/wow/data/compare/compareConfig";
import { isItemSlot, SLOT_LABELS, type ItemSlot } from "@mygamingassistant/api-client/wow/data/itemSlots";
import { CollapsibleHeader, SwitchRow, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState } from "react";
import { Keyboard, View } from "react-native";
import { COMPARE_CHEVRON_SIZE } from "../../../constants/wowCompare";
import OptionPickerField from "../shared/OptionPickerField";

interface CompareSearchFiltersProps {
  slot: ItemSlot | null;
  onSlotChange: (slot: ItemSlot | null) => void;
  className: string;
  classOnly: boolean;
  onClassOnlyChange: (on: boolean) => void;
}

const ANY_SLOT = "";
const SLOT_OPTIONS = [{ value: ANY_SLOT, label: COMPARE_COPY.anySlot }, ...ITEM_SEARCH_FILTER_SLOTS.map((slot) => ({ value: slot as string, label: SLOT_LABELS[slot] }))];

/** Slot and class filters, folded behind "Filters (n)" so the matches have the room above a keyboard. */
export default function CompareSearchFilters({ slot, onSlotChange, className, classOnly, onClassOnlyChange }: CompareSearchFiltersProps) {
  const { colors, spacing } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const active = (slot !== null ? 1 : 0) + (classOnly ? 1 : 0);
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  return (
    <View style={{ gap: spacing.md }}>
      <CollapsibleHeader
        action={<Chevron color={colors.foreground} size={COMPARE_CHEVRON_SIZE} />}
        isOpen={isOpen}
        onToggle={() => {
          // A field folding away takes its keyboard with it.
          Keyboard.dismiss();
          setIsOpen((open) => !open);
        }}
        title={COMPARE_COPY.filtersButton(active)}
      />
      {isOpen ? (
        <>
          <OptionPickerField label={COMPARE_COPY.searchSlotLabel} onChange={(value) => onSlotChange(isItemSlot(value) ? value : null)} options={SLOT_OPTIONS} value={slot ?? ANY_SLOT} />
          <SwitchRow label={COMPARE_COPY.classOnlyLabel(className)} onValueChange={onClassOnlyChange} value={classOnly} />
        </>
      ) : null}
    </View>
  );
}
