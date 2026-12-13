export interface VerificationSummary {
  apiBuild: string;
  checked: number;
  /** Items whose every checked fact Blizzard's item API agrees with. */
  confirmed: number;
}
