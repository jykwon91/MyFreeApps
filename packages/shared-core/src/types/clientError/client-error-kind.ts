import type { CLIENT_ERROR_KINDS } from "../../constants/clientErrors";

/** How an error reached the reporter. `fatal` killed the app; `handled` was reported on purpose. */
export type ClientErrorKind = (typeof CLIENT_ERROR_KINDS)[number];
