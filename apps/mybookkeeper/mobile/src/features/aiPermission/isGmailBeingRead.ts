import type { Integration } from "@mybookkeeper/api-client/types/integration/integration";

/** True while Gmail is connected with a working sign-in, which is when it is read every day. */
export function isGmailBeingRead(integrations: readonly Integration[] | undefined): boolean {
  return integrations?.some((integration) => integration.provider === "gmail" && integration.connected && !integration.needs_reauth) ?? false;
}
