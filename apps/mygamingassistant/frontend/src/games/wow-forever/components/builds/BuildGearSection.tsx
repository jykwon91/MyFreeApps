import { useMemo } from "react";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import BuildPickExtra from "@/games/wow-forever/components/builds/BuildPickExtra";
import WhereToGoSection from "@/games/wow-forever/components/builds/WhereToGoSection";
import GearFootnotes from "@/games/wow-forever/components/gear/GearFootnotes";
import GearSlotCard from "@/games/wow-forever/components/gear/GearSlotCard";
import GearSlotsSkeleton from "@/games/wow-forever/components/gear/GearSlotsSkeleton";
import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import { useCharacterSkills } from "@mygamingassistant/api-client/wow/hooks/useCharacterSkills";
import { PRE_RAID_LEVEL } from "@mygamingassistant/api-client/wow/data/gear/gearPageConfig";
import { rankLeveling, rankPreRaid } from "@mygamingassistant/api-client/wow/gear/rankGear";
import { playstyleScorer } from "@mygamingassistant/api-client/wow/lib/builds/playstyleScorer";
import type { SearchStat } from "@mygamingassistant/api-client/wow/lib/builds/statSearchWeights";
import { slotChoices } from "@mygamingassistant/api-client/wow/lib/builds/slotChoices";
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
  const leveling = level !== null && level < PRE_RAID_LEVEL;

  const skills = useCharacterSkills(settings.classId);
  const ranking = useMemo(() => {
    if (state.status !== "ready" || level === null) return null;
    const score = playstyleScorer(playstyle, settings, leveling, stat);
    if (leveling) return rankLeveling(state.list.items, state.gear, settings, level, score, skills);
    return rankPreRaid(state.list.items, state.gear, settings, score);
  }, [state, settings, level, leveling, playstyle, stat, skills]);
  const choices = useMemo(() => (ranking ? slotChoices(ranking) : []), [ranking]);
  const { faction, classId } = settings;
  const seeker = useMemo(() => (level === null ? null : { faction, classId, level }), [faction, classId, level]);

  if (level === null || !seeker) return <EmptyStateNote message="Enter your level to see the gear you can wear and where to get it." />;
  if (state.status === "error") {
    return <LoadErrorRetry message="Couldn't load the item list. Check your connection and try again." onRetry={state.retry} retrying={state.retrying} />;
  }
  if (!ranking || state.status !== "ready") return <GearSlotsSkeleton classId={settings.classId} />;
  if (!ranking.slots.some((s) => s.top.length > 0 || s.nextUpgrade || s.unknownEpics.length > 0)) return <EmptyStateNote message="No item you can wear has this yet. Try another stat or a higher level." />;

  return (
    <div className="space-y-8">
      {choices.length > 0 ? <WhereToGoSection slots={choices} seeker={seeker} /> : null}
      <section aria-labelledby="gear-by-slot" className="space-y-3">
        <h2 id="gear-by-slot" className="text-lg font-semibold">
          Gear by slot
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
        <p className="text-sm text-muted-foreground">
          Items with random &quot;of the …&quot; suffixes aren&apos;t ranked, because their stats vary. Look for &quot;of the Bear&quot; or
          &quot;of the Whale&quot; ones on the auction house for extra Stamina.
        </p>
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
