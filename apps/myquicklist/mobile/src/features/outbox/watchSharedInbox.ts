import { outboxAccountKey } from "@myquicklist/api-client/utils/outboxAccountKey";
import { onAccountLeft, reportClientError, type MobileSession } from "@platform/mobile";
import { randomUUID } from "expo-crypto";
import { SHARED_INBOX_ERROR } from "../../constants/sharedInbox";
import { errorName } from "../../utils/errorName";
import { clearSharedInbox, ensureSharedInboxOwner } from "./importSharedInbox";
import { openSharedInbox } from "./sharedInbox";

function report(code: string, error: unknown): void {
  reportClientError({ description: "Couldn't set up or clear the notes shared to this phone", code: `${code}:${errorName(error)}` });
}

/**
 * Keeps the drop box in step with the signed-in account, whatever else is open. A sign-in makes the account's owner
 * id at once, so the Share extension can write before any note has been imported. An account leaving (signing out,
 * another account signing in, deleting the account) clears the drop box and its owner id: the backstop for the delete
 * screen, which ignores a clear that failed. Nothing here ever blocks a sign-in or sign-out.
 */
export function watchSharedInbox(session: MobileSession): void {
  session.subscribe(() => {
    const email = session.currentAccount();
    if (email === null) return;
    ensureSharedInboxOwner(openSharedInbox(), outboxAccountKey(email), randomUUID).catch((error: unknown) => report(SHARED_INBOX_ERROR.IMPORT_FAILED, error));
  });
  onAccountLeft(session, () => {
    clearSharedInbox(openSharedInbox()).catch((error: unknown) => report(SHARED_INBOX_ERROR.CLEAR_FAILED, error));
  });
}
