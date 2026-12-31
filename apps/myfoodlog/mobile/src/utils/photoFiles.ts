import { filePart, releasePickedFile, reencodePhoto } from "@platform/mobile";
import { Directory, File, Paths } from "expo-file-system";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import type { HeldPhotoEntry } from "../types/HeldPhotoEntry";
import { orphanedPhotoNames } from "./orphanedPhotoNames";
import { referencedPhotoUris } from "./referencedPhotoUris";
import { PHOTO_DIRECTORY, PHOTO_ENCODING, PHOTO_MIME_TYPE } from "../constants/photos";

function photoDirectory(): Directory {
  return new Directory(Paths.document, PHOTO_DIRECTORY);
}

/** The file by its name alone: the app's folder can move between launches, so a row never trusts the folder it was saved under. */
export function heldPhotoFile(uri: string): File {
  return new File(photoDirectory(), uri.slice(uri.lastIndexOf("/") + 1));
}

/**
 * Re-encodes a picked photo (a JPEG with no metadata) and moves it into the app's documents folder, named by the id of
 * the row that will send it, where it waits until it has been uploaded. The picker's own copy, which can still say
 * where the photo was taken, is deleted. Returns the file's uri.
 */
export async function holdPhoto(pickedUri: string, clientId: string): Promise<string> {
  try {
    const encoded = await reencodePhoto(pickedUri, PHOTO_ENCODING);
    const directory = photoDirectory();
    directory.create({ idempotent: true, intermediates: true });
    const held = new File(directory, `${clientId}.jpg`);
    new File(encoded).moveSync(held);
    return held.uri;
  } finally {
    releasePickedFile(pickedUri);
  }
}

/** Deletes a held photo once it's uploaded or its row is gone. Never throws: a sent photo mustn't look unsent. */
export function releaseHeldPhoto(uri: string): void {
  releasePickedFile(heldPhotoFile(uri).uri);
}

/** Deletes the files of the photo rows among `rows`, as they leave the outbox. */
export function releasePhotosOf(rows: readonly OutboxRow[]): void {
  for (const row of rows) if (row.file_uri !== null) releaseHeldPhoto(row.file_uri);
}

/** The multipart body for a held photo, or null when its file is gone (the outbox then refuses the row for good). */
export function photoFormFor(clientId: string, uri: string, takenAt: string | null): FormData | null {
  const file = heldPhotoFile(uri);
  if (!file.exists) return null;
  const form = new FormData();
  form.append("file", filePart({ uri: file.uri, name: `${clientId}.jpg`, mimeType: PHOTO_MIME_TYPE }));
  form.append("client_id", clientId);
  if (takenAt !== null) form.append("taken_at", takenAt);
  return form;
}

/**
 * Deletes held photos no row refers to (left by a crash or a force-quit with photos still in the form), once they are a
 * week old, and only when the rows were read. Rows of every account count, so another account's photo waiting to sync is never taken.
 */
export async function sweepOrphanedPhotos(store: OutboxStore): Promise<void> {
  const directory = photoDirectory();
  if (!directory.exists) return;
  const entries: HeldPhotoEntry[] = directory
    .list()
    .filter((entry): entry is File => entry instanceof File)
    .map((file) => ({ name: file.name, modifiedAt: file.info().modificationTime ?? null }));
  for (const name of orphanedPhotoNames(entries, await referencedPhotoUris(store), Date.now())) releasePickedFile(new File(directory, name).uri);
}
