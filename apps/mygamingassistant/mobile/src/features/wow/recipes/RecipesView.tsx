import { RECIPE_CATEGORIES, RECIPE_CATEGORY_LABELS, RECIPE_PARAMS } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { professionCountText } from "@mygamingassistant/api-client/wow/lib/professionTiers/professionCountText";
import { exactRecipeMatch } from "@mygamingassistant/api-client/wow/lib/recipes/exactRecipeMatch";
import { hasRecipeSearch, searchRecipes } from "@mygamingassistant/api-client/wow/lib/recipes/searchRecipes";
import type { RecipeBookState } from "@mygamingassistant/api-client/wow/types/recipes/recipeBookState";
import type { RecipeCategory } from "@mygamingassistant/api-client/wow/types/recipes/recipeCategory";
import type { RecipeFilters } from "@mygamingassistant/api-client/wow/types/recipes/recipeFilters";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { SearchField, SectionError, useAnnouncement, useTheme } from "@platform/mobile";
import { useDeferredValue, useMemo, useState } from "react";
import { FlatList, Keyboard, View } from "react-native";
import { RETRY_MESSAGES } from "../../../constants/retry";
import { ITEM_COUNT_ANNOUNCE_DELAY_MS } from "../../../constants/wowItems";
import { RECIPES_LIST_WINDOW, RECIPES_MESSAGES, RECIPES_TEST_ID, RECIPES_TEST_IDS } from "../../../constants/wowRecipes";
import { clearSearchLabel } from "../../../utils/clearSearchLabel";
import ListEmptyWithClear from "../shared/ListEmptyWithClear";
import OptionPickerField from "../shared/OptionPickerField";
import ProfessionCount from "../professionTiers/ProfessionCount";
import WowScreenFooter from "../shared/WowScreenFooter";
import FactionSwitch from "../shared/FactionSwitch";
import RecipePrompt from "./RecipePrompt";
import RecipeProfessionChips from "./RecipeProfessionChips";
import RecipeRow from "./RecipeRow";
import RecipesSkeleton from "./RecipesSkeleton";

const ANYTHING = "anything";
const CATEGORY_OPTIONS = [
  { value: ANYTHING, label: RECIPES_MESSAGES.anything },
  ...RECIPE_CATEGORIES.map((category) => ({ value: category, label: RECIPE_CATEGORY_LABELS[category] })),
];

interface RecipesViewProps {
  book: RecipeBookState;
  /** What the route holds: the link's search, the profession and the category. */
  filters: RecipeFilters;
  /** The search words on the screen: a link's search only starts them off, and what is typed is never written back. */
  text: string;
  onTextChange: (text: string) => void;
  onFilter: (key: typeof RECIPE_PARAMS.profession | typeof RECIPE_PARAMS.category, value: string | undefined) => void;
  /** Takes off the profession, the category and the link's search. */
  onClearFilters: () => void;
}

/**
 * The search, the profession chips, "Makes", the faction, a count, then the recipes that match (a prompt until there is something to
 * list). While the recipes load an outline of the same shape stands in; if they don't, a retry in place.
 */
export default function RecipesView({ book, filters, text, onTextChange, onFilter, onClearFilters }: RecipesViewProps) {
  const { colors, spacing } = useTheme();
  const [{ faction, zoneId, level }] = usePlayerSettings();
  const icons = useWowIconFile();
  const iconFile = icons.status === "ready" ? icons.data : null;
  const [hasInteracted, setHasInteracted] = useState(false);

  const searched = useDeferredValue(text);
  const applied = useMemo<RecipeFilters>(() => ({ ...filters, query: searched }), [filters, searched]);
  const entries = book.status === LOAD_STATUS.ready ? book.entries : null;
  const matches = useMemo(() => (entries && hasRecipeSearch(applied) ? searchRecipes(entries, applied) : null), [entries, applied]);
  // A recipe link's search opens the recipe it names exactly; typing something else opens none.
  const openKey = useMemo(() => (matches && text === filters.query ? exactRecipeMatch(matches, filters.query) : null), [matches, text, filters.query]);

  const hasQuery = text.trim() !== "";
  const hasFilters = filters.profession !== undefined || filters.category !== undefined;
  const count = matches ? professionCountText(matches.length, entries?.length ?? 0) : undefined;
  useAnnouncement(hasInteracted ? count : undefined, "polite", { delayMs: ITEM_COUNT_ANNOUNCE_DELAY_MS });

  function changeFilter(key: typeof RECIPE_PARAMS.profession | typeof RECIPE_PARAMS.category, value: string | undefined) {
    setHasInteracted(true);
    onFilter(key, value);
  }

  function changeText(next: string) {
    setHasInteracted(true);
    onTextChange(next);
  }

  function clearAll() {
    setHasInteracted(true);
    onTextChange("");
    onClearFilters();
  }

  if (book.status === LOAD_STATUS.loading) return <RecipesSkeleton isListing={hasRecipeSearch({ ...filters, query: text })} />;

  const header = (
    <View style={{ gap: spacing.md, paddingBottom: spacing.sm, paddingTop: spacing.sm }}>
      <View testID={RECIPES_TEST_IDS.search}>
        <SearchField
          accessibilityLabel={RECIPES_MESSAGES.searchLabel}
          onChangeText={changeText}
          onClear={() => changeText("")}
          placeholder={RECIPES_MESSAGES.searchPlaceholder}
          value={text}
        />
      </View>
      <View style={{ marginHorizontal: -spacing.lg }}>
        <RecipeProfessionChips icons={iconFile} onChange={(profession) => changeFilter(RECIPE_PARAMS.profession, profession)} value={filters.profession} />
      </View>
      <View testID={RECIPES_TEST_IDS.category}>
        <OptionPickerField
          label={RECIPES_MESSAGES.makesFilter}
          onChange={(next) => {
            Keyboard.dismiss();
            changeFilter(RECIPE_PARAMS.category, next === ANYTHING ? undefined : (next as RecipeCategory));
          }}
          options={CATEGORY_OPTIONS}
          value={filters.category ?? ANYTHING}
        />
      </View>
      <FactionSwitch testID={RECIPES_TEST_IDS.faction} />
      <ProfessionCount count={count} isPending={false} testID={RECIPES_TEST_IDS.count} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        ListEmptyComponent={
          book.status === LOAD_STATUS.error ? (
            <SectionError
              isRetrying={book.retrying}
              message={RECIPES_MESSAGES.loadError}
              onRetry={book.retry}
              retryLabel={RETRY_MESSAGES.retry}
              retryingLabel={RETRY_MESSAGES.retrying}
            />
          ) : matches === null ? (
            <RecipePrompt />
          ) : (
            <ListEmptyWithClear clearLabel={clearSearchLabel(hasQuery, hasFilters)} message={RECIPES_MESSAGES.noMatch} onClear={clearAll} />
          )
        }
        ListFooterComponent={
          <View style={{ paddingTop: spacing.lg }}>
            <WowScreenFooter />
          </View>
        }
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg }}
        data={matches ?? []}
        removeClippedSubviews
        {...RECIPES_LIST_WINDOW}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(match) => match.entry.key}
        renderItem={({ item }) => (
          <RecipeRow defaultOpen={item.entry.key === openKey} icons={iconFile} level={level} match={item} faction={faction} zoneId={zoneId} />
        )}
        style={{ backgroundColor: colors.background }}
        testID={RECIPES_TEST_ID}
      />
    </View>
  );
}
