import type { Game, LineupPackage } from "@mygamingassistant/api-client/types/game";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { IN_APP_LINK_GLYPH } from "../../constants/gameBoard";
import { lineupCountLabel, packageSideLabel } from "../../utils/packageFilters";

interface PackageCardProps {
  pkg: LineupPackage;
  game: Game | undefined;
  onPress: () => void;
}

/** One package: its name, then its game, side and how many lineups it holds. */
export default function PackageCard({ pkg, game, onPress }: PackageCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const details = [game?.name, packageSideLabel(pkg.side, game), lineupCountLabel(pkg.lineup_ids.length)].filter(Boolean).join(" · ");
  return (
    <Pressable
      accessibilityLabel={`${pkg.name}, ${details}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        padding: spacing.lg,
        borderWidth: 1,
        borderRadius: radius.md,
        borderColor: colors.border,
        backgroundColor: pressed ? colors.muted : colors.card,
      })}
    >
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Text style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>{pkg.name}</Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{details}</Text>
      </View>
      <Text importantForAccessibility="no" style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>
        {IN_APP_LINK_GLYPH}
      </Text>
    </Pressable>
  );
}
