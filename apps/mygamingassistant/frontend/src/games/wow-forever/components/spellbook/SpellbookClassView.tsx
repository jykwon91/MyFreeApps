import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import SpellbookNote from "@/games/wow-forever/components/spellbook/SpellbookNote";
import SpellbookSkeleton from "@/games/wow-forever/components/spellbook/SpellbookSkeleton";
import SpellbookView from "@/games/wow-forever/components/spellbook/SpellbookView";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { useSpellbookClass } from "@mygamingassistant/api-client/wow/hooks/useSpellbookClass";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";

/** One class's spellbook once its file (its own chunk) has loaded. */
export default function SpellbookClassView({ classId }: { classId: WowClassId }) {
  const state = useSpellbookClass(classId);
  if (state.status === "loading") return <SpellbookSkeleton />;
  if (state.status === "error") {
    return <LoadErrorRetry message={SPELLBOOK_COPY.loadError} onRetry={state.retry} retrying={state.retrying} />;
  }
  return (
    <>
      <SpellbookView key={classId} data={state.data} />
      <SpellbookNote clientBuild={state.data.clientBuild} />
    </>
  );
}
