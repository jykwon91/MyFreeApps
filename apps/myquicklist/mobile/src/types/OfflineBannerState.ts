/** What the offline banner says, and how loudly. */
export interface OfflineBannerState {
  message: string;
  tone: "warning" | "info";
}
