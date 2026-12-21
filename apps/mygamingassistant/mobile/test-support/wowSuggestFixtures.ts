import type { DuplicateVerdictResponse } from "@mygamingassistant/api-client/wow/types/featureRequests/duplicateVerdictResponse";
import type { FeatureRequestPage } from "@mygamingassistant/api-client/wow/types/featureRequests/featureRequestPage";
import type { NewVerdictResponse } from "@mygamingassistant/api-client/wow/types/featureRequests/newVerdictResponse";
import type { PublicStory } from "@mygamingassistant/api-client/wow/types/featureRequests/publicStory";

/** The voter id the tests' phone has: the first one made on it. */
export const VOTER_ID = "33333333-3333-4333-8333-333333333333";

/** Story ids, valid UUIDs because the route's `?r=` only takes those. */
export const STORY_IDS = {
  alchemy: "11111111-1111-4111-8111-111111111111",
  gold: "22222222-2222-4222-8222-222222222222",
  shippedMap: "44444444-4444-4444-8444-444444444444",
  declined: "55555555-5555-4555-8555-555555555555",
  submission: "66666666-6666-4666-8666-666666666666",
} as const;

/** A board story: an open idea about professions with one criterion and one follow-up. */
export function boardStory(patch: Partial<PublicStory> = {}): PublicStory {
  return {
    id: STORY_IDS.alchemy,
    title: "Alchemy leveling route",
    persona: "new Alchemist",
    i_want: "a cheapest route to 300",
    so_that: "I don't waste herbs",
    acceptance_criteria: ["Shows each recipe", "Prices each step"],
    follow_ups: ["Cross-check with the auction house"],
    area: "professions",
    topic: "alchemy",
    feasibility: "feasible",
    feasibility_note: null,
    status: "open",
    operator_note: null,
    shipped_path: null,
    vote_count: 3,
    created_at: "2026-11-01T00:00:00Z",
    ...patch,
  };
}

export function boardPage(items: PublicStory[], patch: Partial<FeatureRequestPage> = {}): FeatureRequestPage {
  return { items, next_offset: null, total: items.length, voted_story_ids: [], ...patch };
}

/** The server's answer to a new idea: a story that isn't public yet. */
export function newVerdict(): NewVerdictResponse {
  return {
    verdict: "new",
    submission_id: STORY_IDS.submission,
    story: {
      id: STORY_IDS.submission,
      title: "Tailoring route",
      persona: "new Tailor",
      i_want: "the cheapest route to 300",
      so_that: "I don't waste cloth",
      acceptance_criteria: ["Shows each recipe"],
      follow_ups: [],
      area: "professions",
      topic: "tailoring",
      feasibility: "feasible",
      feasibility_note: null,
      status: "submitted",
    },
  };
}

export function duplicateVerdict(voted = true): DuplicateVerdictResponse {
  return { verdict: "duplicate", story: boardStory({ vote_count: 4 }), nuance_note: "Wants herbs priced too.", voted };
}
