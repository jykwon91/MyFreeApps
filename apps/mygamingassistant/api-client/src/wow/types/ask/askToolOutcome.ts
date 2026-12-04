import type { AskCard } from "./askCard";

/** A tool run: the compact JSON Claude reads, and the card the page shows (null = nothing to show). */
export interface AskToolOutcome {
  content: string;
  isError: boolean;
  card: AskCard | null;
}
