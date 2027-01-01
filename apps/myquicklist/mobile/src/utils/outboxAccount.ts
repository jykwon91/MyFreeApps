import { outboxAccountKey } from "@myquicklist/api-client/utils/outboxAccountKey";
import { session } from "../lib/session";

/** The signed-in account as the outbox keys its rows, or null when no one is signed in. */
export function outboxAccount(): string | null {
  const email = session.currentAccount();
  return email === null ? null : outboxAccountKey(email);
}

/** The same, for code only the signed-in screens run: no one signed in is a bug. */
export function signedInAccount(): string {
  const accountId = outboxAccount();
  if (accountId === null) throw new Error("The outbox needs a signed-in account");
  return accountId;
}
