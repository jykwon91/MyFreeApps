import { CAMP_BLUEPRINT_DROPS } from "@mygamingassistant/api-client/wow/data/professions/crafting/campBlueprintDrops";
import { CAMP_OBJECTS_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/campObjectsText";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { RecipeLearn } from "@mygamingassistant/api-client/wow/types/crafting";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSION_CHIP_ICON_SIZE } from "../../../constants/wowProfessions";
import GameIcon from "../shared/GameIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import { useWowIconFileContext } from "../shared/wowIconFileContext";

interface CampObjectLearnProps {
  learn: RecipeLearn;
  professionLabel: string;
}

/** How to learn a camp object: its Blueprint (game files) and who drops it (player guides), or the trainer. */
export default function CampObjectLearn({ learn, professionLabel }: CampObjectLearnProps) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  const text = { fontSize: fontSize.sm, color: colors.foreground };
  if (learn.source !== "item") {
    return (
      <Text style={text}>
        {`${CAMP_OBJECTS_TEXT.trainer(professionLabel)} `}
        <ProvenanceBadge detail={CAMP_OBJECTS_TEXT.trainerDetail} provenance={PROVENANCE.unconfirmed} />
      </Text>
    );
  }
  const drop = CAMP_BLUEPRINT_DROPS[learn.itemId];
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
        <GameIcon icon={icons ? itemIcon(learn.itemId, icons) : null} kind="item" size={PROFESSION_CHIP_ICON_SIZE} />
        <Text style={{ ...text, fontWeight: "600" }}>{CAMP_OBJECTS_TEXT.blueprint(learn.item, learn.skill)}</Text>
        <ProvenanceBadge provenance={PROVENANCE.client} />
      </View>
      {drop ? (
        <Text style={text}>
          {`${CAMP_OBJECTS_TEXT.dropsFrom(drop.boss, drop.place)} `}
          <ProvenanceBadge detail={CAMP_OBJECTS_TEXT.dropDetail} provenance={PROVENANCE.unconfirmed} />
        </Text>
      ) : (
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{CAMP_OBJECTS_TEXT.dropUnknown}</Text>
      )}
    </View>
  );
}
