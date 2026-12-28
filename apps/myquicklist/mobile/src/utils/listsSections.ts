import { LIST_KIND } from "@myquicklist/api-client/constants/listKind";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { EntryListing } from "@myquicklist/api-client/types/entry/entry-listing";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { LIST_SECTION } from "../constants/listSection";
import type { ListingSection } from "../types/ListingSection";
import type { ListsListings } from "../types/ListsListings";

function visible(listing: EntryListing, hiddenIds: ReadonlySet<string>): readonly Entry[] {
  return (listing.entries ?? []).filter((entry) => !hiddenIds.has(entry.id));
}

/**
 * The Lists tab's sections: nothing until the lists load (the header says
 * why), a search's results, or the chosen list's open notes and, on a
 * checklist, its done notes after them.
 */
export function listsSections(
  isLoaded: boolean,
  query: string,
  selected: QuickList | undefined,
  listings: ListsListings,
  hiddenIds: ReadonlySet<string>,
): ListingSection[] {
  if (!isLoaded) return [];
  if (query !== "") return [{ key: LIST_SECTION.SEARCH, listing: listings.search, data: visible(listings.search, hiddenIds), isExpanded: true }];
  if (selected === undefined) return [];
  const open: ListingSection = { key: LIST_SECTION.OPEN, listing: listings.open, data: visible(listings.open, hiddenIds), isExpanded: true };
  if (selected.kind !== LIST_KIND.CHECKLIST) return [open];
  const done = listings.isDoneShown ? visible(listings.done, hiddenIds) : [];
  return [open, { key: LIST_SECTION.DONE, listing: listings.done, data: done, isExpanded: listings.isDoneShown }];
}
