import type { ClientErrorKind } from "./client-error-kind";
import type { ClientErrorPlatform } from "./client-error-platform";
import type { ClientErrorTags } from "./client-error-tags";

/** The body of POST /errors, already cut to the server's limits. */
export interface ClientErrorReport {
  platform: ClientErrorPlatform;
  kind: ClientErrorKind;
  message: string;
  stack?: string;
  app_version?: string;
  /** A route pattern, never the address. */
  screen?: string;
  error_code?: string;
  tags?: ClientErrorTags;
  /** ISO 8601 with a time zone, from the device's clock. */
  occurred_at: string;
}
