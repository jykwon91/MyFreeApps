import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { LEGACY_UNKNOWN } from "@mygamingassistant/api-client/wow/data/legacy/legacyConfig";
import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { PROVENANCE_DETAIL } from "@mygamingassistant/api-client/wow/data/provenance/provenanceLabels";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";

/** Where the planner's data comes from, and what isn't known yet. */
export default function LegacyNote() {
  return (
    <details className="rounded-xl border bg-card p-3 text-sm sm:p-4" data-testid="legacy-note">
      <summary className="min-h-[44px] cursor-pointer content-center font-medium">{LEGACY_COPY.note.summary}</summary>
      <div className="mt-2 space-y-2 text-muted-foreground">
        <p>
          {LEGACY_COPY.note.filesBefore}{" "}
          <ProvenanceBadge provenance={PROVENANCE.client} detail={PROVENANCE_DETAIL.legacyFiles} />
          {LEGACY_COPY.note.filesAfter}
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            {LEGACY_COPY.note.perRank}<strong className="text-foreground">{LEGACY_UNKNOWN.perRank}</strong>
          </li>
          <li>
            {LEGACY_COPY.note.linkRule}
            <strong className="text-foreground">{LEGACY_UNKNOWN.linkRule}</strong>
            {LEGACY_COPY.note.linkRuleAfter}
          </li>
          <li>
            {LEGACY_COPY.note.rankEarned}
            <strong className="text-foreground">{LEGACY_UNKNOWN.rankEarned}</strong>
          </li>
        </ul>
      </div>
    </details>
  );
}
