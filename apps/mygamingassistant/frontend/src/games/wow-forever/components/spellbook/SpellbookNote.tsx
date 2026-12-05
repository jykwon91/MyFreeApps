import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";

/** Where the spellbook comes from, and which parts are Classic. */
export default function SpellbookNote({ clientBuild }: { clientBuild: string }) {
  return (
    <aside className="rounded-xl border bg-card p-4 space-y-2 text-xs text-muted-foreground" data-testid="spellbook-note">
      <p className="flex flex-wrap items-center gap-1">
        <ProvenanceBadge provenance={PROVENANCE.client} />
        {SPELLBOOK_COPY.noteClient(clientBuild)}
      </p>
      <p>{SPELLBOOK_COPY.noteClassic}</p>
    </aside>
  );
}
