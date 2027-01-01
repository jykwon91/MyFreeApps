import { ADVISOR_FILES_AT_ONCE, ADVISOR_FILE_EXTENSION, ADVISOR_FILE_MAX_BYTES } from "./advisorConfig";

const MAX_MB = Math.round(ADVISOR_FILE_MAX_BYTES / (1024 * 1024));

/** What a picked Syndicator.lua / MGAProfessions.lua file that can't be used says. */
export const ADVISOR_FILE_COPY = {
  notLua: `That isn't a ${ADVISOR_FILE_EXTENSION} file. Pick Syndicator.lua or MGAProfessions.lua.`,
  tooBig: `That file is over ${MAX_MB} MB, far bigger than the game's own. Pick Syndicator.lua or MGAProfessions.lua.`,
  tooMany: `Pick at most ${ADVISOR_FILES_AT_ONCE} files: Syndicator.lua and MGAProfessions.lua.`,
  empty: "That file is empty.",
  notText: "That file isn't text, so it isn't one of the game's saved files.",
  notSavedVariables: "That isn't a complete saved file from the game. It may be cut off: copy it again.",
  unreadable: "That file couldn't be read as text. Copy it to your phone again and retry.",
  pickerFailed: "Couldn't open your files. Try again.",
} as const;
