import type { TierChoice } from "@mygamingassistant/api-client/wow/types/professionTiers/tierChoice";
import type { TierCounts } from "@mygamingassistant/api-client/wow/types/professionTiers/tierCounts";
import { ChipButton, SEGMENT_GROUP_ROLE, useTheme } from "@platform/mobile";
import { ScrollView } from "react-native";
import { PROFESSION_MESSAGES } from "../../../constants/wowProfessionTiers";

interface TierChipRowProps<T extends string> {
  /** Lowest rank first. */
  tiers: readonly T[];
  labels: Readonly<Record<T, string>>;
  /** The tier shown; null = all of them. */
  value: T | null;
  /** How many rows each choice would show with the other filters applied; null while that can't be told yet (no count is shown). */
  counts: TierCounts<T> | null;
  onChange: (tier: T | null) => void;
  testID: string;
}

/** The main switch of a tiered profession page, always in view: All or one tier, each chip with how many rows it holds, in one row that slides sideways. */
export default function TierChipRow<T extends string>({ tiers, labels, value, counts, onChange, testID }: TierChipRowProps<T>) {
  const { spacing } = useTheme();
  const options: { id: TierChoice<T>; label: string; count: number | null }[] = [
    { id: "all", label: PROFESSION_MESSAGES.all, count: counts?.all ?? null },
    ...tiers.map((tier) => ({ id: tier, label: labels[tier], count: counts?.[tier] ?? null })),
  ];
  return (
    <ScrollView
      accessibilityLabel={PROFESSION_MESSAGES.tierLegend}
      accessibilityRole={SEGMENT_GROUP_ROLE.radio}
      contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}
      horizontal
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      testID={testID}
    >
      {options.map(({ id, label, count }) => (
        <ChipButton
          accessibilityLabel={count === null ? `${PROFESSION_MESSAGES.tierLegend}: ${label}` : `${PROFESSION_MESSAGES.tierLegend}: ${label}, ${count}`}
          isChecked={id === (value ?? "all")}
          isSingleChoice
          key={id}
          label={count === null ? label : `${label} (${count})`}
          onPress={() => onChange(id === "all" ? null : id)}
        />
      ))}
    </ScrollView>
  );
}
