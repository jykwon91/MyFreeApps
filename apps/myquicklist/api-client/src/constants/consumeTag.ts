import type { ConsumeTag } from "../types/entry/consume-tag";

export const CONSUME_TAG = {
  MOVIE: "movie",
  SHOW: "show",
  PODCAST: "podcast",
  OTHER: "other",
} as const satisfies Record<string, ConsumeTag>;

/** The tag picker's choices, in order. */
export const CONSUME_TAG_LABELS: Readonly<Record<ConsumeTag, string>> = {
  movie: "Movie",
  show: "Show",
  podcast: "Podcast",
  other: "Other",
};

export const CONSUME_TAG_ORDER: readonly ConsumeTag[] = [
  CONSUME_TAG.MOVIE,
  CONSUME_TAG.SHOW,
  CONSUME_TAG.PODCAST,
  CONSUME_TAG.OTHER,
];
