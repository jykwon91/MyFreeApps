import {
  formatRecipeCount,
  formatSkill,
  hasRecipeList,
} from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import type { CharacterProfession } from "@mygamingassistant/api-client/wow/types/character/characterProfession";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { Pressable, View } from "react-native";
import { CHARACTER_CHEVRON_SIZE, CHARACTER_MESSAGES, CHARACTER_TEST_IDS } from "../../../../constants/wowCharacter";
import CharacterProfessionRecipes from "./CharacterProfessionRecipes";
import CharacterProfessionSkill from "./CharacterProfessionSkill";

interface CharacterProfessionCardProps {
  profession: CharacterProfession;
  iconFile: WowIconFile | null;
  isOpen: boolean;
  onToggle: () => void;
}

/** One profession: its skill, and, when it knows more than one thing, a tap that lists its recipes. */
export default function CharacterProfessionCard({ profession, iconFile, isOpen, onToggle }: CharacterProfessionCardProps) {
  const { colors, spacing, radius } = useTheme();
  const box = { borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.background };
  const listed = hasRecipeList(profession.recipes);
  const skill = <CharacterProfessionSkill iconFile={iconFile} listsRecipes={listed} profession={profession} />;
  if (!listed) {
    return (
      <View accessible accessibilityLabel={`${profession.name}, ${formatSkill(profession)}`} style={{ ...box, padding: spacing.md }} testID={CHARACTER_TEST_IDS.profession}>
        {skill}
      </View>
    );
  }
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  return (
    <View style={{ ...box, overflow: "hidden" }} testID={CHARACTER_TEST_IDS.profession}>
      <Pressable
        accessibilityLabel={CHARACTER_MESSAGES.professionLabel(profession.name, formatSkill(profession), formatRecipeCount(profession.recipes.length))}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        onPress={onToggle}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, backgroundColor: pressed ? colors.muted : undefined })}
      >
        <View style={{ flex: 1 }}>{skill}</View>
        <Chevron color={colors.mutedForeground} size={CHARACTER_CHEVRON_SIZE} />
      </Pressable>
      {isOpen ? <CharacterProfessionRecipes profession={profession} /> : null}
    </View>
  );
}
