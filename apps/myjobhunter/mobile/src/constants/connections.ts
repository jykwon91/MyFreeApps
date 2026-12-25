/** What only the phone says about importing LinkedIn connections; the rest is the shared LINKEDIN_CONNECTION_MESSAGES. */
export const PHONE_CONNECTIONS_MESSAGES = {
  entryPrompt: "Import your LinkedIn connections",
  entryImported: (count: number) => `LinkedIn connections: ${count} imported`,
  entryHint: "Scrolls to the import",
  loading: "Loading your LinkedIn connections",
  choosing: "Opening…",
  tryAgainOffer: "Want to try again?",
  couldntPick: "I couldn't open your files. Want to try again?",
  chooseAnother: "Choose another file",
  unzipHint: "Open the .zip in your Files app to unzip it, then choose Connections.csv.",
  fileLine: (name: string, size: string) => (size === "" ? name : `${name} (${size})`),
  replaces: (count: number, importedOn: string) =>
    `This replaces the ${count} ${count === 1 ? "connection" : "connections"} you imported on ${importedOn}. People you've already saved are kept.`,
  replacesUnknownDate: (count: number) =>
    `This replaces the ${count} ${count === 1 ? "connection" : "connections"} you imported before. People you've already saved are kept.`,
  importFile: "Import this file",
  importingHeading: "Importing your connections…",
  importingBody: "Keep the app open until it finishes.",
  retrying: "Trying again…",
  keep: "Keep",
  chooseAgainAfterLeaving: "The file isn't kept after you leave the screen: choose it again to retry.",
  retryWithFile: "Try again with the same file",
  couldntRemove: "I couldn't delete your connections. Want to try again?",
  stepsToggleHint: "Shows or hides the steps",
  stepsLarge: "If the export is over 5 MB, unzip it in your Files app and choose Connections.csv.",
} as const;

/** Where the import and delete requests are tracked, so a reopened People screen still sees one running. */
export const CONNECTIONS_IMPORT_CACHE_KEY = "linkedin-connections-import";
export const CONNECTIONS_REMOVE_CACHE_KEY = "linkedin-connections-remove";
