import { SUGGEST_COPY } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestCopy";
import type { PublicStoryStatus } from "@mygamingassistant/api-client/wow/types/featureRequests/publicStoryStatus";
import type { ChipTone } from "@platform/mobile";
import { RETRY_MESSAGES } from "./retry";

export { SUGGEST_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/featureRequests/featureRequestBoard";
export const SUGGEST_TITLE = SUGGEST_COPY.title;

export const SUGGEST_TEST_ID = "wow-suggest";
export const SUGGEST_TEST_IDS = {
  intro: "wow-suggest-intro",
  card: "wow-suggest-card",
  idea: "wow-suggest-idea",
  aboutYou: "wow-suggest-about-you",
  aboutYouToggle: "wow-suggest-about-you-toggle",
  problem: "wow-suggest-problem",
  progress: "wow-suggest-progress",
  send: "wow-suggest-send",
  clarifyAnswer: "wow-suggest-clarify-answer",
  pending: "wow-suggest-pending",
  board: "wow-suggest-board",
  boardCount: "wow-suggest-board-count",
  filters: "wow-suggest-filters",
  story: "wow-suggest-story",
  storyChips: "wow-suggest-story-chips",
  storyDetails: "wow-suggest-story-details",
  votes: "wow-suggest-votes",
  meToo: "wow-suggest-me-too",
  empty: "wow-suggest-empty",
  skeletonFilters: "wow-suggest-skeleton-filters",
  skeletonCard: "wow-suggest-skeleton-card",
} as const;

export const SUGGEST_MESSAGES = {
  ...RETRY_MESSAGES,
  statusChip: (status: string) => `Status: ${status}`,
  areaChip: (area: string) => `Area: ${area}`,
} as const;

/** The empty choice's value in a picker, which has no "nothing" value of its own. */
export const NO_CHOICE = "";

/** A story's status chip, coloured as well as worded. */
export const STORY_STATUS_TONE: Readonly<Record<PublicStoryStatus, ChipTone>> = {
  open: "info",
  planned: "accent",
  in_progress: "warning",
  shipped: "success",
  not_planned: "neutral",
};

/** Lines a card shows before "Show more": the title and the story. */
export const STORY_TITLE_LINES = 2;
export const STORY_SENTENCE_LINES = 3;

/** The highlighted card's outline. */
export const HIGHLIGHT_BORDER_WIDTH = 2;

/** The board's status and area pickers, each with a label above (the skeleton draws them the same). */
export const LABELLED_FIELDS = 2;

/** The clarifying question's left rule. */
export const QUESTION_RULE_WIDTH = 4;
