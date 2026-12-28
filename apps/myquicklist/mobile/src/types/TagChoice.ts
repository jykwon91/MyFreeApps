import type { ConsumeTag } from "@myquicklist/api-client/types/entry/consume-tag";
import type { NO_TAG_VALUE } from "../constants/tagSheet";

/** One row of the tag sheet: a tag, or none. */
export type TagChoice = ConsumeTag | typeof NO_TAG_VALUE;
