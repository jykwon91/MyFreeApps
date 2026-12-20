import RestoreMageRow from "@/games/wow-forever/components/food/RestoreMageRow";
import RestoreOptionRow from "@/games/wow-forever/components/food/RestoreOptionRow";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { reagentSourcesFor } from "@mygamingassistant/api-client/wow/data/food/recipeSourceData";
import type { RestoreChoices } from "@mygamingassistant/api-client/wow/types/restoreChoices";
import type { RestoreTrack } from "@mygamingassistant/api-client/wow/types/restoreTrack";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { restoreOptionKey } from "@mygamingassistant/api-client/wow/food/restoreOptionKey";

const TITLE: Record<RestoreTrack, string> = { food: "Food", drink: "Drink" };
const SUBTITLE: Record<RestoreTrack, string> = { food: "Gives health back while you sit", drink: "Gives mana back while you sit" };

interface RestoreSectionProps {
  track: RestoreTrack;
  choices: RestoreChoices;
  faction: PlayerFaction;
}

/** One column of the page: a Mage's free one first, then more ways to get it, cheapest first. */
export default function RestoreSection({ track, choices, faction }: RestoreSectionProps) {
  const { prices } = useAuctionPrices();
  const empty = choices.mage === null && choices.others.length === 0;
  return (
    <section aria-labelledby={`restore-${track}`} className="space-y-2" data-testid={`restore-${track}`}>
      <div>
        <h2 id={`restore-${track}`} className="text-base font-semibold">
          {TITLE[track]}
        </h2>
        <p className="text-xs text-muted-foreground">{SUBTITLE[track]}</p>
      </div>
      {empty ? <p className="text-sm text-muted-foreground">Nothing at your level yet.</p> : null}
      <ol className="space-y-2">
        {choices.mage ? <RestoreMageRow option={choices.mage} track={track} /> : null}
        {choices.others.map((o) => (
          <RestoreOptionRow
            key={restoreOptionKey(o)}
            option={o}
            track={track}
            faction={faction}
            sources={reagentSourcesFor(o.id)}
            auctionCopper={prices ? auctionCopper(prices, o.id) : null}
          />
        ))}
      </ol>
    </section>
  );
}
