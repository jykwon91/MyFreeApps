import type { CurrentUser } from "@platform/core/types/user/current-user";
import type { MjhCurrentUser } from "../types/user/mjh-current-user";

/**
 * False only once `/users/me` says this user may not use AI features (private testing). True while
 * loading or when the server doesn't say, so a button is never hidden by a slow request; the server
 * still refuses with 403 `ai_not_enabled` either way.
 */
export function isAiEnabled(user: CurrentUser | undefined): boolean {
  // The shared query types the base user; this app's /users/me adds `ai_enabled`.
  return (user as MjhCurrentUser | undefined)?.ai_enabled !== false;
}
