import type { MergedStoryRedirect } from "./mergedStoryRedirect";
import type { PublicStory } from "./publicStory";

/** One story by id: the story itself, or where it was merged to. */
export type FeatureRequestLookup = PublicStory | MergedStoryRedirect;
