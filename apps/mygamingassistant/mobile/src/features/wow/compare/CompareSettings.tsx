import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { findClass, LEVELING_SPEC_ID } from "@mygamingassistant/api-client/wow/data/classes";
import { WEIGHT_BRACKETS } from "@mygamingassistant/api-client/wow/data/weights/statWeights";
import { MAX_HIT_PCT } from "@mygamingassistant/api-client/wow/data/compare/compareConfig";
import type { CompareSettings as CompareSettingsValue } from "@mygamingassistant/api-client/wow/types/compareSettings";
import { FieldLabel, SegmentedControl, SEGMENT_ROLE, useTheme } from "@platform/mobile";
import { View } from "react-native";
import NumberField from "../../../components/NumberField";
import { COMPARE_LIMITS, COMPARE_TEST_IDS } from "../../../constants/wowCompare";
import { CLASS_PICKER_OPTIONS } from "../shared/classPickerOptions";
import OptionPickerField from "../shared/OptionPickerField";

interface CompareSettingsProps {
  settings: CompareSettingsValue;
  onChange: (patch: Partial<CompareSettingsValue>) => void;
}

const BRACKET_SEGMENTS = WEIGHT_BRACKETS.map((bracket) => ({ value: bracket.id, label: bracket.label }));

/** Class, spec, which stat weights to use and, at level 60, the hit the rest of the gear gives. */
export default function CompareSettings({ settings, onChange }: CompareSettingsProps) {
  const { colors, spacing, radius } = useTheme();
  const specOptions = [
    { value: LEVELING_SPEC_ID, label: COMPARE_COPY.levelingSpec },
    ...(findClass(settings.classId)?.specs ?? []).map((spec) => ({ value: spec.id, label: spec.name })),
  ];
  return (
    <View
      style={{ gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={COMPARE_TEST_IDS.settings}
    >
      <OptionPickerField label={COMPARE_COPY.classLabel} onChange={(classId) => onChange({ classId })} options={CLASS_PICKER_OPTIONS} value={settings.classId} />
      <OptionPickerField label={COMPARE_COPY.specLabel} onChange={(specId) => onChange({ specId })} options={specOptions} value={settings.specId} />
      <View style={{ gap: spacing.xs }}>
        <FieldLabel label={COMPARE_COPY.bracketLabel} />
        <SegmentedControl
          accessibilityLabel={COMPARE_COPY.bracketLabel}
          onChange={(bracket) => onChange({ bracket })}
          role={SEGMENT_ROLE.radio}
          segments={BRACKET_SEGMENTS}
          value={settings.bracket}
        />
      </View>
      {settings.bracket === "level60" ? (
        // Held to one decimal and a comma point by NumberField, where the website takes any decimals through hitPctFromText: both stay within 0 to MAX_HIT_PCT.
        <NumberField
          decimals={COMPARE_LIMITS.hitPct.decimals}
          label={COMPARE_COPY.hitPctLabel}
          max={MAX_HIT_PCT}
          min={COMPARE_LIMITS.hitPct.min}
          onChange={(currentHitPct) => onChange({ currentHitPct })}
          value={settings.currentHitPct}
        />
      ) : null}
    </View>
  );
}
