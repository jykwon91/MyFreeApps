import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";
import { armorLabel, dualWieldLabel, weaponsLabel } from "@mygamingassistant/api-client/wow/lib/classes/classRoleLabel";
import type { ClassProficiency } from "@mygamingassistant/api-client/wow/types/classProficiency";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import SectionCard from "../shared/SectionCard";
import ProficiencyRow from "./ProficiencyRow";

/** What the class can learn to equip: Classic data. */
export default function ClassProficienciesSection({ proficiency }: { proficiency: ClassProficiency }) {
  const { colors, fontSize } = useTheme();
  const dualWield = dualWieldLabel(proficiency);
  const line = { fontSize: fontSize.md, color: colors.foreground };
  return (
    <SectionCard title={CLASSES_COPY.proficiencies}>
      <ProficiencyRow label={CLASSES_COPY.armor} value={armorLabel(proficiency)} />
      <ProficiencyRow label={CLASSES_COPY.weapons} value={weaponsLabel(proficiency)} />
      {proficiency.shield ? <Text style={line}>{CLASSES_COPY.shield}</Text> : null}
      {dualWield ? <Text style={line}>{dualWield}</Text> : null}
    </SectionCard>
  );
}
