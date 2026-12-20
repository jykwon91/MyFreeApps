import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import { useSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useSelectedCharacter";
import { savedGearSpec } from "@mygamingassistant/api-client/wow/lib/auctionHouse/savedGearSpec";
import { characterClassId } from "@mygamingassistant/api-client/wow/lib/character/characterClassId";
import { verdictScoring } from "@mygamingassistant/api-client/wow/lib/itemCompare/verdictScoring";
import { buildVendorView } from "@mygamingassistant/api-client/wow/lib/vendors/buildVendorView";
import { vendorCountText } from "@mygamingassistant/api-client/wow/lib/vendors/vendorPickText";
import type { VendorDataState } from "@mygamingassistant/api-client/wow/types/vendors/vendorDataState";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { VENDORS_COUNT_ANNOUNCE_DELAY_MS, VENDORS_TEST_IDS } from "../../../constants/wowVendors";
import { useFilterCountAnnouncement } from "../checklists/useFilterCountAnnouncement";
import PvpRankPanel from "./PvpRankPanel";
import VendorSections from "./VendorSections";

interface VendorResultsProps {
  state: Extract<VendorDataState, { status: "ready" }>;
  classId: WowClassId;
  faction: PlayerFaction;
  level: number;
  showAll: boolean;
  /** Whether the reader has changed who they are or the weaker-items switch since the screen opened. */
  hasInteracted: boolean;
}

/** The vendors for this viewer, compared with the selected character's gear when it is their class. */
export default function VendorResults({ state, classId, faction, level, showAll, hasInteracted }: VendorResultsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { character, name } = useSelectedCharacter();
  const sameClass = character !== undefined && characterClassId(character.class_name) === classId;
  const compared = sameClass && character.items.length > 0 ? character : undefined;

  const view = useMemo(() => {
    const specId = savedGearSpec(classId);
    const worn = compared ? { character: compared, scoring: verdictScoring(classId, specId, level, state.list.clientBuild, state.gear) } : null;
    return buildVendorView({ data: state.vendors, list: state.list, gear: state.gear, viewer: { classId, specId, faction, level }, worn, showAll });
  }, [state, classId, faction, level, showAll, compared]);

  useFilterCountAnnouncement(JSON.stringify([classId, faction, level, showAll]), vendorCountText(view), VENDORS_COUNT_ANNOUNCE_DELAY_MS, hasInteracted);

  let comparing: string = VENDOR_TEXT.notCompared;
  if (compared && name) comparing = VENDOR_TEXT.compared(name);
  else if (character && name && !sameClass) comparing = VENDOR_TEXT.characterOtherClass(name);

  return (
    <View style={{ gap: spacing.lg }}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={VENDORS_TEST_IDS.comparing}>
        {comparing}
      </Text>
      <VendorSections view={view} />
      <PvpRankPanel faction={faction} halls={state.vendors.halls} />
    </View>
  );
}
