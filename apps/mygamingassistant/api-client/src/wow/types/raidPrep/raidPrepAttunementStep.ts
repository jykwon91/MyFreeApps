/** One quest of the Onyxia attunement. `questId` null: Blizzard names the step but no quest data lists it. */
export interface RaidPrepAttunementStep {
  questId: number | null;
  title: string;
  /** Whether Blizzard's Game Data API for Forever has the quest. */
  inApi: boolean;
}
