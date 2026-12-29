import { session } from "../lib/session";

/** The account signed in now. Only the signed-in screens save notes, so none is a bug. */
export function signedInAccount(): string {
  const accountId = session.currentAccount();
  if (accountId === null) throw new Error("The outbox needs a signed-in account");
  return accountId;
}
