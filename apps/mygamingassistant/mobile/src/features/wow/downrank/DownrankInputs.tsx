import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";
import { MAX_DOWNRANK_BONUS } from "@mygamingassistant/api-client/wow/data/downrank/downrankConfig";
import { DOWNRANK_BONUS_LABEL } from "@mygamingassistant/api-client/wow/data/downrank/downrankLabels";
import { levelCap } from "@mygamingassistant/api-client/wow/data/levelCap";
import { downrankClasses, familiesOfClass } from "@mygamingassistant/api-client/wow/lib/downrank/downrankFamilies";
import { defaultFamilyId } from "@mygamingassistant/api-client/wow/lib/downrank/downrankParams";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { CharacterDefaultState } from "@mygamingassistant/api-client/wow/types/character/characterDefaultState";
import type { DownrankFamily } from "@mygamingassistant/api-client/wow/types/downrank/downrankFamily";
import type { DownrankSettings } from "@mygamingassistant/api-client/wow/types/downrank/downrankSettings";
import { useLargeText, useTheme } from "@platform/mobile";
import { View } from "react-native";
import NumberField from "../../../components/NumberField";
import { OPTION_CLASS_ICON_SIZE } from "../../../constants/classChips";
import { DOWNRANK_TEST_IDS } from "../../../constants/wowDownrank";
import GameIcon from "../shared/GameIcon";
import OptionPickerField from "../shared/OptionPickerField";
import UseCharacterReset from "../shared/UseCharacterReset";
import DownrankMoreOptions from "./DownrankMoreOptions";

interface DownrankInputsProps {
  /** The selected character, whose class and level the calculator starts from; null with none. */
  characterDefault: CharacterDefaultState | null;
  families: readonly DownrankFamily[];
  family: DownrankFamily;
  settings: DownrankSettings;
  onChange: (patch: Partial<DownrankSettings>) => void;
}

/** Class, spell, level and bonus, plus the options most people leave alone. */
export default function DownrankInputs({ characterDefault, families, family, settings, onChange }: DownrankInputsProps) {
  const { colors, spacing, radius } = useTheme();
  const isLargeText = useLargeText();
  const classOptions = downrankClasses(families).map((c) => ({
    value: c.id,
    label: c.name,
    leading: <GameIcon icon={classIcon(c.id)} size={OPTION_CLASS_ICON_SIZE} />,
  }));
  const spellOptions = familiesOfClass(families, family.classId).map((f) => ({ value: f.id, label: f.name }));
  // Side by side, unless large text needs the width for each.
  const half = isLargeText ? undefined : { flex: 1 };
  return (
    <View
      style={{ gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={DOWNRANK_TEST_IDS.inputs}
    >
      <UseCharacterReset announcement={CHARACTER_COPY.resetDoneClassLevel} state={characterDefault} />
      <OptionPickerField
        label={DOWNRANK_COPY.classLabel}
        onChange={(classId) => {
          // The class already shown keeps its spell.
          if (classId !== family.classId) onChange({ familyId: defaultFamilyId(families, classId) });
        }}
        options={classOptions}
        value={family.classId}
      />
      <OptionPickerField label={DOWNRANK_COPY.spellLabel} onChange={(familyId) => onChange({ familyId })} options={spellOptions} value={family.id} />
      <View style={{ flexDirection: isLargeText ? "column" : "row", alignItems: isLargeText ? "stretch" : "flex-start", gap: spacing.md }}>
        <View style={half}>
          <NumberField
            emptiedAs="valueOnEntry"
            label={DOWNRANK_COPY.levelLabel}
            max={levelCap()}
            min={1}
            onChange={(level) => {
              if (level !== null) onChange({ level });
            }}
            value={settings.level}
          />
        </View>
        <View style={half}>
          <NumberField
            emptiedAs={0}
            // A heal's bonus and a spell's are different fields: text refused in one never shows in the other.
            key={family.kind}
            label={DOWNRANK_BONUS_LABEL[family.kind]}
            max={MAX_DOWNRANK_BONUS}
            min={0}
            onChange={(bonus) => {
              if (bonus !== null) onChange({ bonus });
            }}
            value={settings.bonus}
          />
        </View>
      </View>
      <DownrankMoreOptions kind={family.kind} onChange={onChange} settings={settings} />
    </View>
  );
}
