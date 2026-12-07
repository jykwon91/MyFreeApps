import FoodMobRow from "@/games/wow-forever/components/food/detail/FoodMobRow";
import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { hostileGroundLabel, levelRange, mobsForLevel, notAFarmLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { DropSource } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface ItemDropSectionProps {
  drop: DropSource;
  faction: PlayerFaction;
  level: number | null;
}

/**
 * Open-world drops: every named mob that drops it (best to farm at your level
 * first, each with its chance and Directions), then a random world drop's level
 * range. Gear drops are rare, so unlike the food pages a low chance still lists the mobs.
 */
export default function ItemDropSection({ drop, faction, level }: ItemDropSectionProps) {
  const ranked = mobsForLevel(drop.mobs, level);
  return (
    <div className="space-y-2">
      {ranked.length ? (
        <ul className="space-y-2" aria-label={ITEM_SOURCES_COPY.mobsThatDropIt}>
          {ranked.map(({ mob, tooHigh }) => (
            <FoodMobRow
              key={mob.name}
              mob={mob}
              warning={mob.spot ? hostileGroundLabel(mob.spot, faction) : ""}
              note={notAFarmLabel(mob) || (tooHigh && level !== null ? ITEM_SOURCES_COPY.tooHighFor(level) : "")}
            />
          ))}
        </ul>
      ) : null}
      {drop.more > 0 ? <p className="text-xs text-muted-foreground">{ITEM_SOURCES_COPY.andMoreMobs(drop.more)}</p> : null}
      {drop.world ? (
        <p className="text-sm">{ITEM_SOURCES_COPY.worldDrop(levelRange(drop.levels), drop.zones)}</p>
      ) : null}
    </div>
  );
}
