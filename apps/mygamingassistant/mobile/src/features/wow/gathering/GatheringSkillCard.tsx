import { MAX_CRAFT_SKILL } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import type { CharacterDefaultState } from "@mygamingassistant/api-client/wow/types/character/characterDefaultState";
import { useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import NumberField from "../../../components/NumberField";
import { GATHERING_MESSAGES } from "../../../constants/wowGathering";
import UseCharacterReset from "../shared/UseCharacterReset";

interface GatheringSkillCardProps {
  skill: number | null;
  onChange: (skill: number | null) => void;
  characterDefault: CharacterDefaultState | null;
  /** What the guide says for this skill ("You're on the last stretch…"). */
  status: string;
}

/** "Your skill", saved when the field is left, with the selected character's skill as its default. */
export default function GatheringSkillCard({ skill, onChange, characterDefault, status }: GatheringSkillCardProps) {
  const { colors, spacing, fontSize } = useTheme();
  // A live region is read on Android only; this reads on both.
  useAnnouncement(status);
  return (
    <View style={{ gap: spacing.sm }}>
      <NumberField commitOn="end" label={GATHERING_MESSAGES.skillLabel} max={MAX_CRAFT_SKILL} min={1} onChange={onChange} value={skill} />
      <UseCharacterReset state={characterDefault} />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {status}
      </Text>
    </View>
  );
}
