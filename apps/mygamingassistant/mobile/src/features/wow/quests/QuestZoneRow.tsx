import { useMemo } from "react";
import { View } from "react-native";
import { QUESTS_EVERY_ZONE, QUESTS_MESSAGES, QUESTS_TEST_IDS } from "../../../constants/wowQuests";
import OptionPickerField from "../shared/OptionPickerField";

interface QuestZoneRowProps {
  zones: readonly (readonly [number, string])[];
  zoneId: number | null;
  onChange: (zoneId: number | null) => void;
}

/** "Zone: All zones": the field opens the zones in a sheet (about a hundred names would be a wall of chips). */
export default function QuestZoneRow({ zones, zoneId, onChange }: QuestZoneRowProps) {
  const options = useMemo(() => [{ value: QUESTS_EVERY_ZONE, label: QUESTS_MESSAGES.allZones }, ...zones.map(([id, name]) => ({ value: String(id), label: name }))], [zones]);
  const value = options.find((option) => option.value === String(zoneId))?.value ?? QUESTS_EVERY_ZONE;
  return (
    <View testID={QUESTS_TEST_IDS.zone}>
      <OptionPickerField label={QUESTS_MESSAGES.zone} onChange={(id) => onChange(id === QUESTS_EVERY_ZONE ? null : Number(id))} options={options} value={value} />
    </View>
  );
}
