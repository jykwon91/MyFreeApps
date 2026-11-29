import type { CLIENT_ERROR_TAG_KEYS } from "../../constants/clientErrors";

/** Short labels on a report. The server accepts only these keys. */
export type ClientErrorTags = Partial<Record<(typeof CLIENT_ERROR_TAG_KEYS)[number], string>>;
