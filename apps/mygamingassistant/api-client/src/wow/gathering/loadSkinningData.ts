import { decodeSkinning } from "./decodeSkinning";
import { loadZoneById } from "./loadZoneById";
import type { MobGatheringGuide } from "../types/gathering/mobGatheringGuide";
import type { SkinningData } from "../types/gathering/skinningData";

/** The guide's mob file (Classic levels, spawns and skins) and Forever's zones. */
export async function loadSkinningData(guide: MobGatheringGuide): Promise<SkinningData> {
  const [file, zoneById] = await Promise.all([guide.load(), loadZoneById()]);
  return { ...decodeSkinning(file), zoneById };
}
