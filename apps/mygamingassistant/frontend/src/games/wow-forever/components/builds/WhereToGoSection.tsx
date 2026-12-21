import { useMemo } from "react";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import PlaceGroupCard from "@/games/wow-forever/components/builds/PlaceGroupCard";
import PlacesSkeleton from "@/games/wow-forever/components/builds/PlacesSkeleton";
import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import { useItemPlaces } from "@mygamingassistant/api-client/wow/hooks/useItemPlaces";
import { groupPlaces } from "@mygamingassistant/api-client/wow/lib/builds/groupPlaces";
import type { PlaceSeeker } from "@mygamingassistant/api-client/wow/types/builds/placeSeeker";
import type { SlotChoices } from "@mygamingassistant/api-client/wow/types/builds/slotChoices";

interface WhereToGoSectionProps {
  slots: readonly SlotChoices[];
  seeker: PlaceSeeker;
}

/** The best items you can get, grouped by where you get them, so one trip covers several. */
export default function WhereToGoSection({ slots, seeker }: WhereToGoSectionProps) {
  const state = useItemPlaces(slots, seeker);
  const groups = useMemo(() => (state.status === "ready" ? groupPlaces(state.picks) : []), [state]);

  return (
    <section aria-labelledby="where-to-go" className="space-y-3">
      <div className="space-y-1">
        <h2 id="where-to-go" className="text-lg font-semibold">
          {BUILDS_COPY.whereToGoHeading}
        </h2>
        <p className="text-sm text-muted-foreground">{BUILDS_COPY.whereToGoIntro}</p>
      </div>
      {state.status === "loading" ? <PlacesSkeleton /> : null}
      {state.status === "error" ? (
        <LoadErrorRetry message={BUILDS_COPY.whereToGoLoadError} onRetry={state.retry} retrying={state.retrying} />
      ) : null}
      {state.status === "ready" ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {groups.map((group) => (
            <PlaceGroupCard key={`${group.kind}:${group.place}`} group={group} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
