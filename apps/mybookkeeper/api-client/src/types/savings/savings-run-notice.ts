/** What sits above the ideas about the research run: it is going, or the last one didn't finish. */
export interface SavingsRunNotice {
  kind: "running" | "failed";
  message: string;
}
