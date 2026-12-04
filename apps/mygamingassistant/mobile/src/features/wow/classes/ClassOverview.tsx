import type { WowClass } from "@mygamingassistant/api-client/wow/data/classes";
import { CLASS_DETAILS_FILE } from "@mygamingassistant/api-client/wow/data/classes/classDetails";
import { classRolesLabel, resourceLabel } from "@mygamingassistant/api-client/wow/lib/classes/classRoleLabel";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CLASS_HEADER_ICON_SIZE } from "../../../constants/wowClasses";
import GameIcon from "../shared/GameIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";

/** The class's icon, the roles it can fill and the resource it uses. */
export default function ClassOverview({ wowClass }: { wowClass: WowClass }) {
  const { colors, spacing, fontSize } = useTheme();
  // The file is generated, and typed as covering every class by assertion only.
  const resource = CLASS_DETAILS_FILE.classes[wowClass.id]?.resource;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
      <GameIcon icon={classIcon(wowClass.id)} size={CLASS_HEADER_ICON_SIZE} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{classRolesLabel(wowClass)}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          {resource ? <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{resourceLabel(resource)}</Text> : null}
          <ProvenanceBadge provenance={PROVENANCE.client} />
        </View>
      </View>
    </View>
  );
}
