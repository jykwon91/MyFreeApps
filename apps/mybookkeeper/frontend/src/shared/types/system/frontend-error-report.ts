/** The body of POST /api/errors for an error the website caught. See platform_shared's ClientErrorReportCreate. */
export interface FrontendErrorReport {
  platform: "web";
  kind: "uncaught" | "unhandled_rejection" | "handled";
  message: string;
  stack?: string;
  screen?: string;
}
