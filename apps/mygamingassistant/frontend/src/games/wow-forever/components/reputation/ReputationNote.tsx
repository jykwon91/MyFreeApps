import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { NO_SOURCE_VENDOR_TAG } from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import { REPUTATION_NOTE } from "@mygamingassistant/api-client/wow/data/reputation/reputationNote";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";

/** Where the list comes from, and how the "good for you" tags are decided. */
export default function ReputationNote() {
  return (
    <details className="rounded-xl border bg-card p-3 text-sm sm:p-4" data-testid="reputation-note">
      <summary className="min-h-[44px] cursor-pointer content-center font-medium">{REPUTATION_NOTE.summary}</summary>
      <div className="mt-2 space-y-2 text-muted-foreground">
        <p>
          {REPUTATION_NOTE.clientBefore} <ProvenanceBadge provenance={PROVENANCE.client} />
          {REPUTATION_NOTE.vendorBefore} <ProvenanceBadge {...NO_SOURCE_VENDOR_TAG} />
          {REPUTATION_NOTE.classicBefore} <ProvenanceBadge provenance={PROVENANCE.classic} />
          {REPUTATION_NOTE.classicAfter}
        </p>
        <p>{REPUTATION_NOTE.tags}</p>
        <p>{REPUTATION_NOTE.prices}</p>
      </div>
    </details>
  );
}
