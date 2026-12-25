import { PERSONAL_FINANCES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/personalFinancesMessages";
import type { PersonalFinancesQuery } from "@mybookkeeper/api-client/types/personal-finances/personal-finances-query";
import { yearOf, yearQuery } from "@mybookkeeper/api-client/utils/personalFinancesYears";
import { OptionSheet, PickerField, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import {
  PERSONAL_FINANCES_ALL_TIME_CHOICE as ALL_TIME,
  PERSONAL_FINANCES_ALL_TIME_QUERY,
  PERSONAL_FINANCES_SCREEN_MESSAGES as MESSAGES,
} from "../../constants/personalFinances";

interface PersonalFinancesControlsProps {
  value: PersonalFinancesQuery;
  /** Every year the bank history touches, newest first; none until the first answer arrives. */
  years: readonly number[];
  onChange: (query: PersonalFinancesQuery) => void;
}

/** The page's description, and a year or all time. Nothing to choose between until a bank brings in a year. */
export default function PersonalFinancesControls({ value, years, onChange }: PersonalFinancesControlsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isPicking, setIsPicking] = useState(false);
  const year = yearOf(value);
  const picked = year === null ? ALL_TIME : String(year);

  return (
    <View style={{ gap: spacing.md }} testID="personal-finances-controls">
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MSG.pageSubtitle}</Text>
      {years.length > 0 ? (
        <>
          <PickerField hint={MESSAGES.rangeHint} label={MSG.rangeLabel} onPress={() => setIsPicking(true)} valueLabel={year === null ? MSG.allTime : String(year)} />
          <OptionSheet
            isOpen={isPicking}
            onClose={() => setIsPicking(false)}
            onSelect={(next) => {
              setIsPicking(false);
              onChange(next === ALL_TIME ? PERSONAL_FINANCES_ALL_TIME_QUERY : yearQuery(Number(next)));
            }}
            options={[{ value: ALL_TIME, label: MSG.allTime }, ...years.map((option) => ({ value: String(option), label: String(option) }))]}
            title={MSG.rangeLabel}
            value={picked}
          />
        </>
      ) : null}
    </View>
  );
}
