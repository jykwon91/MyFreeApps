import { MAX_CRAFT_SKILL } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import type { CharacterDefaultState } from "@mygamingassistant/api-client/wow/types/character/characterDefaultState";
import { useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import NumberField from "../../../components/NumberField";
import UseCharacterReset from "./UseCharacterReset";

interface SkillInputCardProps {
  skill: number | null;
  onChange: (skill: number | null) => void;
  /** The selected character's skill as the default; null with none. */
  characterDefault: CharacterDefaultState | null;
  /** What the guide says for this skill ("Craft Woolen Cape until 95."), or what to type when there is none. */
  status: string;
  label: string;
  hint?: string;
  /** "end" saves when the field is left, so the guide below doesn't jump on every digit. */
  commitOn?: "change" | "end";
  testID?: string;
  statusTestID?: string;
}

/** "Your skill": the field with the selected character's skill as its default, and what the guide says for it, announced as it changes. */
export default function SkillInputCard({ skill, onChange, characterDefault, status, label, hint, commitOn, testID, statusTestID }: SkillInputCardProps) {
  const { colors, spacing, fontSize } = useTheme();
  // A live region is read on Android only; this reads on both.
  useAnnouncement(status);
  return (
    <View style={{ gap: spacing.sm }} testID={testID}>
      <NumberField commitOn={commitOn} hint={hint} label={label} max={MAX_CRAFT_SKILL} min={1} onChange={onChange} value={skill} />
      <UseCharacterReset state={characterDefault} />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={statusTestID}>
        {status}
      </Text>
    </View>
  );
}
