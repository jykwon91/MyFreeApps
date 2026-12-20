import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { DROP_RECIPES_TEXT } from "@mygamingassistant/api-client/wow/data/dropRecipes/dropRecipesConfig";
import { RECIPE_PROFESSION_LABELS } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { knownNoteMessage } from "@mygamingassistant/api-client/wow/lib/dropRecipes/knownNoteMessage";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { KnownRecipesState } from "@mygamingassistant/api-client/wow/types/dropRecipes/knownRecipesState";
import { SectionError, useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DROP_RECIPES_MESSAGES, DROP_RECIPES_TEST_IDS } from "../../../constants/wowDropRecipes";
import { RETRY_MESSAGES } from "../../../constants/retry";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

interface DropRecipeKnownNoteProps {
  state: KnownRecipesState;
  profession: CraftingProfession;
}

/**
 * What the selected character's recipes did to the list. With no character selected, a link to pick one (the phone has no name field
 * here: the character is the one MGA's pages already use). What Blizzard answered is read out; the wait for it is not.
 */
export default function DropRecipeKnownNote({ state, profession }: DropRecipeKnownNoteProps) {
  const { colors, spacing, fontSize } = useTheme();
  const message = state.kind === "none" ? null : knownNoteMessage(state, RECIPE_PROFESSION_LABELS[profession]);
  const isAnswer = state.kind === "ready" || state.kind === "not-found" || state.kind === "not-learned";
  useAnnouncement(isAnswer ? (message ?? undefined) : undefined, "polite");
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  if (state.kind === "none") {
    return (
      <View testID={DROP_RECIPES_TEST_IDS.known}>
        <Text style={muted}>{DROP_RECIPES_MESSAGES.pickCharacter}</Text>
        <WowLink href={CHARACTER_PAGE_PATH}>{(open) => <TextLink isSmall label={DROP_RECIPES_MESSAGES.pickCharacterLink} onPress={open} />}</WowLink>
      </View>
    );
  }
  return (
    <View style={{ gap: spacing.sm }} testID={DROP_RECIPES_TEST_IDS.known}>
      {state.kind === "error" ? (
        <SectionError
          isRetrying={state.retrying}
          message={DROP_RECIPES_TEXT.knownError}
          onRetry={state.retry}
          retryLabel={RETRY_MESSAGES.retry}
          retryingLabel={RETRY_MESSAGES.retrying}
        />
      ) : null}
      {message ? <Text style={state.kind === "not-found" ? { ...muted, color: colors.destructiveText } : muted}>{message}</Text> : null}
    </View>
  );
}
