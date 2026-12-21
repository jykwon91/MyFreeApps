import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { isItemSlot, isWeaponSlot, ITEM_SLOTS, SLOT_LABELS } from "@mygamingassistant/api-client/wow/data/itemSlots";
import { formatWeapon } from "@mygamingassistant/api-client/wow/lib/describeClientItem";
import { editedNumberCount } from "@mygamingassistant/api-client/wow/lib/compare/editedNumberCount";
import { sameWeapon } from "@mygamingassistant/api-client/wow/lib/itemNumbers";
import type { CompareItem } from "@mygamingassistant/api-client/wow/types/compareItem";
import { CollapsibleHeader, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { Keyboard, Text, View } from "react-native";
import NumberField from "../../../components/NumberField";
import { COMPARE_CHEVRON_SIZE, COMPARE_LIMITS, COMPARE_MESSAGES, COMPARE_TEST_IDS } from "../../../constants/wowCompare";
import OptionPickerField from "../shared/OptionPickerField";
import CompareEditedMark from "./CompareEditedMark";
import CompareStatEditor from "./CompareStatEditor";
import CompareWeaponFields from "./CompareWeaponFields";

interface CompareDetailsProps {
  item: CompareItem;
  itemLabel: string;
  isOpen: boolean;
  onToggle: () => void;
  onChange: (item: CompareItem) => void;
}

const UNKNOWN_SLOT = "";
const SLOT_OPTIONS = [{ value: UNKNOWN_SLOT, label: COMPARE_COPY.slotUnknown }, ...ITEM_SLOTS.map((slot) => ({ value: slot as string, label: SLOT_LABELS[slot] }))];

/** An item's slot, armor, weapon and stats, folded away until they're needed. Every number is editable. */
export default function CompareDetails({ item, itemLabel, isOpen, onToggle, onChange }: CompareDetailsProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const baseline = item.origin?.baseline ?? null;
  const armorEdited = baseline !== null && item.armor !== baseline.armor;
  const weaponEdited = baseline !== null && !sameWeapon(item.weapon, baseline.weapon);
  const statCount = Object.keys(item.stats).length;
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  const { armor } = COMPARE_LIMITS;
  return (
    <View style={{ borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={COMPARE_TEST_IDS.details}>
      <CollapsibleHeader
        action={<Chevron color={colors.mutedForeground} size={COMPARE_CHEVRON_SIZE} />}
        actionLabel={COMPARE_MESSAGES.detailsActionLabel(itemLabel)}
        below={
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={COMPARE_TEST_IDS.detailsSummary}>
            {COMPARE_MESSAGES.detailsSummary(item.slot ? SLOT_LABELS[item.slot] : COMPARE_COPY.slotUnknown, statCount, editedNumberCount(item))}
          </Text>
        }
        isOpen={isOpen}
        onToggle={() => {
          // A field folding away takes its keyboard with it.
          Keyboard.dismiss();
          onToggle();
        }}
        style={{ padding: spacing.md }}
        title={COMPARE_MESSAGES.detailsTitle}
      />
      {isOpen ? (
        <View style={{ gap: spacing.md, padding: spacing.md, borderTopWidth: 1, borderColor: colors.border }}>
          <OptionPickerField label={COMPARE_COPY.slotLabel} onChange={(slot) => onChange({ ...item, slot: isItemSlot(slot) ? slot : null })} options={SLOT_OPTIONS} value={item.slot ?? UNKNOWN_SLOT} />
          <View style={{ gap: spacing.xs }}>
            <NumberField label={COMPARE_COPY.armorLabel} max={armor.max} min={armor.min} onChange={(next) => onChange({ ...item, armor: next })} value={item.armor} />
            {baseline && armorEdited ? <CompareEditedMark gameFileValue={baseline.armor === null ? COMPARE_COPY.noArmor : COMPARE_COPY.armorAmount(baseline.armor)} /> : null}
          </View>
          {isWeaponSlot(item.slot) ? (
            <View style={{ gap: spacing.xs }}>
              <CompareWeaponFields onChange={(weapon) => onChange({ ...item, weapon })} weapon={item.weapon} />
              {baseline && weaponEdited ? <CompareEditedMark gameFileValue={baseline.weapon ? formatWeapon(baseline.weapon) : COMPARE_COPY.noDamage} /> : null}
            </View>
          ) : null}
          <CompareStatEditor baseline={baseline?.stats ?? null} itemName={item.name} onChange={(stats) => onChange({ ...item, stats })} stats={item.stats} />
        </View>
      ) : null}
    </View>
  );
}
