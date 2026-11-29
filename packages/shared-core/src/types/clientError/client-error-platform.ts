import type { CLIENT_ERROR_PLATFORMS } from "../../constants/clientErrors";

export type ClientErrorPlatform = (typeof CLIENT_ERROR_PLATFORMS)[number];
