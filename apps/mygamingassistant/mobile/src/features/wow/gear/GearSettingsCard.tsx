import { findClass } from "@mygamingassistant/api-client/wow/data/classes";
import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import type { CharacterDefaultState } from "@mygamingassistant/api-client/wow/types/character/characterDefaultState";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";
import { SwitchRow, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { CLASS_PICKER_OPTIONS } from "../shared/classPickerOptions";
import FactionPicker from "../shared/FactionPicker";
import GearLevelField from "../shared/GearLevelField";
import OptionPickerField from "../shared/OptionPickerField";
import UseCharacterReset from "../shared/UseCharacterReset";

interface GearSettingsCardProps {
  testID: string;
  settings: GearSettings;
  onChange: (patch: Partial<GearSettings>) => void;
  characterDefault: CharacterDefaultState | null;
  /** Pre-raid pages fix the level at 60 and leave PvP gear out: no fields for either. */
  isPreRaid?: boolean;
}

/** Class, spec, level and faction (starting from the selected character), plus the PvP switch: the settings of the Best gear and Playstyle builds screens; the Pre-raid BiS plan leaves out the level and PvP. */
export default function GearSettingsCard({ settings, onChange, characterDefault, testID, isPreRaid = false }: GearSettingsCardProps) {
  const { colors, spacing, radius } = useTheme();
  const specOptions = (findClass(settings.classId)?.specs ?? []).map((spec) => ({ value: spec.id, label: spec.name }));
  return (
    <View style={{ gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={testID}>
      <OptionPickerField label={GEAR_COPY.classLabel} onChange={(classId) => onChange({ classId })} options={CLASS_PICKER_OPTIONS} value={settings.classId} />
      <OptionPickerField label={GEAR_COPY.specLabel} onChange={(specId) => onChange({ specId })} options={specOptions} value={settings.specId} />
      {isPreRaid ? null : (
        <GearLevelField label={GEAR_COPY.levelLabel} level={settings.level} onLevel={(level) => onChange({ level })} />
      )}
      <FactionPicker label={GEAR_COPY.factionLabel} onChange={(faction) => onChange({ faction })} value={settings.faction} />
      {isPreRaid ? null : <SwitchRow label={GEAR_COPY.includePvp} onValueChange={(includePvp) => onChange({ includePvp })} value={settings.includePvp} />}
      <UseCharacterReset state={characterDefault} />
    </View>
  );
}
