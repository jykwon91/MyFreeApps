/** What a screen gives useEntryListing: how it speaks, and whether it is on screen. */
export interface EntryListingOptions {
  /** Says a sort result aloud (the page's live region, a screen-reader announcement). */
  announce: (text: string) => void;
  /** Whether the listing is on screen, so polling runs (tab showing; screen focused and app active). */
  isActive: boolean;
}
