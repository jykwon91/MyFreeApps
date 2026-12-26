import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { ASK_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/ask/askLimits";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import { MAP_DESTINATION_COLOR, MAP_MARKER_COLORS, MAP_MARKER_RING, MAP_YOU_COLOR } from "./wowMapMarkerColors";

export { ASK_PAGE_PATH };
export const ASK_TITLE = ASK_COPY.title;

export const ASK_TEST_ID = "wow-ask";
export const ASK_TEST_IDS = {
  skeleton: "wow-ask-skeleton",
  intro: "wow-ask-intro",
  where: "wow-ask-where",
  empty: "wow-ask-empty",
  example: "wow-ask-example",
  thread: "wow-ask-thread",
  turn: "wow-ask-turn",
  question: "wow-ask-question",
  answer: "wow-ask-answer",
  progress: "wow-ask-progress",
  cancel: "wow-ask-cancel",
  error: "wow-ask-error",
  input: "wow-ask-input",
  send: "wow-ask-send",
  newChat: "wow-ask-new-chat",
  undo: "wow-ask-undo",
  seeAlso: "wow-ask-see-also",
  card: "wow-ask-card",
  map: "wow-ask-map",
  mapFailed: "wow-ask-map-failed",
  mapImage: "wow-ask-map-image",
  pin: "wow-ask-pin",
  cluster: "wow-ask-cluster",
  you: "wow-ask-you",
  row: "wow-ask-row",
} as const;

/** Words only the phone's Ask has: where the website's hover hints don't apply. */
export const ASK_MESSAGES = {
  loading: "Loading the map Ask needs",
  /** The picture's one spoken name: the rows below it are how a spot is picked. */
  mapLabel: (zoneName: string, spots: number): string => `${ASK_COPY.cardMapAlt(zoneName)}, ${spots} ${spots === 1 ? "spot" : "spots"}`,
  mapFailed: "The map picture didn't load. Every spot is still in the list.",
  sendNeedsText: "Type a question first",
  sendBusy: "Waiting for the answer",
  /** Said after Cancel: the question is back in the box. */
  cancelled: "Cancelled. Your question is back in the box.",
  retryReady: "You can try again now.",
  /** A pick's row, read in the order it is drawn. */
  rowLabel: (n: number, name: string, details: readonly string[]): string => [`${n}. ${name}`, ...details].join(", "),
  /** What a send tap means while the server holds questions back (Retry-After, the daily cap). */
  sendBlocked: "Ask is paused for a moment",
  mapRetry: "Try again",
} as const;

/** The mini map's pins and cards. */
export const ASK_LAYOUT = {
  pinSize: 24,
  selectedPinScale: 1.25,
  youPinHeight: 20,
  pinBorderWidth: 2,
  /** A "×N" pin that would sit under the picked one is drawn this far to the lower right of it. */
  nudge: 8,
  /** A "You" pill's side padding. */
  pillPadding: 4,
  /** The empty text box is this many lines tall (plus its padding) and grows to `composerMaxLines` lines, padding included, then scrolls inside. */
  composerMinLines: 2,
  composerMaxLines: 4,
  composerLineHeightFactor: 1.4,
  /** ...and never taller than this share of the screen, whatever the phone's text size. */
  composerMaxScreenShare: 0.25,
  /** Pins hold a number: they don't grow past this with the phone's text size, or they overlap on a 319-point map. */
  pinMaxFontScale: 1.2,
  rowBadgeSize: 22,
  /** A bubble holds at most this share of the screen's width. */
  bubbleMaxWidth: "85%",
} as const satisfies Record<string, number | string>;

export const ASK_ICON_SIZE = 32 satisfies GameIconSize;
export const ASK_STEP_ICON_SIZE = 24 satisfies GameIconSize;

/** The pins sit on the map's art, so (like the World Map's) the same in light and dark mode. */
export const ASK_PIN_COLORS = {
  pin: MAP_MARKER_COLORS["fill-yellow-500"],
  cluster: MAP_MARKER_COLORS["fill-orange-500"],
  selected: MAP_DESTINATION_COLOR,
  you: MAP_YOU_COLOR,
  ring: MAP_MARKER_RING,
  /** The number on a yellow or orange pin; on the red picked pin and the blue "You" it is white. */
  numberOnLight: "#000000",
  numberOnDark: "#ffffff",
} as const;
