import { OUTBOX_LIMIT } from "@myquicklist/api-client/constants/outbox";
import { newEntryRow } from "@myquicklist/api-client/utils/entryOutbox";
import { createMutex } from "@platform/core/utils/createMutex";
import {
  SHARED_CAPTURE_FILE_SUFFIX,
  SHARED_CAPTURE_MAX_FILE_BYTES,
  SHARED_INBOX_ERROR,
  SHARED_INBOX_MAX_FILES_PER_RUN,
  SHARED_INBOX_UNREADABLE_MAX_AGE_MS,
} from "../../constants/sharedInbox";
import type { ImportSharedInboxDeps } from "../../types/ImportSharedInboxDeps";
import type { SharedInboxFile } from "../../types/SharedInboxFile";
import type { SharedInboxOwner } from "../../types/SharedInboxOwner";
import type { SharedInboxStorage } from "../../types/SharedInboxStorage";
import { parseSharedInboxOwner, serializeSharedInboxOwner } from "../../utils/sharedInboxOwner";
import { parseSharedCapture } from "./parseSharedCapture";

// Importing, clearing and making the owner id take turns, so a clear is never undone by a run that began before it.
const inboxLock = createMutex();

async function readOwner(storage: SharedInboxStorage): Promise<SharedInboxOwner | null> {
  return parseSharedInboxOwner(await storage.readOwnerFile());
}

/**
 * The id the Share extension writes under, for this account. One made for another account, or an owner-id file that
 * is empty, cut short or unreadable, is replaced by a new id: a clear that failed can never hand one account's notes to
 * the next, whatever is left on disk.
 */
async function ensureOwner(storage: SharedInboxStorage, account: string, newOwnerId: () => string): Promise<SharedInboxOwner> {
  const existing = await readOwner(storage);
  if (existing !== null && existing.account === account) return existing;
  const created = { ownerId: newOwnerId(), account };
  await storage.writeOwnerFile(serializeSharedInboxOwner(created));
  return created;
}

/** Makes the owner id at sign-in, so the extension can write before any note has been imported. */
export function ensureSharedInboxOwner(storage: SharedInboxStorage | null, account: string, newOwnerId: () => string): Promise<void> {
  if (storage === null) return Promise.resolve();
  return inboxLock(async () => {
    await ensureOwner(storage, account, newOwnerId);
  });
}

/** Deletes a drop box file; one that won't go is reported and left for the next run, never thrown over the rest. */
async function removeQuietly(storage: SharedInboxStorage, name: string, report: (code: string) => void): Promise<void> {
  try {
    await storage.removeFile(name);
  } catch {
    report(SHARED_INBOX_ERROR.DELETE_FAILED);
  }
}

// Oldest first, files the phone can't date last; files left behind by earlier runs after every other file, so
// ones that can't be imported never keep the newer ones out of a run's share.
function inOrder(files: SharedInboxFile[], stuck: ReadonlySet<string>): SharedInboxFile[] {
  const age = (file: SharedInboxFile): number => file.modifiedAt ?? Number.POSITIVE_INFINITY;
  return files
    .filter((file) => file.name.endsWith(SHARED_CAPTURE_FILE_SUFFIX))
    .sort((a, b) => Number(stuck.has(a.name)) - Number(stuck.has(b.name)) || age(a) - age(b) || a.name.localeCompare(b.name));
}

async function importOnce(deps: ImportSharedInboxDeps, storage: SharedInboxStorage, account: string): Promise<number> {
  const { store, saveLock, accountId, newOwnerId, now, stuck, report } = deps;
  const { ownerId } = await ensureOwner(storage, account, newOwnerId);
  const listed = await storage.listFiles();
  const names = new Set(listed.map((file) => file.name));
  for (const name of stuck) if (!names.has(name)) stuck.delete(name);
  const files = inOrder(listed, stuck).slice(0, SHARED_INBOX_MAX_FILES_PER_RUN);
  let imported = 0;
  let unknownVersions = 0;
  for (const { name, modifiedAt } of files) {
    let read;
    try {
      read = await storage.readFile(name, SHARED_CAPTURE_MAX_FILE_BYTES);
    } catch {
      // A read that fails is never reason enough to delete: only one that has failed since the file was a fortnight old.
      stuck.add(name);
      if (modifiedAt !== null && now() - modifiedAt > SHARED_INBOX_UNREADABLE_MAX_AGE_MS) {
        report(SHARED_INBOX_ERROR.READ_EXPIRED);
        await removeQuietly(storage, name, report);
      } else {
        report(SHARED_INBOX_ERROR.READ_FAILED);
      }
      continue;
    }
    stuck.delete(name);
    if (read.kind === "too_large") {
      report(SHARED_INBOX_ERROR.FILE_TOO_LARGE);
      await removeQuietly(storage, name, report);
      continue;
    }
    const parsed = parseSharedCapture(read.text);
    if (parsed.kind === "unknown_version") {
      stuck.add(name);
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
      // A sign-out or switch since this run began has moved the owner id or the account: store nothing for the old one.
      const current = await readOwner(storage);
      if (accountId() !== account || current?.ownerId !== ownerId) return "stale";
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
 * Takes the notes the Share extension left in the drop box into the outbox, oldest first, one file at a time. A file
 * goes only after its note is stored, so a crash between the two imports it again (the outbox ignores a client_id it
 * has) and loses nothing. A file the phone can't read is tried again later, never deleted on one failed read; one
 * written under another owner id, or that can never be read as a note, is deleted; one in a version this app doesn't
 * know stays for a newer app. Signed out, or with the outbox full, nothing is imported and every file stays.
 * Returns how many notes it stored.
 */
export async function importSharedInbox(deps: ImportSharedInboxDeps): Promise<number> {
  const { storage, accountId } = deps;
  if (storage === null) return 0;
  return inboxLock(async () => {
    // Asked inside the lock: a sign-out that was ahead of this run has been seen by now.
    const account = accountId();
    return account === null ? 0 : importOnce(deps, storage, account);
  });
}

/**
 * Empties the drop box when an account leaves the phone. The owner id goes first, so a note the extension writes
 * during the clear carries an id nobody has and is dropped, never adopted by the next sign-in. If either step fails
 * the other still runs, and the first failure is thrown after.
 */
export function clearSharedInbox(storage: SharedInboxStorage | null): Promise<void> {
  if (storage === null) return Promise.resolve();
  return inboxLock(async () => {
    let failure: unknown = null;
    try {
      await storage.deleteOwnerFile();
    } catch (error) {
      failure = error;
    }
    try {
      await storage.clearInbox();
    } catch (error) {
      failure ??= error;
    }
    if (failure !== null) throw failure;
  });
}
