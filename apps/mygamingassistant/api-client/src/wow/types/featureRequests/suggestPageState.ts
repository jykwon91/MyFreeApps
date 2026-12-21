import type { BoardFilters } from "./boardFilters";
import type { FeatureBoardState } from "./featureBoardState";
import type { MeTooState } from "./meTooState";
import type { MyIdeasState } from "./myIdeasState";
import type { AboutYouState } from "./aboutYouState";
import type { PublicStory } from "./publicStory";
import type { SuggestionSubmitState } from "./suggestionSubmitState";
import type { UpdateBoardFilters } from "./updateBoardFilters";

/** Everything the "Suggest a feature" page is drawn from (`hooks/featureRequests/useSuggestPage.ts`). */
export interface SuggestPageState {
  filters: BoardFilters;
  updateFilters: UpdateBoardFilters;
  board: FeatureBoardState;
  myIdeas: MyIdeasState;
  submit: SuggestionSubmitState;
  aboutYou: AboutYouState;
  meToo: MeTooState;
  /** A `?r=` story that isn't in the loaded pages, shown above them. */
  pinned: PublicStory | null;
  /** The story to bring into view and highlight, once it is on screen. */
  scrollTarget: string | null;
  /** "View on board": highlight a story. */
  highlightStory: (storyId: string) => void;
  /** Back to the default status and every area. */
  clearFilters: () => void;
}
