/** What the conversation history says, on the website. */
export const HISTORY_COPY = {
  heading: "Past conversations",
  loadFailed: "Couldn't load your past conversations.",
  empty: "No conversations yet",
  emptyBody: "Conversations you practice show up here, so you can read them again.",
  startPracticing: "Start practicing",
  unfinished: "Not finished",
  back: "All conversations",
  notFound: "Conversation not found",
  notFoundBody: "It may have been deleted.",
  noTurns: "Nothing was said in this conversation.",
  delete: "Delete",
  deleteTitle: "Delete this conversation?",
  deleteBody: "The transcript and its suggestions will be permanently removed. This can't be undone.",
  deleteConfirm: "Delete",
  deleteKeep: "Keep it",
  deleteFailed: "Couldn't delete that conversation. Try again.",
  deleted: "Conversation deleted.",
  /** After the list when only the newest page of conversations is shown. */
  showingNewest: (shown: number) => `Showing your ${shown} most recent conversations.`,
} as const;
