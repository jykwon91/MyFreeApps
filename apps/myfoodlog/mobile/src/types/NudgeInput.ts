/** What a reminder is made from: the visit just logged and the restaurant's position (not the phone's). */
export interface NudgeInput {
  visitClientId: string;
  loggedAt: Date;
  /** Where the restaurant is, as the place record has it; null for a place typed in, which has none. */
  placeCoordinates: { latitude: number; longitude: number } | null;
  neverNudge: boolean;
}
