import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import { reportClientError } from "@platform/mobile";

/** The files every outbox row (of any account) keeps, or null when the rows can't be read: then no file may be judged unused. */
export async function referencedPhotoUris(store: OutboxStore): Promise<string[] | null> {
  try {
    return await store.fileUris();
  } catch (error) {
    reportClientError({ description: "Couldn't read which photos are waiting to be sent, so none were tidied up", error });
    return null;
  }
}
