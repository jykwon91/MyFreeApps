import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { STAT_LABELS, type StatKey, type StatValues } from "@mygamingassistant/api-client/wow/data/statKeys";
import { statAmountText, statChoices } from "@mygamingassistant/api-client/wow/lib/compare/statEdits";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import X from "lucide-react-native/icons/x";
import { Pressable, View } from "react-native";
import NumberField from "../../../components/NumberField";
import { COMPARE_LIMITS, COMPARE_REMOVE_GLYPH_SIZE, COMPARE_TEST_IDS } from "../../../constants/wowCompare";
import OptionPickerField from "../shared/OptionPickerField";
import CompareEditedMark from "./CompareEditedMark";

interface CompareStatRowProps {
  itemName: string;
  stats: StatValues;
  statKey: StatKey;
  /** The game-file amount when the player changed this stat from it. */
  changedFrom: { was: number | undefined } | null;
  onRename: (to: string) => void;
  onAmount: (amount: number) => void;
  onRemove: () => void;
}

/** One stat of an item: which stat, how much, and a way to take it out. */
export default function CompareStatRow({ itemName, stats, statKey, changedFrom, onRename, onAmount, onRemove }: CompareStatRowProps) {
  const { colors, spacing, radius } = useTheme();
  const options = statChoices(stats, statKey).map((key) => ({ value: key as string, label: STAT_LABELS[key] }));
  const { statAmount } = COMPARE_LIMITS;
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }} testID={COMPARE_TEST_IDS.statRow}>
      <OptionPickerField label={COMPARE_COPY.statLabel} onChange={onRename} options={options} value={statKey} />
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <NumberField
            decimals={statAmount.decimals}
            emptiedAs={0}
            label={COMPARE_COPY.statAmountLabel(STAT_LABELS[statKey])}
            max={statAmount.max}
            min={statAmount.min}
            onChange={(amount) => onAmount(amount ?? 0)}
            value={stats[statKey] ?? null}
          />
        </View>
        <Pressable
          accessibilityLabel={COMPARE_COPY.removeStat(STAT_LABELS[statKey], itemName)}
          accessibilityRole="button"
          onPress={onRemove}
          style={{ minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" }}
        >
          <X color={colors.mutedForeground} size={COMPARE_REMOVE_GLYPH_SIZE} />
        </Pressable>
      </View>
      {changedFrom ? <CompareEditedMark gameFileValue={statAmountText(statKey, changedFrom.was)} /> : null}
    </View>
  );
}
