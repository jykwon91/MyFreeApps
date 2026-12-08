import type { RareFilters } from "@mygamingassistant/api-client/wow/types/rares/rareFilters";
import type { RareZone } from "@mygamingassistant/api-client/wow/types/rares/rareZone";
import { useMemo } from "react";
import { View } from "react-native";
import { RARES_EVERY_ZONE, RARES_MESSAGES, RARES_TEST_IDS } from "../../../constants/wowRares";
import OptionPickerField from "../shared/OptionPickerField";

interface RareZoneRowProps {
  zones: readonly RareZone[];
  filters: RareFilters;
  onChange: (patch: Partial<RareFilters>) => void;
}

/** "Zone: Every zone": the field opens the zones in a sheet (about forty names would be a wall of chips). */
export default function RareZoneRow({ zones, filters, onChange }: RareZoneRowProps) {
  const options = useMemo(() => [{ value: RARES_EVERY_ZONE, label: RARES_MESSAGES.everyZone }, ...zones.map((zone) => ({ value: String(zone.id), label: zone.name }))], [zones]);
  const value = options.find((option) => option.value === String(filters.zoneId))?.value ?? RARES_EVERY_ZONE;
  return (
    <View testID={RARES_TEST_IDS.zone}>
      <OptionPickerField label={RARES_MESSAGES.zone} onChange={(id) => onChange({ zoneId: id === RARES_EVERY_ZONE ? null : Number(id) })} options={options} value={value} />
    </View>
  );
}
