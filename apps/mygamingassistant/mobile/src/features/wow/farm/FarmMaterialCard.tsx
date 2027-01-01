import { FARM_MATERIAL_NOTES, FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { farmSectionLayout } from "@mygamingassistant/api-client/wow/lib/farm/farmSectionLayout";
import { farmNeededText, farmNeedText } from "@mygamingassistant/api-client/wow/lib/farm/farmText";
import { farmVerdict } from "@mygamingassistant/api-client/wow/lib/farm/farmVerdict";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { FarmLookup } from "@mygamingassistant/api-client/wow/types/farm/farmLookup";
import type { FarmMaterial } from "@mygamingassistant/api-client/wow/types/farm/farmMaterial";
import { FARM_METHOD } from "@mygamingassistant/api-client/wow/types/farm/farmMethod";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import type { ComponentRef } from "react";
import { Text, View } from "react-native";
import { FARM_MATERIAL_ICON_SIZE, FARM_TEST_IDS } from "../../../constants/wowFarm";
import GameIcon from "../shared/GameIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import FarmCraftInfo from "./FarmCraftInfo";
import Disclosure from "../shared/Disclosure";
import FarmOtherDrops from "./FarmOtherDrops";
import FarmOtherSources from "./FarmOtherSources";
import FarmRankedMobs from "./FarmRankedMobs";

interface FarmMaterialCardProps {
  material: FarmMaterial;
  farm: FarmLookup;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
  fitsOnly: boolean;
  icons: WowIconFile | null;
  onJump: (itemId: number) => void;
  /** Gets the name above the card, which a jump here hands the screen reader's focus to. */
  headingRef: (node: ComponentRef<typeof Text> | null) => void;
}

/** One material: how many, the short answer, then every way to get it. */
export default function FarmMaterialCard({ material, farm, faction, zoneId, level, fitsOnly, icons, onJump, headingRef }: FarmMaterialCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { id, name, drop, craft, sources } = material;
  const { method, hasRanked, hasOtherSources, mobsFirst, mobsAside, othersOpen } = farmSectionLayout(material, faction);
  const note = FARM_MATERIAL_NOTES[id];
  const neededText = farmNeededText(material);
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const ranked = hasRanked && drop ? <FarmRankedMobs drop={drop} faction={faction} farm={farm} fitsOnly={fitsOnly} level={level} material={material} /> : null;
  const otherSources = hasOtherSources ? <FarmOtherSources faction={faction} level={level} sources={sources} zoneId={zoneId} /> : null;
  return (
    <View
      style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={FARM_TEST_IDS.material}
    >
      <View style={{ gap: spacing.xs }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <GameIcon icon={icons ? itemIcon(id, icons) : null} kind="item" size={FARM_MATERIAL_ICON_SIZE} />
          <Text accessibilityRole="header" ref={headingRef} style={{ flex: 1, fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
            {name}
          </Text>
        </View>
        <Text style={muted}>{farmNeedText(material.need)}</Text>
        {neededText ? <Text style={muted}>{neededText}</Text> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }} testID={FARM_TEST_IDS.verdict}>
            {farmVerdict(material, { faction, zoneId, level }, fitsOnly)}
          </Text>
          {method === FARM_METHOD.unknown || method === FARM_METHOD.make ? null : <ProvenanceBadge provenance={PROVENANCE.classic} />}
        </View>
        {note ? (
          <View>
            <Text style={muted}>{note.text}</Text>
            <WowLink href={note.to}>{(open) => <TextLink label={note.linkLabel} onPress={open} />}</WowLink>
          </View>
        ) : null}
      </View>
      {craft ? <FarmCraftInfo craft={craft} icons={icons} material={material} onJump={onJump} /> : null}
      {mobsFirst ? ranked : null}
      {otherSources}
      {!mobsFirst && ranked && !mobsAside ? ranked : null}
      {ranked && mobsAside ? <Disclosure label={FARM_TEXT.vendorMobs}>{ranked}</Disclosure> : null}
      {drop ? <FarmOtherDrops defaultOpen={othersOpen} drop={drop} faction={faction} farm={farm} key={faction} level={level} /> : null}
    </View>
  );
}
