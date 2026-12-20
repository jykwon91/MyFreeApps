import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import type { DropRecipeFilters } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipeFilters";
import type { DropRecipesState } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipesState";
import { SectionError, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { DROP_RECIPES_MESSAGES, DROP_RECIPES_TEST_ID, dropRecipesNoteParagraphs } from "../../../constants/wowDropRecipes";
import AboutPageRow from "../shared/AboutPageRow";
import WowScreenScroll from "../shared/WowScreenScroll";
import DropRecipesList from "./DropRecipesList";
import DropRecipesSkeleton from "./DropRecipesSkeleton";

interface DropRecipesViewProps {
  state: DropRecipesState;
  filters: DropRecipeFilters;
  onFilters: (patch: Partial<DropRecipeFilters>) => void;
}

/**
 * Loaded: the windowed list, which carries the About row itself. Until then the About row (bundled words, so always in view) with a
 * loading outline, or a retry in place.
 */
export default function DropRecipesView({ state, filters, onFilters }: DropRecipesViewProps) {
  const { spacing } = useTheme();
  if (state.status === LOAD_STATUS.ready) return <DropRecipesList filters={filters} onFilters={onFilters} recipes={state.recipes} />;
  return (
    <WowScreenScroll testID={DROP_RECIPES_TEST_ID}>
      <View style={{ gap: spacing.md }}>
        <AboutPageRow paragraphs={dropRecipesNoteParagraphs()} title={DROP_RECIPES_MESSAGES.aboutTitle} />
        {state.status === LOAD_STATUS.error ? (
          <SectionError
            isRetrying={state.retrying}
            message={DROP_RECIPES_MESSAGES.loadError}
            onRetry={state.retry}
            retryLabel={DROP_RECIPES_MESSAGES.retry}
            retryingLabel={DROP_RECIPES_MESSAGES.retrying}
          />
        ) : (
          <DropRecipesSkeleton />
        )}
      </View>
    </WowScreenScroll>
  );
}
