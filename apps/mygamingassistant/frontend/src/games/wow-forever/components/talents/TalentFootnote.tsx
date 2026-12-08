import { TALENTS_COPY } from "@mygamingassistant/api-client/wow/data/talents/talentsCopy";

/** Where the talent trees come from. */
export default function TalentFootnote({ apiBuild }: { apiBuild: string }) {
  return (
    <aside className="rounded-xl border bg-card p-4 space-y-2 text-xs text-muted-foreground" data-testid="talent-footnote">
      <p>{TALENTS_COPY.footnoteSource(apiBuild)}</p>
      <p>{TALENTS_COPY.footnoteChanges}</p>
    </aside>
  );
}
