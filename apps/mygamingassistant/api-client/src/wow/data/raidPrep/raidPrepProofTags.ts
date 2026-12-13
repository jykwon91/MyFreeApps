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
  classicAdvice: {
    provenance: PROVENANCE.classic,
    detail: "Classic raiding practice. Forever's raids are new, so this may differ.",
  },
  consumable: { provenance: PROVENANCE.classic, detail: "A recommendation from Classic raiding. The item exists in Forever's files." },
  apiQuest: {
    provenance: PROVENANCE.published,
    detail: "Named in Blizzard's raid article; Blizzard's Game Data API for Forever has the quest.",
  },
  namedOnly: { provenance: PROVENANCE.published, detail: "Named in Blizzard's raid article; no quest data lists it yet." },
  classicSource: { provenance: PROVENANCE.classic, detail: "Where it comes from in Classic. Forever publishes no vendors or loot." },
} as const satisfies Record<string, ProvenanceTag>;
