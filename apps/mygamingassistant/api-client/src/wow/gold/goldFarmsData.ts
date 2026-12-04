import goldFarmsJson from "../data/gold/classic/goldFarms.json";
import { decodeGoldFarms, type GoldFarm } from "./goldFarms";
import type { GoldFarmsFile } from "./goldFarmsFile";

let decoded: GoldFarm[] | null = null;

/** Every farm, decoded once — bundled with the Making gold page. */
export function goldFarms(): readonly GoldFarm[] {
  decoded ??= decodeGoldFarms(goldFarmsJson as unknown as GoldFarmsFile);
  return decoded;
}
