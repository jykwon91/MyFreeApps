import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { CharacterProfession } from "@mygamingassistant/api-client/wow/types/character/characterProfession";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import CharacterProfessionCard from "./CharacterProfessionCard";

interface CharacterProfessionGroupProps {
  label: string;
  professions: readonly CharacterProfession[];
  iconFile: WowIconFile | null;
  openId: number | null;
  onToggle: (professionId: number) => void;
}

/** "Main professions" or "Secondary": a heading and a card each. Left out when the character has none. */
export default function CharacterProfessionGroup({ label, professions, iconFile, openId, onToggle }: CharacterProfessionGroupProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (professions.length === 0) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>
        {label}
      </Text>
      {professions.map((profession) => (
        <CharacterProfessionCard iconFile={iconFile} isOpen={openId === profession.id} key={profession.id} onToggle={() => onToggle(profession.id)} profession={profession} />
      ))}
    </View>
  );
}
