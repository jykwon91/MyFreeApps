import type { PlaidLinkPlatform } from "@mybookkeeper/api-client/types/plaid/plaid-link-platform";
import { Platform } from "react-native";

/** Tells the server which phone Link runs on, which decides how an OAuth bank comes back. */
export function plaidLinkPlatform(): PlaidLinkPlatform {
  return Platform.OS === "android" ? "android" : "ios";
}
