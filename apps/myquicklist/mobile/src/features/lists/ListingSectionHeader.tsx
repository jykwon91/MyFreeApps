import { StaleDataBanner } from "@platform/mobile";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { View } from "react-native";
import { LIST_SECTION } from "../../constants/listSection";
import { TEST_IDS } from "../../constants/testIds";
import type { ListingSection } from "../../types/ListingSection";
import type { ListsListings } from "../../types/ListsListings";
import { showsDoneToggle } from "../../utils/showsDoneToggle";
import ShowDoneToggle from "./ShowDoneToggle";

interface ListingSectionHeaderProps {
  section: ListingSection;
  list: QuickList | undefined;
  listings: ListsListings;
}

/** Above a section's rows: the done notes' "Show done" toggle, and a note when its last refresh failed. */
export default function ListingSectionHeader({ section, list, listings }: ListingSectionHeaderProps) {
  const isStale = section.isExpanded && section.listing.isError && section.listing.entries !== undefined;
  const banner = <StaleDataBanner isShown={isStale} message={LISTS_COPY.staleNotes} variant="note" />;
  if (section.key !== LIST_SECTION.DONE) return banner;
  return (
    <View testID={TEST_IDS.doneEntries}>
      {list !== undefined && showsDoneToggle(list, listings) ? <ShowDoneToggle isShown={listings.isDoneShown} onToggle={listings.toggleDone} /> : null}
      {banner}
    </View>
  );
}
