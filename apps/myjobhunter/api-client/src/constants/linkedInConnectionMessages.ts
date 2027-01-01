export const LINKEDIN_CONNECTION_MESSAGES = {
  heading: "LinkedIn connections",
  intro: "Import your connections to see who you already know at a company.",
  stepsHeading: "How to get the file",
  steps: [
    "On LinkedIn, open Settings > Data privacy.",
    "Choose Get a copy of your data.",
    "Select Connections and request the archive.",
    "When LinkedIn's email arrives, download the file and import it here.",
  ],
  privacy: "Email addresses in the file are not saved.",
  choose: "Import connections",
  replace: "Replace with a new export",
  importing: "Importing…",
  fileLabel: "Connections.csv or the export .zip",
  wrongType: "Upload Connections.csv, or the .zip LinkedIn sent you.",
  tooLarge: "That file is over 5 MB. Upload just Connections.csv from the export.",
  importFailed: "I couldn't import that file",
  emptyFile: "That file is empty. Upload Connections.csv exactly as LinkedIn sent it.",
  rateLimited: "You've imported a lot recently. Try again in a few minutes.",
  noAnswer:
    "I didn't hear back in time. It may still finish, so check the count in a minute. Importing the same file again replaces your connections; it doesn't add to them.",
  skipped: (skipped: number) => `Skipped ${skipped} broken or repeated ${skipped === 1 ? "line" : "lines"}.`,
  imported: (imported: number, skipped: number): string => {
    const done = `Imported ${imported} ${imported === 1 ? "connection" : "connections"}.`;
    if (skipped === 0) return done;
    return `${done} ${LINKEDIN_CONNECTION_MESSAGES.skipped(skipped)}`;
  },
  count: (count: number, importedOn: string) =>
    `${count} ${count === 1 ? "connection" : "connections"}, imported ${importedOn}.`,
  remove: "Delete connections",
  removing: "Deleting…",
  removeTitle: "Delete your imported connections?",
  removeBody: "People you've already saved are kept. You can import the file again later.",
  removed: "Connections deleted",
  removeFailed: "I couldn't delete your connections",
  cancel: "Cancel",
  loadFailed: "I couldn't load your LinkedIn connections.",
  retry: "Try again",

  atCompany: (company: string) => `People you already know at ${company}`,
  atCompanyFailed: "I couldn't check your connections here.",
  track: "Track",
  tracking: "Saving…",
  trackLabel: (name: string) => `Track ${name}`,
  tracked: "Tracked",
  trackedToast: "Saved to People",
  trackFailed: "I couldn't save them",
  openProfileLabel: (name: string) => `Open ${name}'s LinkedIn profile`,
  showAll: (count: number) => `Show all ${count}`,
  firstDegree: "1st-degree",
  youKnow: (count: number) => `You know ${count} here`,
} as const;
