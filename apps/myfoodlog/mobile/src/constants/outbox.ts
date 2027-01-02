import { formatCount } from "../utils/formatCount";

/** What the phone says about visits it is keeping until there's signal. */
export const OUTBOX_COPY = {
  offline: "You're offline. New visits stay on this phone and sync when you're back.",
  offlineWaiting: (summary: string) => `You're offline. ${summary} waiting on this phone.`,
  syncing: (summary: string) => `Syncing ${summary}…`,
  waitingToSync: (summary: string) => `Waiting to sync ${summary}.`,
  storeUnavailable: "The phone's store of unsynced visits wouldn't open, so visits can't be saved right now.",
  savedOnPhone: "Saved on this phone",
  sending: "Sending…",
  couldntSync: "Couldn't sync: the server wouldn't take it",
  tryAgain: "Try again",
  retryFailed: "Couldn't try that again. It's still on this phone.",
  delete: "Delete",
  deleteTitle: "Delete this from the phone?",
  deleteBody: "It hasn't reached the server and can't be recovered.",
  cancel: "Cancel",
  deleteFailed: "Couldn't delete that. It's still on this phone.",
  signOutUnchecked: "Visits saved on this phone couldn't be checked. Sign out anyway?",
  signOutWaiting: (count: number) => `${formatCount(count)} ${count === 1 ? "item hasn't" : "items haven't"} synced and will be lost if you sign out. Sign out anyway?`,
  signOutFailed: "Couldn't clear the visits waiting on this phone, so you're still signed in. Try again.",
  deleteAccountWaiting: (count: number) => `${formatCount(count)} ${count === 1 ? "item" : "items"} saved on this phone haven't synced and will be lost.`,
  visitDetail: (dishes: number, photos: number) => {
    const parts = [dishes > 0 ? `${dishes} ${dishes === 1 ? "dish" : "dishes"}` : null, photos > 0 ? `${photos} ${photos === 1 ? "photo" : "photos"}` : null];
    return parts.filter((part): part is string => part !== null).join(" · ");
  },
  unnamedPlace: "A place",
  photo: "Photo",
} as const;
