import { placeLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { useWowToneColors } from "../../../hooks/useWowToneColors";

interface SpotLineProps {
  spot: { subzone: string; zoneName: string; x: number; y: number };
  /** Said in words in the danger tone, such as "Horde territory". */
  warning?: string;
  /** What comes before the place, such as "Most at". */
  lead?: string;
}

/** "Moonbrook, Westfall · 45.6, 57.4", with a warning after it where the spot is on the other faction's ground. */
export default function SpotLine({ spot, warning = "", lead = "" }: SpotLineProps) {
  const { colors, fontSize } = useTheme();
  const tones = useWowToneColors();
  return (
    <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
      {lead ? `${lead} ` : ""}
      {placeLabel(spot)} · {spot.x.toFixed(1)}, {spot.y.toFixed(1)}
      {warning ? <Text style={{ color: tones.danger }}> · {warning}</Text> : null}
    </Text>
  );
}
