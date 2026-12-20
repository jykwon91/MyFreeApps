import { DROP_RECIPE_PROFESSIONS, DROP_RECIPES_TEXT } from "@mygamingassistant/api-client/wow/data/dropRecipes/dropRecipesConfig";
import { useCharacterReset } from "@mygamingassistant/api-client/wow/hooks/useCharacterReset";
import { useKnownDropRecipes } from "@mygamingassistant/api-client/wow/hooks/useKnownDropRecipes";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { emptyDropRecipesMessage } from "@mygamingassistant/api-client/wow/lib/dropRecipes/emptyDropRecipesMessage";
import { dropRecipeProfessions, selectDropRecipes } from "@mygamingassistant/api-client/wow/lib/dropRecipes/selectDropRecipes";
import type { DropRecipe } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipe";
import type { DropRecipeFilters } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipeFilters";
import { ListSeparator, useTheme } from "@platform/mobile";
import { useMemo, useState } from "react";
import { FlatList, Keyboard, Text, View } from "react-native";
import { DROP_RECIPES_COUNT_ANNOUNCE_DELAY_MS, DROP_RECIPES_MESSAGES, DROP_RECIPES_TEST_ID, DROP_RECIPES_TEST_IDS, dropRecipesNoteParagraphs } from "../../../constants/wowDropRecipes";
import { ITEMS_LIST_WINDOW } from "../../../constants/wowItems";
import { FILTER_MESSAGES } from "../../../constants/filters";
import { dropRecipeFilterBarChips } from "../../../utils/dropRecipeFilterBarChips";
import { useFilterCountAnnouncement } from "../checklists/useFilterCountAnnouncement";
import AboutPageRow from "../shared/AboutPageRow";
import ListEmptyWithClear from "../shared/ListEmptyWithClear";
import UseCharacterReset from "../shared/UseCharacterReset";
import WowScreenFooter from "../shared/WowScreenFooter";
import DropRecipeCard from "./DropRecipeCard";
import DropRecipeFilterBar from "./DropRecipeFilterBar";
import DropRecipeFiltersSheet from "./DropRecipeFiltersSheet";
import DropRecipeKnownNote from "./DropRecipeKnownNote";
import DropRecipeProfessionRow from "./DropRecipeProfessionRow";

interface DropRecipesListProps {
  recipes: readonly DropRecipe[];
  filters: DropRecipeFilters;
  onFilters: (patch: Partial<DropRecipeFilters>) => void;
}

/**
 * The loaded screen, a windowed list. Above the cards: the About row, the character note, what the selected character knows,
 * the profession and order, the filters, and a count. The recipes the selected character knows are marked, never hidden.
 */
export default function DropRecipesList({ recipes, filters, onFilters }: DropRecipesListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [{ faction, characterSlug }] = usePlayerSettings();
  const characterDefault = useCharacterReset();
  const known = useKnownDropRecipes(characterSlug, filters.profession);
  const icons = useWowIconFile();
  const iconFile = icons.status === "ready" ? icons.data : null;
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  // The count is read out for what the reader changed, not when the screen opens or the sheet does.
  const [hasInteracted, setHasInteracted] = useState(false);

  const shown = useMemo(() => selectDropRecipes(recipes, filters), [recipes, filters]);
  const professions = useMemo(() => dropRecipeProfessions(recipes, DROP_RECIPE_PROFESSIONS), [recipes]);
  const knownSpells = known.kind === "ready" ? known.mine.knownSpells : null;
  const knownCount = knownSpells ? shown.filter((recipe) => knownSpells.has(recipe.spell)).length : 0;
  // What the rows draw from besides their recipe: a change here redraws them.
  const rowState = useMemo(() => ({ faction, iconFile, knownSpells }), [faction, iconFile, knownSpells]);
  const hasFilters = dropRecipeFilterBarChips(filters).length > 0;
  const count =
    known.kind === "ready" && knownCount > 0 ? DROP_RECIPES_TEXT.countKnown(shown.length, knownCount, known.mine.characterName) : DROP_RECIPES_TEXT.count(shown.length);
  useFilterCountAnnouncement(JSON.stringify([filters.profession, filters.source, filters.trade, filters.sort]), count, DROP_RECIPES_COUNT_ANNOUNCE_DELAY_MS, hasInteracted);

  function change(patch: Partial<DropRecipeFilters>) {
    setHasInteracted(true);
    onFilters(patch);
  }

  function openFilters() {
    Keyboard.dismiss();
    setIsFiltersOpen(true);
  }

  return (
    <>
      <FlatList
        ItemSeparatorComponent={ListSeparator}
        ListEmptyComponent={
          <ListEmptyWithClear
            clearLabel={hasFilters ? FILTER_MESSAGES.clearFilters : null}
            message={emptyDropRecipesMessage(recipes, filters)}
            onClear={() => change({ source: null, trade: null })}
          />
        }
        ListFooterComponent={
          <View style={{ paddingTop: spacing.lg }}>
            <WowScreenFooter />
          </View>
        }
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
            <AboutPageRow paragraphs={dropRecipesNoteParagraphs()} title={DROP_RECIPES_MESSAGES.aboutTitle} />
            <UseCharacterReset state={characterDefault} />
            <DropRecipeKnownNote profession={filters.profession} state={known} />
            <DropRecipeProfessionRow filters={filters} icons={iconFile} onChange={change} professions={professions} />
            <DropRecipeFilterBar filters={filters} onChange={change} onOpenFilters={openFilters} />
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={DROP_RECIPES_TEST_IDS.count}>
              {count}
            </Text>
          </View>
        }
        contentContainerStyle={{ padding: spacing.lg }}
        data={shown}
        extraData={rowState}
        removeClippedSubviews
        {...ITEMS_LIST_WINDOW}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(recipe) => recipe.key}
        renderItem={({ item }) => <DropRecipeCard faction={faction} icons={iconFile} isKnown={knownSpells?.has(item.spell) ?? false} recipe={item} />}
        style={{ backgroundColor: colors.background }}
        testID={DROP_RECIPES_TEST_ID}
      />
      <DropRecipeFiltersSheet filters={filters} isOpen={isFiltersOpen} onChange={change} onClose={() => setIsFiltersOpen(false)} />
    </>
  );
}
