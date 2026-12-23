import { RECIPE_QUERY_MAX_LENGTH, RECIPE_SEARCH_COPY, RECIPE_SEARCH_DEBOUNCE_MS, RECIPE_SEARCH_PARAM } from "@mygamingassistant/api-client/wow/data/guild/recipeSearchConfig";
import { GUILD_NOTICE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { useDebouncedSearchParam } from "@mygamingassistant/api-client/wow/hooks/useDebouncedSearchParam";
import { useGuildRecipeSearch } from "@mygamingassistant/api-client/wow/hooks/useGuildRecipeSearch";
import { useRetryableLoad } from "@mygamingassistant/api-client/wow/hooks/useRetryableLoad";
import { guildRecipeEntryForSpell } from "@mygamingassistant/api-client/wow/lib/guild/guildRecipeEntryForSpell";
import { recipeSearchAnnouncement, searchableQuery } from "@mygamingassistant/api-client/wow/lib/guild/guildRecipes";
import { loadGuildRecipeData } from "@mygamingassistant/api-client/wow/lib/guild/loadGuildRecipeData";
import { renderKeyboardAwareScroll, SectionError, useAnnouncement, useTheme } from "@platform/mobile";
import { useMemo, useState, type ComponentProps, type ReactElement } from "react";
import { FlatList, Keyboard, View } from "react-native";
import { GUILD_COUNT_ANNOUNCE_DELAY_MS, GUILD_LIST_WINDOW, GUILD_TEST_IDS } from "../../../../constants/wowGuild";

import ListEmptyWithClear from "../../shared/ListEmptyWithClear";
import WowScreenFooter from "../../shared/WowScreenFooter";
import GuildRecipeCard from "./GuildRecipeCard";
import GuildRecipeControls from "./GuildRecipeControls";
import GuildRecipeSkeleton from "./GuildRecipeSkeleton";
import GuildRecipeStatus from "./GuildRecipeStatus";

interface GuildCraftingProps {
  slug: string;
  /** What sits above the search in the list: the banner, notices and tabs. */
  header: ReactElement;
  refreshControl: ComponentProps<typeof FlatList>["refreshControl"];
}

/**
 * The Who can craft? tab: the recipe search (kept in `?recipe=`, so a link or Back finds it again), then the guild's matching recipes as cards in a
 * windowed list. The recipe book (icons, links) loads only once something is searched; the names are plain until it has.
 */
export default function GuildCrafting({ slug, header, refreshControl }: GuildCraftingProps) {
  const { colors, spacing } = useTheme();
  const { text, setText, value } = useDebouncedSearchParam(RECIPE_SEARCH_PARAM, RECIPE_SEARCH_DEBOUNCE_MS);
  // Only a link can bring in more than the box takes: it is cut once, and the note says so until the reader types.
  const [isCut, setIsCut] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [openRecipes, setOpenRecipes] = useState<ReadonlySet<string>>(new Set());
  if (text.length > RECIPE_QUERY_MAX_LENGTH) {
    setIsCut(true);
    setText(text.slice(0, RECIPE_QUERY_MAX_LENGTH));
  }

  const query = searchableQuery(value);
  const state = useGuildRecipeSearch(slug, query);
  const book = useRetryableLoad(query === "" ? null : loadGuildRecipeData);
  const data = book.status === "ready" ? book.data : null;
  const recipes = state.results?.recipes ?? [];
  const isStale = state.isSearching || state.msLeft > 0;

  // The count is read out for what the reader searched, once it has settled, never when the tab opens.
  const isSettled = state.results !== null && !state.isSearching && state.msLeft === 0 && hasInteracted;
  useAnnouncement(isSettled && state.results ? recipeSearchAnnouncement(state.results) : undefined, "polite", { delayMs: GUILD_COUNT_ANNOUNCE_DELAY_MS });

  function type(next: string) {
    // Only a different search is the reader's doing: more spaces, or the same words again, say nothing.
    if (searchableQuery(next) !== query) setHasInteracted(true);
    setIsCut(false);
    setText(next);
  }

  function clear() {
    Keyboard.dismiss();
    type("");
  }

  function toggle(key: string) {
    setOpenRecipes((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  function empty(): ReactElement | undefined {
    if (query === "" || state.hasFailed || state.msLeft > 0) return undefined;
    if (state.isSearching || state.results === null) return <GuildRecipeSkeleton />;
    return <ListEmptyWithClear clearLabel={null} message={RECIPE_SEARCH_COPY.none(state.results.query)} onClear={clear} />;
  }

  const extraData = useMemo(() => [openRecipes, data, isStale], [openRecipes, data, isStale]);

  return (
    <FlatList
      ListEmptyComponent={empty()}
      ListFooterComponent={
        <View style={{ paddingTop: spacing.lg }}>
          <WowScreenFooter />
        </View>
      }
      ListHeaderComponent={
        <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
          {header}
          <GuildRecipeControls isCut={isCut} onClear={clear} onText={type} text={text} />
          <GuildRecipeStatus query={query} state={state} />
          {book.status === "error" && recipes.length > 0 ? (
            <View testID={GUILD_TEST_IDS.recipeBookProblem}>
              <SectionError isRetrying={book.retrying} message={RECIPE_SEARCH_COPY.recipeBookProblem} onRetry={book.retry} retryLabel={GUILD_NOTICE_COPY.retry} retryingLabel={GUILD_NOTICE_COPY.retrying} />
            </View>
          ) : null}
        </View>
      }
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
      data={recipes}
      extraData={extraData}
      renderScrollComponent={renderKeyboardAwareScroll}
      {...GUILD_LIST_WINDOW}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      keyExtractor={(recipe) => `${recipe.profession_id}:${recipe.id}`}
      refreshControl={refreshControl}
      renderItem={({ item }) => {
        const key = `${item.profession_id}:${item.id}`;
        return <GuildRecipeCard entry={data ? guildRecipeEntryForSpell(item, data.spells[String(item.id)] ?? null, data.lookup) : null} isOpen={openRecipes.has(key)} isStale={isStale} onToggle={() => toggle(key)} recipe={item} />;
      }}
      style={{ backgroundColor: colors.background }}
      testID={GUILD_TEST_IDS.crafting}
    />
  );
}
