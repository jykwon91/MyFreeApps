import ItemNameList from "@/games/wow-forever/components/shared/ItemNameList";
import GoldAuctionValue from "@/games/wow-forever/components/gold/GoldAuctionValue";
import type { FarmPart } from "@mygamingassistant/api-client/wow/types/gold/farmPart";

/** One piece of a farm card's line: words, an item with its icon, or what the auction house pays. */
export default function GoldFarmPart({ part }: { part: FarmPart }) {
  if (part.kind === "auction") return <GoldAuctionValue copper={part.copper} />;
  const content = part.kind === "item" ? <ItemNameList items={[part.item]} /> : part.text;
  return part.strong ? <span className="font-medium">{content}</span> : <>{content}</>;
}
