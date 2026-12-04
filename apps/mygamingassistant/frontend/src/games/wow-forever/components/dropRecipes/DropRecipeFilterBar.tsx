import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import {
  DROP_RECIPE_SORT_LABELS,
  DROP_RECIPE_SOURCE_LABELS,
  DROP_RECIPE_SOURCES,
  DROP_RECIPE_TRADE_LABELS,
  DROP_RECIPE_TRADES,
  DROP_RECIPES_TEXT,
} from "@mygamingassistant/api-client/wow/data/dropRecipes/dropRecipesConfig";
import { RECIPE_PROFESSION_LABELS } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { professionIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { DropRecipeFilters } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipeFilters";
import { DROP_RECIPE_SORT, type DropRecipeSort } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipeSort";
import type { DropRecipeSource } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipeSource";
import type { DropRecipeTrade } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipeTrade";
import type { SegmentedOption } from "@mygamingassistant/api-client/wow/types/segmentedOption";

const ALL_SOURCES = "all";
type SourceChoice = DropRecipeSource | typeof ALL_SOURCES;

const SOURCE_OPTIONS: readonly SegmentedOption<SourceChoice>[] = [
  { id: ALL_SOURCES, label: DROP_RECIPES_TEXT.allSources },
  ...DROP_RECIPE_SOURCES.map((s) => ({ id: s, label: DROP_RECIPE_SOURCE_LABELS[s] })),
];

const ALL_TRADES = "all";
type TradeChoice = DropRecipeTrade | typeof ALL_TRADES;

const TRADE_OPTIONS: readonly SegmentedOption<TradeChoice>[] = [
  { id: ALL_TRADES, label: DROP_RECIPES_TEXT.allTrades },
  ...DROP_RECIPE_TRADES.map((t) => ({ id: t, label: DROP_RECIPE_TRADE_LABELS[t] })),
];

const SORT_OPTIONS: readonly SegmentedOption<DropRecipeSort>[] = Object.values(DROP_RECIPE_SORT).map((s) => ({ id: s, label: DROP_RECIPE_SORT_LABELS[s] }));

interface DropRecipeFilterBarProps {
  /** The professions that have any drop-only recipe. */
  professions: readonly CraftingProfession[];
  filters: DropRecipeFilters;
  onChange: (next: DropRecipeFilters) => void;
}

/** Profession (with in-game icons), where it drops, whether you can buy it, and the order. */
export default function DropRecipeFilterBar({ professions, filters, onChange }: DropRecipeFilterBarProps) {
  const professionOptions = professions.map((p) => ({ id: p, label: RECIPE_PROFESSION_LABELS[p], icon: professionIcon(p) }));
  return (
    <div className="space-y-3" data-testid="drop-recipe-filters">
      <div className="space-y-1">
        <p className="text-sm font-medium" aria-hidden="true">
          {DROP_RECIPES_TEXT.professionLabel}
        </p>
        <SegmentedToggle<CraftingProfession>
          label={DROP_RECIPES_TEXT.professionLabel}
          options={professionOptions}
          value={filters.profession}
          onChange={(profession) => onChange({ ...filters, profession })}
          className="grid w-full grid-cols-3 sm:grid-cols-4"
          compact
        />
      </div>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="space-y-1">
          <p className="text-sm font-medium" aria-hidden="true">
            {DROP_RECIPES_TEXT.sourceLabel}
          </p>
          <SegmentedToggle<SourceChoice>
            label={DROP_RECIPES_TEXT.sourceLabel}
            options={SOURCE_OPTIONS}
            value={filters.source ?? ALL_SOURCES}
            onChange={(next) => onChange({ ...filters, source: next === ALL_SOURCES ? null : next })}
            className="flex-wrap"
          />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium" aria-hidden="true">
            {DROP_RECIPES_TEXT.tradeLabel}
          </p>
          <SegmentedToggle<TradeChoice>
            label={DROP_RECIPES_TEXT.tradeLabel}
            options={TRADE_OPTIONS}
            value={filters.trade ?? ALL_TRADES}
            onChange={(next) => onChange({ ...filters, trade: next === ALL_TRADES ? null : next })}
            className="flex-wrap"
          />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium" aria-hidden="true">
            {DROP_RECIPES_TEXT.sortLabel}
          </p>
          <SegmentedToggle<DropRecipeSort>
            label={DROP_RECIPES_TEXT.sortLabel}
            options={SORT_OPTIONS}
            value={filters.sort}
            onChange={(sort) => onChange({ ...filters, sort })}
          />
        </div>
      </div>
    </div>
  );
}
