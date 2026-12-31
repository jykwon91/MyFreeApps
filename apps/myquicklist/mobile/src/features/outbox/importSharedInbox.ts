import { OUTBOX_LIMIT } from "@myquicklist/api-client/constants/outbox";
import { newEntryRow } from "@myquicklist/api-client/utils/entryOutbox";
import {
  SHARED_CAPTURE_FILE_SUFFIX,
  SHARED_CAPTURE_MAX_FILE_BYTES,
  SHARED_INBOX_ERROR,
  SHARED_INBOX_MAX_FILES_PER_RUN,
} from "../../constants/sharedInbox";
import type { ImportSharedInboxDeps } from "../../types/ImportSharedInboxDeps";
import type { SharedInboxStorage } from "../../types/SharedInboxStorage";
import { parseSharedCapture } from "./parseSharedCapture";

/** The id the Share extension writes under; made the first time it's needed after a sign-in. */
async function ensureOwnerId(storage: SharedInboxStorage, newOwnerId: () => string): Promise<string> {
  const existing = await storage.readOwnerId();
  if (existing !== null && existing !== "") return existing;
  const created = newOwnerId();
  await storage.writeOwnerId(created);
  return created;
}

/** Deletes a drop box file; one that won't go is reported and left for the next run, never thrown over the rest. */
async function removeQuietly(storage: SharedInboxStorage, name: string, report: (code: string) => void): Promise<void> {
  try {
    await storage.removeFile(name);
  } catch {
    report(SHARED_INBOX_ERROR.DELETE_FAILED);
  }
}

/**
 * Takes the notes the Share extension left in the drop box into the outbox, one file at a time. A file goes only
 * after its note is stored, so a crash between the two imports it again (the outbox ignores a client_id it has) and
 * loses nothing. A file the phone can't read is tried again later, never deleted; one written under another
 * sign-in, or that can never be read, is deleted; one in a version this app doesn't know stays for a newer app.
 * Signed out, or with the outbox full, nothing is imported and every file stays. Returns how many notes it stored.
 */
export async function importSharedInbox(deps: ImportSharedInboxDeps): Promise<number> {
  const { storage, store, saveLock, accountId, newOwnerId, report } = deps;
  const account = accountId();
  if (storage === null || account === null) return 0;
  const ownerId = await ensureOwnerId(storage, newOwnerId);
  const names = (await storage.listFiles()).filter((name) => name.endsWith(SHARED_CAPTURE_FILE_SUFFIX)).slice(0, SHARED_INBOX_MAX_FILES_PER_RUN);
  let imported = 0;
  let unknownVersions = 0;
  for (const name of names) {
    let read;
    try {
      read = await storage.readFile(name, SHARED_CAPTURE_MAX_FILE_BYTES);
    } catch {
      report(SHARED_INBOX_ERROR.READ_FAILED);
      continue;
    }
    if (read.kind === "too_large") {
      report(SHARED_INBOX_ERROR.FILE_TOO_LARGE);
      await removeQuietly(storage, name, report);
      continue;
    }
    const parsed = parseSharedCapture(read.text);
    if (parsed.kind === "unknown_version") {
      unknownVersions += 1;
      continue;
    }
    if (parsed.kind === "invalid") {
      report(parsed.code);
      await removeQuietly(storage, name, report);
      continue;
    }
    const { capture } = parsed;
    if (capture.ownerId !== ownerId) {
      report(SHARED_INBOX_ERROR.WRONG_OWNER);
      await removeQuietly(storage, name, report);
      continue;
    }
    const outcome = await saveLock(async (): Promise<"stored" | "full" | "stale"> => {
      // A sign-out or switch since this run began has moved the marker or the account: store nothing for the old one.
      if (accountId() !== account || (await storage.readOwnerId()) !== ownerId) return "stale";
      if ((await store.count(account)) >= OUTBOX_LIMIT) return "full";
      await store.add(newEntryRow(account, capture.client_id, capture.text, capture.captured_at));
      return "stored";
    });
    // Full or stale: this and the rest wait in the drop box for a later run.
    if (outcome !== "stored") break;
    imported += 1;
    // Stored. If this fails the file is read again next run and the outbox ignores the repeat.
    await removeQuietly(storage, name, report);
  }
  if (unknownVersions > 0) report(SHARED_INBOX_ERROR.UNKNOWN_VERSION);
  return imported;
}

/**
 * Empties the drop box when an account leaves the phone. The owner id goes first, so a note the extension writes
 * during the clear carries an id nobody has and is dropped, never adopted by the next sign-in.
 */
export async function clearSharedInbox(storage: SharedInboxStorage | null): Promise<void> {
  if (storage === null) return;
  await storage.deleteOwnerId();
  await storage.clearInbox();
}

/** A clear for code that can't act on a failure (an account-left listener): reported by kind only. */
export function clearSharedInboxQuietly(storage: SharedInboxStorage | null, report: (code: string, error: unknown) => void): void {
  clearSharedInbox(storage).catch((error: unknown) => report(SHARED_INBOX_ERROR.CLEAR_FAILED, error));
}
