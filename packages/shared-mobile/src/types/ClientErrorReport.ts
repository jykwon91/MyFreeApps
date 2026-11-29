import type { ClientErrorKind } from "./ClientErrorKind";
import type { ClientErrorPlatform } from "./ClientErrorPlatform";
import type { ClientErrorTags } from "./ClientErrorTags";

/** The body of POST /errors, already cut to the server's limits. */
export interface ClientErrorReport {
  platform: ClientErrorPlatform;
  kind: ClientErrorKind;
  message: string;
  stack?: string;
  app_version?: string;
  screen?: string;
  error_code?: string;
  tags: ClientErrorTags;
  /** ISO 8601 with a time zone, from the phone's clock. */
  occurred_at: string;
}
