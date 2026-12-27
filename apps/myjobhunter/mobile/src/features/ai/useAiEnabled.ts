import { isAiEnabled } from "@myjobhunter/api-client/utils/isAiEnabled";
import { useGetCurrentUserQuery } from "@platform/core/store/userApi";

/**
 * False only once `/users/me` says this user may not use AI features (private testing). True while
 * loading or when the server doesn't say, so a button is never hidden by a slow request; the server
 * still refuses with 403 `ai_not_enabled` either way.
 */
export function useAiEnabled(): boolean {
  const { data: user } = useGetCurrentUserQuery();
  return isAiEnabled(user);
}
