/**
 * `refused` is a 4xx other than 429: the server read the report and won't take it, so sending it again won't help.
 * `failed` is a 429, a 5xx or no answer at all, which a kept report can be sent again after.
 */
export type ErrorReportSendOutcome = "sent" | "refused" | "failed";
