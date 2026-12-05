import type { DownrankFigure } from "@mygamingassistant/api-client/wow/types/downrank/downrankFigure";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";

interface DownrankFigureCellProps {
  figure: DownrankFigure;
  color: string;
}

/** Half a row: a figure under what it is, read out as one. */
export default function DownrankFigureCell({ figure, color }: DownrankFigureCellProps) {
  const { colors, fontSize } = useTheme();
  return (
    <View accessibilityLabel={`${figure.term}: ${figure.value}`} accessible style={{ width: "50%" }}>
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{figure.term}</Text>
      <Text style={{ fontSize: fontSize.lg, fontWeight: "600", fontVariant: ["tabular-nums"], color }}>{figure.value}</Text>
    </View>
  );
}
