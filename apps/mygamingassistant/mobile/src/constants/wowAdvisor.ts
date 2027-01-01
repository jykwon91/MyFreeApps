import { ADVISOR_PATH, ADVISOR_TITLE as ADVISOR_NAME, ADVISOR_UPLOAD_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";

export { ADVISOR_PATH as ADVISOR_PAGE_PATH };
export const ADVISOR_TITLE = ADVISOR_NAME;

/** The cards a group opens with: the website opens with five, which on a phone is a long scroll before the next group. */
export const ADVISOR_FLAGS_SHOWN = 3;

/** A changed setting or file is read out once the taps stop for this long, and once the advice has been worked out again. */
export const ADVISOR_ANNOUNCE_DELAY_MS = 800;

export const ADVISOR_CARD_ICON_SIZE = 40 satisfies GameIconSize;
export const ADVISOR_REF_ICON_SIZE = 24 satisfies GameIconSize;

/** The phone's own words for the Advisor; those the website says too are in the shared copy. */
export const ADVISOR_MESSAGES = {
  loading: "Loading your advice",
  readingFiles: "Reading your files…",
  readingNote: "This takes a few seconds. Keep this screen open.",
  /** Said once, as reading starts: the screen is busy and can't be used meanwhile. */
  readingAnnouncement: "Reading your files. This takes a few seconds.",
  choose: "Choose files",
  chooseAgain: "Choose files again",
  added: "Your files were read. The advice now uses them.",
  addedSome: "The other file was read and kept. The advice now uses it.",
  forgotten: "Your files are forgotten.",
  undo: "Undo",
  dismiss: "Dismiss",
  restored: "Your files are back.",
  noFilesYet: "No files added yet. The advice still uses everything Blizzard knows about your character. Add your files and it also knows what is in your bags and bank, and when your craft cooldowns are ready.",
  keptFiles: "Your files are kept on this phone. Choose them again after you have played, so the advice stays current.",
  howToTitle: "Getting the files onto your phone",
  summary: (count: number) => (count === 1 ? "1 thing to do." : `${count} things to do.`),
  heading: (name: string) => `${ADVISOR_NAME}: ${name}`,
  showMore: (count: number, group: string) => `Show ${count} more in ${group}`,
  moreShown: (count: number, group: string) => `${count} more shown in ${group}`,
  fewerShown: (group: string) => `Fewer shown in ${group}`,
  better: "better",
  worse: "worse",
} as const;

/** Getting the two files from the PC the game runs on to this phone, in order. The folder is the website's own words. */
export const ADVISOR_HOW_TO_STEPS = [
  `In the game, open your bank once, then type ${ADVISOR_UPLOAD_COPY.reload} or log out.`,
  `On your PC, open your game folder under ${ADVISOR_UPLOAD_COPY.folder} and find ${ADVISOR_UPLOAD_COPY.syndicatorFile}, and ${ADVISOR_UPLOAD_COPY.professionsFile} if you use it.`,
  "Copy them to your phone: put them in a cloud drive you can open on the phone (iCloud Drive, Google Drive or OneDrive), or send them with Quick Share (Android) or, from a Mac or iPhone, AirDrop.",
  `Tap ${ADVISOR_MESSAGES.choose}, browse to where you put them, and pick both at once.`,
  "Do this again after you have played and your bags have changed.",
] as const;

export const ADVISOR_TEST_IDS = {
  screen: "wow-advisor",
  settings: "wow-advisor-settings",
  heading: "wow-advisor-heading",
  noCharacter: "wow-advisor-no-character",
  link: "wow-advisor-link",
  skeleton: "wow-advisor-skeleton",
  skeletonFreshness: "wow-advisor-skeleton-freshness",
  skeletonCard: "wow-advisor-skeleton-card",
  freshness: "wow-advisor-freshness",
  group: "wow-advisor-group",
  card: "wow-advisor-card",
  gets: "wow-advisor-gets",
  replaces: "wow-advisor-replaces",
  steps: "wow-advisor-steps",
  unconfirmed: "wow-advisor-unconfirmed",
  unknowns: "wow-advisor-unknowns",
  empty: "wow-advisor-empty",
  upload: "wow-advisor-upload",
  howTo: "wow-advisor-how-to",
  reading: "wow-advisor-reading",
  problem: "wow-advisor-problem",
  loadProblem: "wow-advisor-load-problem",
} as const;
