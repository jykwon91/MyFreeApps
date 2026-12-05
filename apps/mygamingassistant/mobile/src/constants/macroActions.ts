/** The text to paste into the game, as it's shown. */
export const MACRO_TEXT_TEST_ID = "macro-text";

/** The Copy and Share buttons under a line to paste into the game. */
export const MACRO_ACTION_MESSAGES = {
  copy: "Copy",
  copying: "Copying…",
  copyFailed: (title: string) => `Couldn't copy "${title}". Press and hold the text to select it.`,
  share: "Share",
  sharing: "Sharing…",
  shareName: (title: string) => `Share macro: ${title}`,
  shareFailed: (title: string) => `Couldn't share "${title}". Copy it instead.`,
} as const;
