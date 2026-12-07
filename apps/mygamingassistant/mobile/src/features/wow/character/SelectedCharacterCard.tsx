import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { canRetryLookup } from "@mygamingassistant/api-client/wow/lib/character/characterLookupProblem";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { LoadingRegion, useTheme } from "@platform/mobile";
import { useRouter } from "expo-router";
import { Keyboard, Text, View } from "react-native";
import { CHARACTER_MESSAGES, CHARACTER_SKELETON_SELECTED_WIDTH, CHARACTER_TEST_IDS, SAVED_SHEET_MESSAGES } from "../../../constants/wowCharacter";
import type { SavedCharacterSheet } from "../../../types/SavedCharacterSheet";
import { characterHref } from "../../../utils/characterHref";
import { formatSavedTime } from "../../../utils/formatSavedTime";
import SkeletonLine from "../../shared/SkeletonLine";
import LinkRow from "../shared/LinkRow";
import StopUsingCharacter from "./StopUsingCharacter";

interface SelectedCharacterCardProps {
  slug: string;
  name: string;
  /** Undefined until Blizzard answers, or when it can't. */
  character: CharacterResponse | undefined;
  /** Why it couldn't, if it couldn't. */
  error: unknown;
  /** The sheet saved on the phone, when the server can't be reached; stands in for `character`. */
  saved: SavedCharacterSheet | null;
}

/** The character MGA's pages use: the usual way into its sheet. */
export default function SelectedCharacterCard({ slug, name, character, error, saved }: SelectedCharacterCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const router = useRouter();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  let line: string | null = null;
  if (character) line = CHARACTER_COPY.levelLine(character.level, character.race, character.class_name);
  else if (saved) {
    const { level, race, class_name: className } = saved.character;
    line = SAVED_SHEET_MESSAGES.cardLine(CHARACTER_COPY.levelLine(level, race, className), formatSavedTime(saved.savedAt));
  } else if (error) line = canRetryLookup(error) ? CHARACTER_MESSAGES.selectedFailed : CHARACTER_MESSAGES.selectedGone;

  function open() {
    Keyboard.dismiss();
    router.push(characterHref(slug));
  }

  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={CHARACTER_TEST_IDS.selected}>
      <LinkRow label={[`${CHARACTER_MESSAGES.selected} ${name}`, line ?? CHARACTER_MESSAGES.loadingSelected].join(", ")} onPress={open}>
        <Text style={muted}>{CHARACTER_MESSAGES.selected}</Text>
        <Text style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>{name}</Text>
        {line ? (
          <Text style={muted}>{line}</Text>
        ) : (
          <LoadingRegion label={CHARACTER_MESSAGES.loadingSelected}>
            <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width={CHARACTER_SKELETON_SELECTED_WIDTH} />
          </LoadingRegion>
        )}
      </LinkRow>
      <StopUsingCharacter name={name} slug={slug} />
    </View>
  );
}
