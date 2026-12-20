import { MAX_CRAFT_SKILL } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import type { CharacterDefaultState } from "@mygamingassistant/api-client/wow/types/character/characterDefaultState";
import { useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import NumberField from "../../../components/NumberField";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import UseCharacterReset from "../shared/UseCharacterReset";

interface CraftSkillInputProps {
  skill: number | null;
  onChange: (skill: number | null) => void;
  /** What the route says for this skill, e.g. "Craft Woolen Cape until 95." */
  status: string | null;
  /** The selected character's skill as the default; null with none. */
  characterDefault: CharacterDefaultState | null;
}

/** "Your skill": marks your row in the route ("You are here") and says what to craft next. */
export default function CraftSkillInput({ skill, onChange, status, characterDefault }: CraftSkillInputProps) {
  const { colors, spacing, fontSize } = useTheme();
  const line = status ?? PROFESSIONS_MESSAGES.skillEmpty;
  // A live region is read on Android only; this reads on both.
  useAnnouncement(line);
  return (
    <View style={{ gap: spacing.sm }} testID={PROFESSIONS_TEST_IDS.skill}>
      <NumberField hint={PROFESSIONS_MESSAGES.skillHint} label={PROFESSIONS_MESSAGES.skillLabel} max={MAX_CRAFT_SKILL} min={1} onChange={onChange} value={skill} />
      <UseCharacterReset state={characterDefault} />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={PROFESSIONS_TEST_IDS.status}>
        {line}
      </Text>
    </View>
  );
}
