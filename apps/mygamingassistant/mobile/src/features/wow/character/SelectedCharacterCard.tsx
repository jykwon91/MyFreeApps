import { useGetCharacterQuery } from "@mygamingassistant/api-client/wow/api/wowCharacterApi";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { canRetryLookup } from "@mygamingassistant/api-client/wow/lib/character/characterLookupProblem";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { LoadingRegion, useTheme } from "@platform/mobile";
import { useRouter } from "expo-router";
import { Keyboard, Text, View } from "react-native";
import { CHARACTER_MESSAGES, CHARACTER_SKELETON_SELECTED_WIDTH, CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";
import { characterHref } from "../../../utils/characterHref";
import SkeletonLine from "../../shared/SkeletonLine";
import LinkRow from "../shared/LinkRow";

interface SelectedCharacterCardProps {
  slug: string;
  name: string;
  /** Undefined until Blizzard answers, or when it can't. */
  character: CharacterResponse | undefined;
}

/** The character MGA's pages use: the usual way into its sheet. */
export default function SelectedCharacterCard({ slug, name, character }: SelectedCharacterCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const router = useRouter();
  // The same request useSelectedCharacter makes, asked here only for whether it failed.
  const { error } = useGetCharacterQuery(slug);
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  let line: string | null = null;
  if (character) line = CHARACTER_COPY.levelLine(character.level, character.race, character.class_name);
  else if (error) line = canRetryLookup(error) ? CHARACTER_MESSAGES.selectedFailed : CHARACTER_MESSAGES.selectedGone;

  function open() {
    Keyboard.dismiss();
    router.push(characterHref(slug));
  }

  return (
    <View style={{ paddingHorizontal: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={CHARACTER_TEST_IDS.selected}>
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
    </View>
  );
}
