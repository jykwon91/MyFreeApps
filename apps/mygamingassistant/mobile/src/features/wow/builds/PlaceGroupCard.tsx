import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import { PASSED_OVER_REASONS } from "@mygamingassistant/api-client/wow/data/builds/passedOverReasons";
import { PLACE_KINDS } from "@mygamingassistant/api-client/wow/data/builds/placeKindLabels";
import type { PlaceGroup } from "@mygamingassistant/api-client/wow/types/builds/placeGroup";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { BUILDS_ICON_SIZE, BUILDS_TEST_IDS } from "../../../constants/wowBuilds";
import ItemNameWithIcon from "../items/ItemNameWithIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";

/** One trip: a place, and everything on your list it gives. */
export default function PlaceGroupCard({ group }: { group: PlaceGroup }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const kind = PLACE_KINDS.find((each) => each.id === group.kind);
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={BUILDS_TEST_IDS.placeGroup}>
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          {group.place}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          {kind ? <Chip label={kind.label} /> : null}
          {kind?.tag ? <ProvenanceBadge {...kind.tag} /> : null}
        </View>
      </View>
      {group.picks.map((pick) => (
        <View key={pick.item.id} style={{ gap: spacing.xs }} testID={BUILDS_TEST_IDS.placePick}>
          <ItemNameWithIcon itemId={pick.item.id} name={pick.item.name} size={BUILDS_ICON_SIZE} />
          <Text style={small}>{pick.slotLabel}</Text>
          <Text style={small}>{pick.where.detail}</Text>
          {pick.needs.map((need) => (
            <Text key={need} style={small}>
              {need}
            </Text>
          ))}
          {pick.passedOver ? <Text style={small}>{BUILDS_COPY.passedOver(pick.passedOver.name, PASSED_OVER_REASONS[pick.passedOver.why])}</Text> : null}
        </View>
      ))}
    </View>
  );
}
