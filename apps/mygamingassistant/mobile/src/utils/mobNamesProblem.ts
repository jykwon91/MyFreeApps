import { MACRO_MESSAGES } from "../constants/wowMacros";

/** What of the mob names typed didn't make it into the tag macro; nothing when they all did. */
export function mobNamesProblem(hasExtra: boolean, hasCut: boolean): string | undefined {
  const problems = [hasExtra ? MACRO_MESSAGES.extraMobs : null, hasCut ? MACRO_MESSAGES.cutMob : null].filter(Boolean);
  return problems.length > 0 ? problems.join(" ") : undefined;
}
