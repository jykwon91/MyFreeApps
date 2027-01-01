import { GMAIL_CONNECT_MESSAGES } from "../../constants/gmailConnect";
import { useHasAiPermission } from "../aiPermission/useHasAiPermission";

/** What a Gmail connect button does when pressed: without Claude's permission it asks for it first. */
export function useGmailConnectHint(): string {
  const isAllowed = useHasAiPermission();
  return isAllowed ? GMAIL_CONNECT_MESSAGES.opensGoogle : GMAIL_CONNECT_MESSAGES.asksPermissionFirst;
}
