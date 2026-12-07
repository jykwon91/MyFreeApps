import ChangeFeedBody from "@/games/wow-forever/components/changes/ChangeFeedBody";
import ChangeFeedNote from "@/games/wow-forever/components/changes/ChangeFeedNote";
import ChangeFiltersBar from "@/games/wow-forever/components/changes/ChangeFiltersBar";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { CHANGES_COPY } from "@mygamingassistant/api-client/wow/data/changes/changesCopy";
import { useChangeFilters } from "@mygamingassistant/api-client/wow/hooks/useChangeFilters";
import { useDocumentTitle } from "@/games/wow-forever/hooks/useDocumentTitle";

/** /wow-forever/changes — what WoW Forever changed from Classic, worked out from the two clients' game files. */
export default function WowChangesPage() {
  useDocumentTitle(`${CHANGES_COPY.title} · WoW Forever`);
  const [filters, setFilters] = useChangeFilters();
  return (
    <div className="p-4 sm:p-8 space-y-4 max-w-4xl">
      <WowPageHeader
        title={CHANGES_COPY.title}
        subtitle={CHANGES_COPY.subtitle}
        backTo="/wow-forever"
        backLabel="Back to WoW Forever"
      />
      <ChangeFeedNote />
      <ChangeFiltersBar filters={filters} onChange={setFilters} />
      <ChangeFeedBody filters={filters} />
    </div>
  );
}
