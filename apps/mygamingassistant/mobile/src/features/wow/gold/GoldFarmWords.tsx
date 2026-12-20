import type { FarmPart } from "@mygamingassistant/api-client/wow/types/gold/farmPart";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { farmSpans } from "../../../utils/farmSpans";

/** Words of one line, as one block of text. */
export default function GoldFarmWords({ parts, isMuted }: { parts: readonly FarmPart[]; isMuted: boolean }) {
  const { colors, fontSize } = useTheme();
  const spans = farmSpans(parts);
  if (spans.length === 0) return null;
  return (
    <Text style={{ flexShrink: 1, fontSize: fontSize.sm, color: isMuted ? colors.mutedForeground : colors.foreground }}>
      {spans.map((span, index) => (
        <Text key={index} style={{ fontWeight: span.isStrong ? "600" : "400", fontStyle: span.isItalic ? "italic" : "normal" }}>
          {span.text}
        </Text>
      ))}
    </Text>
  );
}
