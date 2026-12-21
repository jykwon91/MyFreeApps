import type { CurrentUser } from "@platform/core/types/user/current-user";

/** `/users/me` as MyJobHunter returns it: the shared fields plus whether this user may use AI features. */
export interface MjhCurrentUser extends CurrentUser {
  /** False means the server refuses AI actions for this user (private testing): hide their buttons. */
  ai_enabled?: boolean;
}
