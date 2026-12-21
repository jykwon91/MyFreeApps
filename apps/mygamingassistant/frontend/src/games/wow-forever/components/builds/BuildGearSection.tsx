import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import BuildPickExtra from "@/games/wow-forever/components/builds/BuildPickExtra";
import WhereToGoSection from "@/games/wow-forever/components/builds/WhereToGoSection";
import GearFootnotes from "@/games/wow-forever/components/gear/GearFootnotes";
import GearSlotCard from "@/games/wow-forever/components/gear/GearSlotCard";
import GearSlotsSkeleton from "@/games/wow-forever/components/gear/GearSlotsSkeleton";
import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import { useBuildRanking } from "@mygamingassistant/api-client/wow/hooks/useBuildRanking";
import type { SearchStat } from "@mygamingassistant/api-client/wow/lib/builds/statSearchWeights";
import type { PlaystyleId } from "@mygamingassistant/api-client/wow/types/builds/playstyleId";
import type { GearDataState } from "@mygamingassistant/api-client/wow/types/gearDataState";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";

interface BuildGearSectionProps {
  settings: GearSettings;
  state: GearDataState;
  playstyle: PlaystyleId;
  stat: SearchStat;
}

/** The playstyle's gear: where to go for it, then every slot's list. */
export default function BuildGearSection({ settings, state, playstyle, stat }: BuildGearSectionProps) {
  const { level } = settings;
  const { ranking, choices, seeker, leveling } = useBuildRanking(settings, state, playstyle, stat);

  if (level === null || !seeker) return <EmptyStateNote message={BUILDS_COPY.enterLevel} />;
  if (state.status === "error") {
    return <LoadErrorRetry message={BUILDS_COPY.itemsLoadError} onRetry={state.retry} retrying={state.retrying} />;
  }
  if (!ranking || state.status !== "ready") return <GearSlotsSkeleton classId={settings.classId} />;
  if (!ranking.slots.some((s) => s.top.length > 0 || s.nextUpgrade || s.unknownEpics.length > 0)) return <EmptyStateNote message={BUILDS_COPY.noItems} />;

  return (
    <div className="space-y-8">
      {choices.length > 0 ? <WhereToGoSection slots={choices} seeker={seeker} /> : null}
      <section aria-labelledby="gear-by-slot" className="space-y-3">
        <h2 id="gear-by-slot" className="text-lg font-semibold">
          {BUILDS_COPY.gearBySlotHeading}
        </h2>
        <div data-testid="gear-slot-grid" className="grid gap-4 sm:grid-cols-2">
          {ranking.slots.map((slot) => (
            <GearSlotCard
              key={slot.group.id}
              result={slot}
              itemExtra={(r) => <BuildPickExtra item={r.item} faction={settings.faction} level={level} />}
            />
          ))}
        </div>
        <p className="text-sm text-muted-foreground">{BUILDS_COPY.suffixNote}</p>
        <GearFootnotes
          leveling={leveling}
          unknownLevelCount={ranking.unknownLevelCount}
          clientBuild={state.gear.clientBuild}
          levelingWeights={playstyle === "spec"}
        />
      </section>
    </div>
  );
}
