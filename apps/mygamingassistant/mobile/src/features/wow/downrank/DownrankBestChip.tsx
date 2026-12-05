import { useTheme } from "@platform/mobile";
import type { LucideIcon } from "lucide-react-native";
import { Text, View } from "react-native";
import { DOWNRANK_CHIP_ICON_SIZE } from "../../../constants/wowDownrank";

interface DownrankBestChipProps {
  icon: LucideIcon;
  label: string;
}

export default function DownrankBestChip({ icon: Icon, label }: DownrankBestChipProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.md, backgroundColor: colors.muted }}
    >
      <Icon color={colors.foreground} size={DOWNRANK_CHIP_ICON_SIZE} />
      <Text style={{ fontSize: fontSize.xs, fontWeight: "600", color: colors.foreground }}>{label}</Text>
    </View>
  );
}
