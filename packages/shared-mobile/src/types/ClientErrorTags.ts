import type { CLIENT_ERROR_TAG_KEYS } from "../constants/errorReporting";

/** Short labels on a report. The server accepts only these keys. */
export type ClientErrorTags = Partial<Record<(typeof CLIENT_ERROR_TAG_KEYS)[number], string>>;
