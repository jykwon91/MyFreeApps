import { useIsAuthenticated } from "@platform/ui";
import { useGetCurrentUserQuery } from "@platform/ui/store/userApi";
import type { MjhCurrentUser } from "@myjobhunter/api-client/types/user/mjh-current-user";

/**
 * False only once `/users/me` says this user may not use AI features (private testing). True while
 * loading or when the server doesn't say, so a button is never hidden by a slow request; the server
 * still refuses with 403 `ai_not_enabled` either way.
 */
export function useAiEnabled(): boolean {
  const isAuthenticated = useIsAuthenticated();
  const { data } = useGetCurrentUserQuery(undefined, { skip: !isAuthenticated });
  // The shared query types the base user; this app's /users/me adds `ai_enabled`.
  return (data as MjhCurrentUser | undefined)?.ai_enabled !== false;
}
