import { RECIPE_SEARCH_COPY, RECIPE_SEARCH_PROBLEM } from "@mygamingassistant/api-client/wow/data/guild/recipeSearchConfig";
import { GUILD_NOTICE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { recipeSearchStatus } from "@mygamingassistant/api-client/wow/lib/guild/guildRecipes";
import { recipeSearchWaitMessage } from "@mygamingassistant/api-client/wow/lib/guild/recipeSearchWait";
import type { GuildRecipeSearchState } from "@mygamingassistant/api-client/wow/types/guild/guildRecipeSearchState";
import { SectionError, useAnnouncement, useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { GUILD_TEST_IDS } from "../../../../constants/wowGuild";

interface GuildRecipeStatusProps {
  state: GuildRecipeSearchState;
  /** The search sent, or "" when nothing is typed that can be searched. */
  query: string;
}

/** The line above the matching recipes: how many there are, that a newer search is running, that searches are held back (with the wait counting down), or why the search failed and how to try again. */
export default function GuildRecipeStatus({ state, query }: GuildRecipeStatusProps) {
  const { colors, fontSize } = useTheme();
  const isHeld = state.msLeft > 0;
  // The countdown is for the eye; a screen reader is told once that searches are held back.
  useAnnouncement(isHeld ? RECIPE_SEARCH_COPY.heldAnnouncement : undefined, "polite");
  if (query === "") return null;
  const style = { fontSize: fontSize.sm, color: colors.mutedForeground } as const;
  if (isHeld) {
    return (
      <Text style={style} testID={GUILD_TEST_IDS.recipeHeld}>
        {recipeSearchWaitMessage(state.msLeft)}
      </Text>
    );
  }
  if (state.hasFailed) {
    return <SectionError isRetrying={false} message={RECIPE_SEARCH_PROBLEM} onRetry={state.retry} retryLabel={GUILD_NOTICE_COPY.retry} retryingLabel={GUILD_NOTICE_COPY.retrying} />;
  }
  if (state.isSearching && state.results) {
    return (
      <Text style={style} testID={GUILD_TEST_IDS.recipeStatus}>
        {RECIPE_SEARCH_COPY.searching}
      </Text>
    );
  }
  // Nothing matched: the empty list says so, at length.
  if (state.results && state.results.recipes.length > 0) {
    return (
      <Text style={style} testID={GUILD_TEST_IDS.recipeStatus}>
        {recipeSearchStatus(state.results)}
      </Text>
    );
  }
  return null;
}
