import { useTheme } from "@platform/mobile";
import { Text } from "react-native";

interface GuildTitlePipProps {
  label: string;
  color: string;
}

/** The small outlined word on a title ("This week", "First"). */
export default function GuildTitlePip({ label, color }: GuildTitlePipProps) {
  const { spacing, fontSize } = useTheme();
  return (
    <Text style={{ borderWidth: 1, borderColor: color, borderRadius: spacing.md, paddingHorizontal: spacing.xs, fontSize: fontSize.xs, fontWeight: "600", color, textTransform: "uppercase" }}>
      {label}
    </Text>
  );
}
