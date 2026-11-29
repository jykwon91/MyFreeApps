import type { MobileSession } from "./MobileSession";

/** What `installErrorReporting` needs from the app. */
export interface ErrorReportingConfig {
  /** The API base URL, the one passed to `configurePlatform`. */
  baseUrl: string;
  /**
   * The app's session. A report goes with its access token when there is one, and is kept as signed out when
   * there isn't. Reports kept from the last launch wait for it to finish reading the stored session.
   */
  session: Pick<MobileSession, "tokenStore" | "getState" | "subscribe">;
}
