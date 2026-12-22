/** The answer a screen reader is to read out, and how many answers had arrived when it was set. */
export interface AskSpokenAnswer {
  count: number;
  answer?: string;
}
