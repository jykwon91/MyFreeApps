import { CRATE_SORT_CHOICES } from "@mygamingassistant/api-client/wow/data/professions/crates/crateSortOptions";
import { CRATE_TIER_LABEL, CRATE_TIERS } from "@mygamingassistant/api-client/wow/data/professions/crates/crateTiers";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { buildCrateRows } from "@mygamingassistant/api-client/wow/lib/crates/buildCrateRows";
import { crateTierCounts } from "@mygamingassistant/api-client/wow/lib/crates/crateFacets";
import { filterCrateRows } from "@mygamingassistant/api-client/wow/lib/crates/filterCrateRows";
import { sortCrateRows } from "@mygamingassistant/api-client/wow/lib/crates/sortCrateRows";
import { professionCountText } from "@mygamingassistant/api-client/wow/lib/professionTiers/professionCountText";
import { professionEmptyMessage } from "@mygamingassistant/api-client/wow/lib/professionTiers/professionEmptyMessage";
import type { CrateFilters } from "@mygamingassistant/api-client/wow/types/crates/crateFilters";
import type { CrateSort } from "@mygamingassistant/api-client/wow/types/crates/crateSort";
import type { CratesFile } from "@mygamingassistant/api-client/wow/types/crates/cratesFile";
import type { PriceFaction } from "@mygamingassistant/api-client/wow/types/priceFaction";
import { SearchField, useAnnouncement, useTheme } from "@platform/mobile";
import { useDeferredValue, useMemo, useState } from "react";
import { Keyboard, View } from "react-native";
import { ITEM_COUNT_ANNOUNCE_DELAY_MS } from "../../../constants/wowItems";
import { CRATES_MESSAGES, CRATES_NOTE, CRATES_TEST_ID, CRATES_TEST_IDS } from "../../../constants/wowCrates";
import { useHouseChoice } from "../../../hooks/useHouseChoice";
import { usePullToRefreshPrices } from "../../../hooks/usePullToRefreshPrices";
import { clearSearchLabel } from "../../../utils/clearSearchLabel";
import HouseSwitch from "../prices/HouseSwitch";
import PriceRefreshButton from "../prices/PriceRefreshButton";
import PriceStatusLine from "../prices/PriceStatusLine";
import ProfessionCount from "../professionTiers/ProfessionCount";
import ProfessionSortSheet from "../professionTiers/ProfessionSortSheet";
import TierChipRow from "../professionTiers/TierChipRow";
import AboutPageRow from "../shared/AboutPageRow";
import ListEmptyWithClear from "../shared/ListEmptyWithClear";
import WowScreenScroll from "../shared/WowScreenScroll";
import CrateCard from "./CrateCard";
import CrateFilterBar from "./CrateFilterBar";

interface CratesViewProps {
  /** The crates and their bundles. */
  file: CratesFile;
  house: PriceFaction;
  onHouseChange: (house: PriceFaction) => void;
  filters: CrateFilters;
  sort: CrateSort;
  onFilters: (patch: Partial<CrateFilters>) => void;
  onSort: (sort: CrateSort) => void;
  /** Takes off every filter in the route (the tier, and the link's search). */
  onClearFilters: () => void;
  /** The search words on the screen: a link's search only starts them off, and what is typed is never written back. */
  text: string;
  onTextChange: (text: string) => void;
}

/**
 * The house switch, its credit line and Refresh now, the tier switch, search and sort, then every crate that matches. The crates
 * are bundled, so their cards show at once; while prices load only the price slots wait.
 */
export default function CratesView({ file, house, onHouseChange, filters, sort, onFilters, onSort, onClearFilters, text, onTextChange }: CratesViewProps) {
  const { spacing } = useTheme();
  const chooseHouse = useHouseChoice(onHouseChange);
  const { status, prices, server } = useAuctionPrices(house);
  const isLoading = status === LOAD_STATUS.loading;
  const [isSortOpen, setIsSortOpen] = useState(false);
  // The count is read out for what the reader changed, not when the screen opens.
  const [hasInteracted, setHasInteracted] = useState(false);

  const rows = useMemo(() => buildCrateRows(file, (id) => prices?.byId.get(id)?.marketValue), [file, prices]);
  // The field takes each letter at once; the cards follow when there's time.
  const searched = useDeferredValue(text);
  const deferred = useDeferredValue(filters);
  const applied = useMemo(() => ({ ...deferred, query: searched }), [deferred, searched]);
  // Once the prices are in or failed, a crate with no known price in any row says "No price" once.
  const hasPrices = useMemo(() => rows.some((row) => row.cratePrice !== null || row.cheapest !== null), [rows]);
  const visible = useMemo(() => sortCrateRows(filterCrateRows(rows, applied), sort), [rows, applied, sort]);
  const counts = useMemo(() => crateTierCounts(rows, applied), [rows, applied]);

  const hasQuery = text.trim() !== "";
  const clearLabel = clearSearchLabel(hasQuery, filters.tier !== null);
  const count = professionCountText(visible.length, rows.length);
  // A count that changes before the delay (the next letter) is never read.
  useAnnouncement(hasInteracted ? count : undefined, "polite", { delayMs: ITEM_COUNT_ANNOUNCE_DELAY_MS });

  const priceHouse = useMemo(() => ({ server, faction: house }), [server, house]);
  const { refreshControl } = usePullToRefreshPrices(priceHouse);

  function changeFilters(patch: Partial<CrateFilters>) {
    setHasInteracted(true);
    onFilters(patch);
  }

  function changeText(next: string) {
    setHasInteracted(true);
    onTextChange(next);
  }

  function openSort() {
    // Left up, the search field's keyboard comes back over the screen when the sheet closes (Android).
    Keyboard.dismiss();
    setIsSortOpen(true);
  }

  /** Drops what the button names: the search words (the link's too), the tier, or both. */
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
    <>
      <WowScreenScroll refreshControl={refreshControl} testID={CRATES_TEST_ID}>
        <View style={{ gap: spacing.md }}>
          <HouseSwitch onChange={chooseHouse} testID={CRATES_TEST_IDS.houseSwitch} value={house} />
          <PriceStatusLine faction={house} withoutPrices={CRATES_MESSAGES.withoutPrices} />
          <PriceRefreshButton house={priceHouse} key={house} />
          <View testID={CRATES_TEST_IDS.search}>
            <SearchField
              accessibilityLabel={CRATES_MESSAGES.searchLabel}
              onChangeText={changeText}
              onClear={clearSearch}
              placeholder={CRATES_MESSAGES.searchPlaceholder}
              value={text}
            />
          </View>
          {/* Edge to edge, like the Writs tiers: the row slides under the screen's padding. */}
          <View style={{ marginHorizontal: -spacing.lg }}>
            <TierChipRow counts={counts} labels={CRATE_TIER_LABEL} onChange={(tier) => changeFilters({ tier })} testID={CRATES_TEST_IDS.tiers} tiers={CRATE_TIERS} value={filters.tier} />
          </View>
          <CrateFilterBar onOpenSort={openSort} sort={sort} />
          <ProfessionCount count={count} isPending={false} testID={CRATES_TEST_IDS.count} />
          <AboutPageRow paragraphs={CRATES_NOTE.paragraphs} title={CRATES_NOTE.title} />
        </View>
        {visible.length > 0 ? (
          visible.map((row) => <CrateCard hasPrices={hasPrices} isLoading={isLoading} key={row.crate.id} row={row} />)
        ) : (
          <ListEmptyWithClear clearLabel={clearLabel} message={professionEmptyMessage(CRATES_MESSAGES.noun, searched.trim())} onClear={clearAll} />
        )}
      </WowScreenScroll>
      <ProfessionSortSheet choices={CRATE_SORT_CHOICES} current={sort} isOpen={isSortOpen} onClose={() => setIsSortOpen(false)} onSelect={onSort} />
    </>
  );
}
