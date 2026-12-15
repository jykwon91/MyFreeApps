import { useMemo, useState } from "react";
import clsx from "clsx";
import GuildMatchCard from "@/games/wow-forever/components/guild/GuildMatchCard";
import GuildMatchCardsSkeleton from "@/games/wow-forever/components/guild/GuildMatchCardsSkeleton";
import GuildResistAbout from "@/games/wow-forever/components/guild/GuildResistAbout";
import GuildResistFight from "@/games/wow-forever/components/guild/GuildResistFight";
import { GUILD_PROFESSION_CHIP, GUILD_PROFESSION_CHIP_ON } from "@mygamingassistant/api-client/wow/data/guild/guildStyles";
import { GUILD_RESIST_TEXT, RESIST_SCHOOL_LABELS } from "@mygamingassistant/api-client/wow/data/guild/guildResistConfig";
import { RESIST_FIGHT_BY_SCHOOL, RESIST_FIGHTS } from "@mygamingassistant/api-client/wow/data/guild/resistFightsData";
import { resistPicks } from "@mygamingassistant/api-client/wow/lib/guild/sim/resistPicks";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import type { CraftingFile } from "@mygamingassistant/api-client/wow/types/crafting";
import type { GuildHelpMember } from "@mygamingassistant/api-client/wow/types/guild/guildHelpMember";
import type { GuildMatch } from "@mygamingassistant/api-client/wow/types/guild/guildMatch";
import type { GuildSlotOptions } from "@mygamingassistant/api-client/wow/types/guild/guildSlotOptions";
import type { GuildSimMember } from "@mygamingassistant/api-client/wow/types/guild/sim/guildSimMember";
import type { SimResistSchool } from "@mygamingassistant/api-client/wow/types/guild/sim/simResistSchool";

interface GuildResistSectionProps {
  members: readonly GuildHelpMember[];
  simulated: ReadonlyMap<string, GuildSimMember>;
  craftingFiles: ReadonlyMap<number, Pick<CraftingFile, "recipes">>;
  itemsById: ReadonlyMap<number, ClientItem>;
  crafters: readonly GuildHelpMember[];
  /** The tab's type and member filters. */
  keep: (slot: GuildSlotOptions) => boolean;
  costOf: (match: GuildMatch) => number | null;
  capCopper: number | null;
  limitGold: number | null;
  capLoading: boolean;
  prices: AuctionPrices | undefined;
}

/** The Help tab's resistance fights, apart from the usual ranking: one school at a time, its fight and its cards. */
export default function GuildResistSection(props: GuildResistSectionProps) {
  const { members, simulated, craftingFiles, itemsById, crafters, keep, costOf, capCopper } = props;
  const [school, setSchool] = useState<SimResistSchool>(RESIST_FIGHTS.schools[0].school);
  const fight = RESIST_FIGHT_BY_SCHOOL[school];
  // A member with nothing to try for a school has no fight for it, but a stored empty one says the same.
  const anyResults = [...simulated.values()].some((member) =>
    member.resistance.some((entry) => entry.school === school && entry.slots.length > 0),
  );
  const picks = useMemo(
    () => resistPicks(school, members, simulated, craftingFiles, itemsById, crafters, keep, costOf, capCopper).picks,
    [school, members, simulated, craftingFiles, itemsById, crafters, keep, costOf, capCopper],
  );
  const emptyText = anyResults ? GUILD_RESIST_TEXT.noneForFilter : GUILD_RESIST_TEXT.noResults;

  return (
    <section className="space-y-3 rounded-xl border bg-card/50 p-3 sm:p-4" aria-label={GUILD_RESIST_TEXT.heading} data-testid="guild-resist">
      <h2 className="text-lg font-semibold">{GUILD_RESIST_TEXT.heading}</h2>
      <p className="text-sm text-muted-foreground">{GUILD_RESIST_TEXT.intro}</p>
      <div role="group" aria-label={GUILD_RESIST_TEXT.schoolLabel} className="flex flex-wrap gap-2" data-testid="guild-resist-schools">
        {RESIST_FIGHTS.schools.map((entry) => (
          <button
            key={entry.school}
            type="button"
            aria-pressed={school === entry.school}
            onClick={() => setSchool(entry.school)}
            className={clsx(GUILD_PROFESSION_CHIP, school === entry.school && GUILD_PROFESSION_CHIP_ON)}
          >
            {RESIST_SCHOOL_LABELS[entry.school]}
          </button>
        ))}
      </div>
      <GuildResistFight fight={fight} />
      {props.capLoading && <GuildMatchCardsSkeleton testId="guild-resist-cards-skeleton" />}
      {!props.capLoading && picks.length === 0 && (
        <p className="py-4 text-center text-sm text-muted-foreground" data-testid="guild-resist-empty">{emptyText}</p>
      )}
      {!props.capLoading && picks.length > 0 && (
        <ul className="space-y-2" aria-label={`${picks.length} resistance upgrades`} data-testid="guild-resist-list">
          {picks.map((pick) => (
            <GuildMatchCard
              key={`${pick.best.type}-${pick.best.beneficiary.slug}-${pick.best.slot.blizzard_slot}`}
              pick={pick}
              prices={props.prices}
              limitGold={props.limitGold}
            />
          ))}
        </ul>
      )}
      <GuildResistAbout />
    </section>
  );
}
