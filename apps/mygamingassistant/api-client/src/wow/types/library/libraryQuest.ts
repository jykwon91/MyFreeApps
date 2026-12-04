import type { LibraryRewardItem } from "./libraryRewardItem";

/** A quest whose title names the Library, as the Forever server sent it to our client. */
export interface LibraryQuest {
  id: number;
  title: string;
  level: number;
  minLevel: number;
  /** Items the quest always gives. */
  rewards: LibraryRewardItem[];
  /** Items you choose one of. */
  choices: LibraryRewardItem[];
  /** The day our client was sent it (the "Seen in game" date). */
  seenOn: string;
}
