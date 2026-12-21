import type { PublicStory } from "./publicStory";

/** What `usePinnedStory` hands the page for a `?r=` link. */
export interface PinnedStoryState {
  /** A story that isn't in the loaded pages, to show above them; null otherwise. */
  pinned: PublicStory | null;
  /** The story to bring into view and highlight; null when there's none, or it isn't on screen yet. */
  scrollTarget: string | null;
}
