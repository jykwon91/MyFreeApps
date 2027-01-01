import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import { OUTBOX_LIMIT } from "@myquicklist/api-client/constants/outbox";
import { formatCount } from "@myquicklist/api-client/utils/formatCount";
import { notesCount } from "../utils/notesCount";

/** What the phone says about notes it is keeping until there's signal. */
export const OUTBOX_COPY = {
  offline: "You're offline. New notes stay on this phone and sync when you're back",
  offlineWaiting: (count: number) => `You're offline. New notes stay on this phone and sync when you're back · ${formatCount(count)} waiting.`,
  syncing: (count: number) => `Syncing ${formatCount(count)}…`,
  waitingToSync: (count: number) => `Waiting to sync ${formatCount(count)}…`,
  /** Said aloud after an offline Save: the screen shows it on the row. */
  savedOffline: "Saved on this phone. It will sync when you're back online.",
  couldntSync: "Couldn't sync",
  /** Above the notes on Capture when the server's couldn't load: the ones on the phone still show. */
  refreshFailed: "Couldn't refresh from the server.",
  /** Lists, with nothing loaded: the load failed, or the phone says it's offline. */
  listsUnreachable: `${LISTS_COPY.loadFailed} New notes still save and sync when the server is back.`,
  failedHint: "The server wouldn't take this note. Try again, copy it, or delete it.",
  tryAgain: "Try again",
  retrying: "Sending…",
  retryFailed: "Couldn't try that note again. It's still on this phone.",
  copyFailed: "Couldn't copy that note.",
  copy: "Copy",
  delete: "Delete",
  copied: "Copied.",
  tryAgainLabel: (text: string) => `Try syncing again: ${text}`,
  copyLabel: (text: string) => `Copy: ${text}`,
  deleteLabel: (text: string) => `Delete: ${text}`,
  full: `This phone is holding ${formatCount(OUTBOX_LIMIT)} notes that haven't synced. Get a signal to send them, then save this one.`,
  storeUnavailableSent: "Couldn't store this note on the phone, so it was sent straight away.",
  storeUnavailableKept: "Couldn't store this note on the phone or send it. It's still in the box, so press Save to try again.",
  signOutUnchecked: "Notes saved on this phone couldn't be checked. Sign out anyway?",
  signOutFailed: "Couldn't clear the notes waiting on this phone, so you're still signed in. Try again.",
  signOutWaiting: (count: number) => {
    const verb = count === 1 ? "hasn't" : "haven't";
    return `${notesCount(count)} ${verb} synced and will be lost if you sign out. Sign out anyway?`;
  },
} as const;
