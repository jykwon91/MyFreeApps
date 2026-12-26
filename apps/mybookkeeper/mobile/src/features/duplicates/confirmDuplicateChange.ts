import { DUPLICATES_MESSAGES as MESSAGES } from "../../constants/duplicates";
import { askChoice } from "@platform/mobile";

/** Merging and keeping one delete a record for good, so the person says yes first. */
export function confirmDuplicateChange(kind: "merge" | "keep"): Promise<boolean> {
  const title = kind === "merge" ? MESSAGES.confirmMergeTitle : MESSAGES.confirmKeepTitle;
  const body = kind === "merge" ? MESSAGES.confirmMergeBody : MESSAGES.confirmKeepBody;
  const confirm = kind === "merge" ? MESSAGES.merge : MESSAGES.keepOnly;
  return new Promise((resolve) => {
    askChoice(
      title,
      body,
      [
        { text: MESSAGES.cancel, style: "cancel", onPress: () => resolve(false) },
        { text: confirm, style: "destructive", onPress: () => resolve(true) },
      ],
    );
  });
}
