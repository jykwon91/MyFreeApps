import type { CLIENT_ERROR_PLATFORMS } from "../constants/errorReporting";

export type ClientErrorPlatform = (typeof CLIENT_ERROR_PLATFORMS)[number];
