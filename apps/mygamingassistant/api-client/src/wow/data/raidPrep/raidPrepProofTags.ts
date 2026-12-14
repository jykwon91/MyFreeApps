import raidPrepVerification from "../verification/raidPrepItems.json";
import { PROVENANCE } from "../../types/provenance/provenance";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";

/** Where each kind of fact on the Raid preparation page comes from. */
export const RAID_PREP_PROOF = {
  announced: { provenance: PROVENANCE.published, detail: "Blizzard's Forever raid articles (December 2026)." },
  notAnnounced: { provenance: PROVENANCE.unconfirmed, detail: "Blizzard hasn't published this, and Forever's files and API don't say." },
  entranceGuess: {
    provenance: PROVENANCE.unconfirmed,
    detail: "From a news site's reading of the launch, not from Blizzard: check in game.",
  },
  client: { provenance: PROVENANCE.client, detail: "Read from the Forever client files." },
  raidingAdvice: {
    provenance: PROVENANCE.advice,
    detail: "Classic raiding practice. Forever's raids are new, so this may differ.",
  },
  consumable: {
    provenance: PROVENANCE.advice,
    detail: "Which consumable, how much it matters and why is our advice from Classic raiding, not a game fact.",
  },
  itemChecked: {
    provenance: PROVENANCE.client,
    detail: `The item is in Forever's game files, and its name matches Blizzard's Game Data API (API build ${raidPrepVerification.apiBuild}, checked ${raidPrepVerification.verifiedOn}). Only the name was checked.`,
  },
  apiQuest: {
    provenance: PROVENANCE.published,
    detail: "Named in Blizzard's raid article; Blizzard's Game Data API for Forever has the quest.",
  },
  namedOnly: { provenance: PROVENANCE.published, detail: "Named in Blizzard's raid article; no quest data lists it yet." },
  howToGet: {
    provenance: PROVENANCE.classic,
    detail:
      "Where it comes from in Classic: quests, vendors and drops. Forever's files have no vendor or boss loot table; the quests and world drops haven't been checked against Forever.",
  },
} as const satisfies Record<string, ProvenanceTag>;
