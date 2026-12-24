import { RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";
import { countLabel } from "@mygamingassistant/api-client/wow/lib/raidLabels";
import type { RaidRoleCount } from "@mygamingassistant/api-client/wow/types/raid";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import RaidIcon from "./RaidIcon";

interface RaidRoleChipsProps {
  roles: RaidRoleCount[];
  iconsVersion: string;
}

/** The role row above the columns ("Tanks 2/2 · Melee 6 · Ranged 4 · Healers 2"), with the post's counts. */
export default function RaidRoleChips({ roles, iconsVersion }: RaidRoleChipsProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View accessibilityLabel={RAID_PAGE_COPY.rolesLabel} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {roles.map((role) => (
        <View
          accessible
          accessibilityLabel={`${role.label} ${countLabel(role.count, role.limit)}`}
          key={role.role}
          style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderWidth: 1, borderRadius: radius.full, borderColor: colors.border, backgroundColor: colors.card }}
        >
          <RaidIcon name={role.icon} version={iconsVersion} />
          <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{role.label}</Text>
          <Text style={{ fontSize: fontSize.sm, fontWeight: "700", color: colors.foreground }}>{countLabel(role.count, role.limit)}</Text>
        </View>
      ))}
    </View>
  );
}
