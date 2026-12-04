import type { LibraryBook } from "./libraryBook";
import type { LibraryCard } from "./libraryCard";
import type { LibraryQuest } from "./libraryQuest";

/** The library page's decoded data. */
export interface LibraryData {
  books: LibraryBook[];
  cards: LibraryCard[];
  quests: LibraryQuest[];
}
