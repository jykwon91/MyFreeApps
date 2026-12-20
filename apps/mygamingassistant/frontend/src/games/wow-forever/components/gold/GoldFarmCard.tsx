import { Link } from "react-router-dom";
import ItemNameList from "@/games/wow-forever/components/shared/ItemNameList";
import GoldAuctionValue from "@/games/wow-forever/components/gold/GoldAuctionValue";
import { directionsHref } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { GoldFarm } from "@mygamingassistant/api-client/wow/gold/goldFarms";
import { farmPlaceLine, farmRate } from "@mygamingassistant/api-client/wow/lib/gold/farmCardText";
import { farmLines } from "@mygamingassistant/api-client/wow/lib/gold/farmLines";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { FarmPart } from "@mygamingassistant/api-client/wow/types/gold/farmPart";

interface GoldFarmCardProps {
  farm: GoldFarm;
  rank: number;
  skinning: boolean;
  /** Null while loading, or when the prices didn't load: no auction values then. */
  prices: AuctionPrices | null;
}

function Part({ part }: { part: FarmPart }) {
  if (part.kind === "auction") return <GoldAuctionValue copper={part.copper} />;
  const content = part.kind === "item" ? <ItemNameList items={[part.item]} /> : part.text;
  return part.strong ? <span className="font-medium">{content}</span> : <>{content}</>;
}

/** One farm spot: who to kill, where, and what an hour of it is worth. */
export default function GoldFarmCard({ farm, rank, skinning, prices }: GoldFarmCardProps) {
  const rate = farmRate(farm, skinning, prices);
  return (
    <li className="rounded-xl border bg-card p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 space-y-0.5">
          <h3 className="font-semibold">
            <span className="text-muted-foreground">{rank}.</span> {farm.name}
          </h3>
          <p className="text-sm text-muted-foreground">{farmPlaceLine(farm)}</p>
        </div>
        <div className="sm:text-right">
          <p className="text-lg font-semibold tabular-nums">{rate.headline}</p>
          <p className="text-xs text-muted-foreground">{rate.basis}</p>
        </div>
      </div>
      <ul className="text-sm space-y-1">
        {farmLines(farm, skinning, prices).map((line) => (
          <li key={line.id} className={line.muted ? "text-muted-foreground" : undefined}>
            {line.parts.map((part, i) => (
              <Part key={i} part={part} />
            ))}
          </li>
        ))}
      </ul>
      <Link
        to={directionsHref({ zoneId: farm.zoneId, x: farm.x, y: farm.y })}
        className="inline-flex min-h-[44px] sm:min-h-0 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        Directions on the World Map
      </Link>
    </li>
  );
}
