import { RECIPE_RESULT_LIMIT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerConfig";
import { GOAL_PLANNER_TEXT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerText";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { searchRecipes } from "@mygamingassistant/api-client/wow/lib/recipes/searchRecipes";
import type { RecipeBookState } from "@mygamingassistant/api-client/wow/types/recipes/recipeBookState";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import { SearchField, SectionError, useAnnouncement, useTheme } from "@platform/mobile";
import { useDeferredValue, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { GOAL_PLANNER_MESSAGES, GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";
import { ITEM_COUNT_ANNOUNCE_DELAY_MS } from "../../../constants/wowItems";
import type { GoalPlannerEdits } from "../../../hooks/useGoalPlannerChanges";
import PlainNote from "../shared/PlainNote";
import SectionCard from "../shared/SectionCard";
import RecipeGoalChip from "./RecipeGoalChip";
import RecipeGoalResult from "./RecipeGoalResult";

const NO_ENTRIES: readonly RecipeEntry[] = [];

interface RecipeGoalsSectionProps {
  book: RecipeBookState;
  chosen: readonly string[];
  edits: Pick<GoalPlannerEdits, "addRecipe" | "removeRecipe">;
}

/** "Recipes you want": the ones on the plan as chips, a search over every recipe, and what it finds (the first few) to add. A recipe list that failed to load says so here, with a retry. */
export default function RecipeGoalsSection({ book, chosen, edits }: RecipeGoalsSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [query, setQuery] = useState("");
  const [hasTyped, setHasTyped] = useState(false);
  const deferred = useDeferredValue(query);
  const entries = book.status === LOAD_STATUS.ready ? book.entries : NO_ENTRIES;
  const byKey = useMemo(() => new Map(entries.map((entry) => [entry.key, entry])), [entries]);
  const typed = deferred.trim() !== "";
  const matches = useMemo(
    () => (typed ? searchRecipes(entries, { query: deferred, profession: undefined, category: undefined }).slice(0, RECIPE_RESULT_LIMIT) : []),
    [entries, deferred, typed],
  );
  const isLoading = book.status === LOAD_STATUS.loading;
  const picked = chosen.flatMap((key) => byKey.get(key) ?? []);
  const notListed = book.status === LOAD_STATUS.ready ? chosen.length - picked.length : 0;
  useAnnouncement(hasTyped && typed && book.status === LOAD_STATUS.ready ? (matches.length ? GOAL_PLANNER_MESSAGES.recipeMatches(matches.length) : GOAL_PLANNER_TEXT.recipeNoMatch) : undefined, "polite", { delayMs: ITEM_COUNT_ANNOUNCE_DELAY_MS });

  function change(text: string) {
    setHasTyped(true);
    setQuery(text);
  }

  return (
    <View testID={GOAL_PLANNER_TEST_IDS.recipes}>
      <SectionCard title={GOAL_PLANNER_TEXT.recipesHeading}>
        {picked.length > 0 ? (
          <View style={{ gap: spacing.sm }}>
            {picked.map((entry) => (
              <RecipeGoalChip entry={entry} key={entry.key} onRemove={() => edits.removeRecipe(entry)} />
            ))}
          </View>
        ) : null}
        {notListed > 0 ? <PlainNote testID={GOAL_PLANNER_TEST_IDS.recipesNotListed} text={GOAL_PLANNER_MESSAGES.recipesNotListed(notListed)} /> : null}
        {book.status === LOAD_STATUS.error ? (
          <View testID={GOAL_PLANNER_TEST_IDS.recipeError}>
            <SectionError
              isRetrying={book.retrying}
              message={GOAL_PLANNER_TEXT.recipeLoadError}
              onRetry={book.retry}
              retryLabel={GOAL_PLANNER_MESSAGES.retry}
              retryingLabel={GOAL_PLANNER_MESSAGES.retrying}
            />
          </View>
        ) : null}
        <SearchField
          accessibilityLabel={GOAL_PLANNER_TEXT.recipeSearchLabel}
          accessibilityHint={isLoading ? GOAL_PLANNER_TEXT.recipesLoading : undefined}
          editable={book.status === LOAD_STATUS.ready}
          onChangeText={change}
          onClear={() => change("")}
          placeholder={isLoading ? GOAL_PLANNER_TEXT.recipesLoading : GOAL_PLANNER_TEXT.recipeSearchPlaceholder}
          value={query}
        />
        <View style={{ gap: spacing.xs }}>
          {matches.map(({ entry }) => (
            <RecipeGoalResult added={chosen.includes(entry.key)} entry={entry} key={entry.key} onAdd={() => edits.addRecipe(entry)} />
          ))}
          {typed && matches.length === 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GOAL_PLANNER_TEXT.recipeNoMatch}</Text> : null}
        </View>
      </SectionCard>
    </View>
  );
}
