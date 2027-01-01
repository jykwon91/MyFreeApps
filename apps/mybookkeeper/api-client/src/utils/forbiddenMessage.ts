import { isDemoRefusal } from "./isDemoRefusal";

/** The wording for a 403: the demo workspace's own refusal says so, any other 403 means the signed-in member only has view access. */
export function forbiddenMessage(error: unknown, wording: { demo: string; viewOnly: string }): string {
  return isDemoRefusal(error) ? wording.demo : wording.viewOnly;
}
