import { CONSUME_TAG_ORDER } from "@myquicklist/api-client/constants/consumeTag";
import type { ConsumeTag } from "@myquicklist/api-client/types/entry/consume-tag";

function isConsumeTag(value: string): value is ConsumeTag {
  return (CONSUME_TAG_ORDER as readonly string[]).includes(value);
}

/** A tag picker value back to a tag; anything else ("none") is no tag. */
export function toConsumeTag(value: string): ConsumeTag | null {
  return isConsumeTag(value) ? value : null;
}
