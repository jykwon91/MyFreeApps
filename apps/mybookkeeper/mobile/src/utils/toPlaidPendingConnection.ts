import type { PlaidPendingConnection } from "@mybookkeeper/api-client/types/plaid/plaid-pending-connection";
import type { LinkSuccess } from "react-native-plaid-link-sdk";

/** The SDK's native side sends these as strings, "" for none, though its types call the subtype an object. */
function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

/** What Plaid's phone SDK returned, in the shape the website keeps too, before the person says what each account is. */
export function toPlaidPendingConnection(success: LinkSuccess): PlaidPendingConnection {
  const { institution, accounts } = success.metadata;
  return {
    publicToken: success.publicToken,
    institutionId: textOrNull(institution?.id),
    institutionName: textOrNull(institution?.name),
    accounts: accounts.map((account) => ({
      id: account.id,
      name: account.name ?? "",
      mask: textOrNull(account.mask),
      type: account.type,
      subtype: textOrNull(account.subtype),
    })),
  };
}
