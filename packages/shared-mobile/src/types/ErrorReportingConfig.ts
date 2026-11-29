/** What `installErrorReporting` needs from the app. */
export interface ErrorReportingConfig {
  /** The API base URL, the one passed to `configurePlatform`. */
  baseUrl: string;
  /** The signed-in access token, or null. A report sent without one is kept as signed out. */
  accessToken: () => string | null;
}
