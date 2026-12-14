import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { RARES_NOTE } from "@mygamingassistant/api-client/wow/data/rares/raresCopy";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";

interface RaresNoteProps {
  /** How many listed rares the Forever client has met; null while the data loads. */
  confirmedCount: number | null;
}

/** Where the list comes from, and which rares are confirmed in Forever. */
export default function RaresNote({ confirmedCount }: RaresNoteProps) {
  return (
    <details className="rounded-xl border bg-card p-3 text-sm sm:p-4" data-testid="rares-note">
      <summary className="min-h-[44px] cursor-pointer content-center font-medium">{RARES_NOTE.summary}</summary>
      <div className="mt-2 space-y-2 text-muted-foreground">
        <p>
          {RARES_NOTE.classicBefore} <ProvenanceBadge provenance={PROVENANCE.noSource} />
          {RARES_NOTE.classicAfter}
        </p>
        <p>
          {RARES_NOTE.seenBefore} <ProvenanceBadge provenance={PROVENANCE.seen} />
          {RARES_NOTE.seenAfter(confirmedCount)}
        </p>
        <p>{RARES_NOTE.respawn}</p>
      </div>
    </details>
  );
}
