import type { ChipOption } from "@mygamingassistant/api-client/types/chipOption";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";
import type { SpellbookFilterResult } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookFilterResult";
import type { SpellbookFilters } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookFilters";
import type { SpellbookTab } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookTab";
import { EVERY_TAB_VALUE, SPELLBOOK_FILTER_KIND, SPELLBOOK_MESSAGES } from "../constants/wowSpellbook";
import type { SpellbookFilterChip } from "../types/SpellbookFilterChip";

/** "All tabs" then each spell tab, with how many spells each would show. */
export function spellTabOptions(tabs: readonly SpellbookTab[], result: SpellbookFilterResult): ChipOption[] {
  return [
    { value: EVERY_TAB_VALUE, label: SPELLBOOK_MESSAGES.tabOption(SPELLBOOK_COPY.allTabs, result.allTabsCount) },
    ...tabs.map((tab) => ({ value: String(tab.id), label: SPELLBOOK_MESSAGES.tabOption(tab.name, result.tabCounts.get(tab.id) ?? 0) })),
  ];
}

/** The sheet's filters that are on. */
export function spellbookFilterChips({ differentOnly, level }: SpellbookFilters, tab: SpellbookTab | null): SpellbookFilterChip[] {
  const chips: SpellbookFilterChip[] = [];
  if (tab) chips.push({ kind: SPELLBOOK_FILTER_KIND.tab, value: String(tab.id), label: tab.name });
  if (differentOnly) chips.push({ kind: SPELLBOOK_FILTER_KIND.different, value: SPELLBOOK_FILTER_KIND.different, label: SPELLBOOK_COPY.differentOnly });
  if (level !== null) chips.push({ kind: SPELLBOOK_FILTER_KIND.level, value: String(level), label: SPELLBOOK_MESSAGES.levelChip(level) });
  return chips;
}

/** What turns a chip's filter off. */
export function withoutSpellbookFilter(kind: SpellbookFilterChip["kind"]): Partial<SpellbookFilters> {
  if (kind === SPELLBOOK_FILTER_KIND.tab) return { tab: null };
  if (kind === SPELLBOOK_FILTER_KIND.different) return { differentOnly: false };
  return { level: null };
}
