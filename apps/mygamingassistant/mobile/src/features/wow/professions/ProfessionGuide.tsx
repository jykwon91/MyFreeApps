import type { GuideProfession } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { isCraftingProfession, isGatheringProfession } from "@mygamingassistant/api-client/wow/lib/guideProfession";
import GatheringGuide from "../gathering/GatheringGuide";
import CraftingGuide from "./CraftingGuide";
import SecondaryGuide from "./SecondaryGuide";

/** The guide for the picked profession: crafting, gathering or secondary. Keyed by profession, so nothing typed for one carries over to the next. */
export default function ProfessionGuide({ profession }: { profession: GuideProfession }) {
  const [player] = usePlayerSettings();
  if (isCraftingProfession(profession)) return <CraftingGuide faction={player.faction} key={profession} level={player.level} position={player.position} profession={profession} zoneId={player.zoneId} />;
  if (isGatheringProfession(profession)) return <GatheringGuide faction={player.faction} key={profession} level={player.level} profession={profession} zoneId={player.zoneId} />;
  return <SecondaryGuide faction={player.faction} key={profession} profession={profession} zoneId={player.zoneId} />;
}
