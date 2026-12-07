import { WRIT_SORT_CHOICES } from "@mygamingassistant/api-client/wow/data/professions/writs/writSortOptions";
import { WRIT_TIER_LABEL, WRIT_TIERS } from "@mygamingassistant/api-client/wow/data/professions/writs/writTiers";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { buildWritRows } from "@mygamingassistant/api-client/wow/lib/writs/buildWritRows";
import { filterWritRows } from "@mygamingassistant/api-client/wow/lib/writs/filterWritRows";
import { professionCountText } from "@mygamingassistant/api-client/wow/lib/professionTiers/professionCountText";
import { professionEmptyMessage } from "@mygamingassistant/api-client/wow/lib/professionTiers/professionEmptyMessage";
import { sortWritRows } from "@mygamingassistant/api-client/wow/lib/writs/sortWritRows";
import { locationOptions, tierCounts } from "@mygamingassistant/api-client/wow/lib/writs/writFacets";
import type { PriceFaction } from "@mygamingassistant/api-client/wow/types/priceFaction";
import type { WritFilters } from "@mygamingassistant/api-client/wow/types/writs/writFilters";
import type { WritRow } from "@mygamingassistant/api-client/wow/types/writs/writRow";
import type { WritSort } from "@mygamingassistant/api-client/wow/types/writs/writSort";
import type { WritsFile } from "@mygamingassistant/api-client/wow/types/writs/writsFile";
import { SearchField, useAnnouncement, useTheme } from "@platform/mobile";
import { useDeferredValue, useMemo, useState } from "react";
import { FlatList, Keyboard, View } from "react-native";
import { ITEM_COUNT_ANNOUNCE_DELAY_MS } from "../../../constants/wowItems";
import { WRITS_LIST_WINDOW, WRITS_MESSAGES, WRITS_NOTE, WRITS_TEST_ID, WRITS_TEST_IDS } from "../../../constants/wowWrits";
import { useHouseChoice } from "../../../hooks/useHouseChoice";
import { usePullToRefreshPrices } from "../../../hooks/usePullToRefreshPrices";
import { clearSearchLabel } from "../../../utils/clearSearchLabel";
import { hasKnownZone, phoneWritFilters, writFilterChips } from "../../../utils/phoneWritFilters";
import HouseSwitch from "../prices/HouseSwitch";
import PriceRefreshButton from "../prices/PriceRefreshButton";
import PriceStatusLine from "../prices/PriceStatusLine";
import ProfessionCount from "../professionTiers/ProfessionCount";
import ProfessionSortSheet from "../professionTiers/ProfessionSortSheet";
import TierChipRow from "../professionTiers/TierChipRow";
import AboutPageRow from "../shared/AboutPageRow";
import WowScreenFooter from "../shared/WowScreenFooter";
import WritCard from "./WritCard";
import WritFilterBar from "./WritFilterBar";
import WritFiltersSheet from "./WritFiltersSheet";
import WritListEmpty from "./WritListEmpty";

interface WritsViewProps {
  /** The writs and where they were handed in. */
  file: WritsFile;
  /** Every zone any writ was handed in at, plus "unknown": what a link's `?loc=` may name. */
  locations: readonly string[];
  house: PriceFaction;
  onHouseChange: (house: PriceFaction) => void;
  filters: WritFilters;
  sort: WritSort;
  onFilters: (patch: Partial<WritFilters>) => void;
  onSort: (sort: WritSort) => void;
  /** Takes off every filter in the route (tier, deals, location, and the link's search). */
  onClearFilters: () => void;
  /** The search words on the screen: a link's search only starts them off, and what is typed is never written back. */
  text: string;
  onTextChange: (text: string) => void;
}

/**
 * The house switch, its credit line and Refresh now, the tier switch, search, filters and sort, then every writ that matches.
 * The writs are bundled, so their cards show at once: while prices load only the price slots wait (and "Only deals", which
 * can't be answered without prices, shows the loading outline).
 */
export default function WritsView({ file, locations, house, onHouseChange, filters, sort, onFilters, onSort, onClearFilters, text, onTextChange }: WritsViewProps) {
  const { colors, spacing } = useTheme();
  const chooseHouse = useHouseChoice(onHouseChange);
  const { status, prices, server } = useAuctionPrices(house);
  const isLoading = status === LOAD_STATUS.loading;
  const [openSheet, setOpenSheet] = useState<"filters" | "sort" | null>(null);
  // The count is read out for what the reader changed, not when the screen opens.
  const [hasInteracted, setHasInteracted] = useState(false);

  const rows = useMemo<WritRow[]>(
    () => buildWritRows(file, (id) => prices?.byId.get(id)?.marketValue, house === "neutral" ? null : house),
    [file, prices, house],
  );
  // The field takes each letter at once; the cards follow when there's time.
  const searched = useDeferredValue(text);
  const deferred = useDeferredValue(filters);
  const applied = useMemo(() => phoneWritFilters({ ...deferred, query: searched }, locations), [deferred, searched, locations]);
  const visible = useMemo(() => sortWritRows(filterWritRows(rows, applied), sort), [rows, applied, sort]);
  const counts = useMemo(() => tierCounts(rows, applied), [rows, applied]);
  const zones = useMemo(() => (hasKnownZone(locations) ? locationOptions(rows, applied, locations) : []), [rows, applied, locations]);

  const current = phoneWritFilters(filters, locations);
  const chips = writFilterChips(filters, locations);
  const hasQuery = text.trim() !== "";
  const hasFilters = chips.length > 0 || filters.tier !== null;
  const clearLabel = clearSearchLabel(hasQuery, hasFilters);
  // "Only deals" can't be told apart from "no prices yet" until the prices are in.
  const isWaiting = isLoading && applied.dealsOnly;
  const count = isWaiting ? undefined : professionCountText(visible.length, rows.length);
  // A count that changes before the delay (the next letter, prices still loading) is never read.
  useAnnouncement(hasInteracted ? count : undefined, "polite", { delayMs: ITEM_COUNT_ANNOUNCE_DELAY_MS });

  const priceHouse = useMemo(() => ({ server, faction: house }), [server, house]);
  const { refreshControl } = usePullToRefreshPrices(priceHouse);

  function changeFilters(patch: Partial<WritFilters>) {
    setHasInteracted(true);
    onFilters(patch);
  }

  function changeText(next: string) {
    setHasInteracted(true);
    onTextChange(next);
  }

  function open(sheet: "filters" | "sort") {
    // Left up, the search field's keyboard comes back over the screen when the sheet closes (Android).
    Keyboard.dismiss();
    setOpenSheet(sheet);
  }

  /** Drops what the button names: the search words (the link's too), the filters and tier in use, or both. */
  function clearAll() {
    setHasInteracted(true);
    if (hasQuery) onTextChange("");
    onClearFilters();
  }

  function clearSearch() {
    changeText("");
    changeFilters({ query: "" });
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        ListEmptyComponent={
          <WritListEmpty clearLabel={clearLabel} isLoading={isWaiting} message={professionEmptyMessage(WRITS_MESSAGES.noun, searched.trim())} onClear={clearAll} />
        }
        ListFooterComponent={
          <View style={{ paddingTop: spacing.lg }}>
            <WowScreenFooter />
          </View>
        }
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
            <HouseSwitch onChange={chooseHouse} testID={WRITS_TEST_IDS.houseSwitch} value={house} />
            <PriceStatusLine faction={house} withoutPrices={WRITS_MESSAGES.withoutPrices} />
            <PriceRefreshButton house={priceHouse} key={house} />
            <View testID={WRITS_TEST_IDS.search}>
              <SearchField
                accessibilityLabel={WRITS_MESSAGES.searchLabel}
                onChangeText={changeText}
                onClear={clearSearch}
                placeholder={WRITS_MESSAGES.searchPlaceholder}
                value={text}
              />
            </View>
            {/* Edge to edge, like the Changes categories: the row slides under the screen's padding. */}
            <View style={{ marginHorizontal: -spacing.lg }}>
              <TierChipRow counts={isWaiting ? null : counts} labels={WRIT_TIER_LABEL} onChange={(tier) => changeFilters({ tier })} testID={WRITS_TEST_IDS.tiers} tiers={WRIT_TIERS} value={filters.tier} />
            </View>
            <WritFilterBar chips={chips} onChange={changeFilters} onOpenFilters={() => open("filters")} onOpenSort={() => open("sort")} sort={sort} />
            <ProfessionCount count={count} isPending={isWaiting} testID={WRITS_TEST_IDS.count} />
            <AboutPageRow paragraphs={WRITS_NOTE.paragraphs} title={WRITS_NOTE.title} />
          </View>
        }
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg }}
        data={isWaiting ? [] : visible}
        removeClippedSubviews
        {...WRITS_LIST_WINDOW}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(row) => String(row.writ.id)}
        refreshControl={refreshControl}
        renderItem={({ item }) => <WritCard isLoading={isLoading} row={item} />}
        style={{ backgroundColor: colors.background }}
        testID={WRITS_TEST_ID}
      />
      <WritFiltersSheet
        activeCount={chips.length}
        filters={current}
        isOpen={openSheet === "filters"}
        locations={zones}
        onChange={changeFilters}
        onClose={() => setOpenSheet(null)}
      />
      <ProfessionSortSheet choices={WRIT_SORT_CHOICES} current={sort} isOpen={openSheet === "sort"} onClose={() => setOpenSheet(null)} onSelect={onSort} />
    </View>
  );
}
