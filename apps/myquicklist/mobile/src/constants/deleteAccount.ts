export const DELETE_ACCOUNT_COPY = {
  title: "Delete account",
  warning:
    "This permanently deletes your MyQuickList account and everything in it: your lists, notes and sorting corrections. Every device is signed out. It can't be undone.",
  unchecked: "Notes on this phone couldn't be checked. Any that haven't synced will be lost.",
  unsyncedLost: (notes: string, count: number) => `${notes} on this phone ${count === 1 ? "hasn't" : "haven't"} synced and will be lost.`,
  hint: "Opens a screen to permanently delete your account",
} as const;
