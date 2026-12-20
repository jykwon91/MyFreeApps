import { clothAuctionPerHour, skinAuctionPerHour } from "../../gold/farmAuctionValue";
import { clothPerHour, formatMoney, oneEvery, type GoldFarm } from "../../gold/goldFarms";
import type { AuctionPrices } from "../../types/auctionPrices";
import type { FarmLine } from "../../types/gold/farmLine";
import type { FarmPart } from "../../types/gold/farmPart";

const text = (value: string, strong = false): FarmPart => ({ kind: "text", text: value, ...(strong ? { strong } : {}) });

/** The lines under a farm card's title: what a kill and an hour of it give, in the order the website prints them. */
export function farmLines(farm: GoldFarm, skinning: boolean, prices: AuctionPrices | null): FarmLine[] {
  const cloth = Math.round(clothPerHour(farm));
  const greens = oneEvery(farm.greensPerKill + farm.bluesPerKill);
  const recipes = oneEvery(farm.recipesPerKill);
  const respawnMin = Math.max(1, Math.round(farm.respawnSec / 60));
  const skin = { id: farm.skinId, name: farm.skin };
  const clothItem = { id: farm.clothId, name: farm.cloth };
  const lines: FarmLine[] = [];

  const kill: FarmPart[] = [text(`Each kill: ${farm.coin > 0 ? `${formatMoney(farm.coin)} coin + ` : ""}${formatMoney(farm.vendor)} of loot to vendor`)];
  if (skinning && farm.skinVendor > 0) kill.push(text(` + ${formatMoney(farm.skinVendor)} of `), { kind: "item", item: skin });
  if (farm.coin <= 0) kill.push(text(" (it drops no coin)"));
  lines.push({ id: "kill", parts: kill });

  if (skinning && farm.skin) {
    const parts: FarmPart[] = [{ kind: "item", item: skin }, text(` you skin: about ${Math.round(farm.killsPerHour)} an hour`)];
    if (prices) parts.push({ kind: "auction", copper: skinAuctionPerHour(farm, prices) });
    lines.push({ id: "skin", parts });
  }
  if (cloth > 0) {
    const parts: FarmPart[] = [text("About "), text(`${cloth} `, true), { kind: "item", item: clothItem, strong: true }, text(" an hour")];
    parts.push(prices ? { kind: "auction", copper: clothAuctionPerHour(farm, prices) } : text(" — keep it, players pay more than a vendor"));
    lines.push({ id: "cloth", parts });
  }
  if (!skinning && farm.skin) {
    const parts: FarmPart[] = [text("Skinnable: "), { kind: "item", item: skin }, text(`, another ${formatMoney(farm.skinVendor * farm.killsPerHour)} an hour at a vendor`)];
    if (prices) parts.push({ kind: "auction", copper: skinAuctionPerHour(farm, prices) });
    lines.push({ id: "skinnable", parts });
  }
  if (greens) lines.push({ id: "greens", parts: [text(`Green or better item: ${greens}`)] });
  if (recipes) lines.push({ id: "recipes", parts: [text(`Recipe: ${recipes}`)] });
  lines.push({
    id: "pack",
    muted: true,
    parts: [text(`${farm.pack} of them close together, back ${respawnMin} min after a kill — about ${farm.killsPerHour} kills an hour`)],
  });
  return lines;
}
