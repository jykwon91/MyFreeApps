/** A region's live status in a few words, and how bad it is. */
export interface ServerSummary {
  tone: "success" | "warning" | "danger";
  text: string;
}
