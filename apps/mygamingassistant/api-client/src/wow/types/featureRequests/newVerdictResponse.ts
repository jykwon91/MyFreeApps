import type { RefinedStory } from "./refinedStory";

export interface NewVerdictResponse {
  verdict: "new";
  submission_id: string;
  story: RefinedStory;
}
