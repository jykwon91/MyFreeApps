import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ASK_LAYOUT, ASK_PIN_COLORS } from "../../../../constants/wowAsk";

interface AskMapMarkerProps {
  /** Where it is on the picture, in percent. */
  x: number;
  y: number;
  text: string;
  background: string;
  /** Wider than tall: "You", not a number. */
  isPill?: boolean;
  /** Drawn bigger and on top: the picked row. */
  isSelected?: boolean;
  /** Pushed aside so it doesn't hide the picked pin. */
  isNudged?: boolean;
  testID: string;
}

/** A numbered pin (or "You") on a card's map, centred on its spot. The picture is one element to a screen reader; the rows name every spot. */
export default function AskMapMarker({ x, y, text, background, isPill = false, isSelected = false, isNudged = false, testID }: AskMapMarkerProps) {
  const { fontSize } = useTheme();
  const size = isSelected ? ASK_LAYOUT.pinSize * ASK_LAYOUT.selectedPinScale : ASK_LAYOUT.pinSize;
  const onLight = background === ASK_PIN_COLORS.pin || background === ASK_PIN_COLORS.cluster;
  return (
    // A zero-sized anchor on the spot, so a marker of any width is centred on it.
    <View
      pointerEvents="none"
      style={{ position: "absolute", left: `${x}%`, top: `${y}%`, width: 0, height: 0, alignItems: "center", justifyContent: "center", zIndex: isSelected ? 2 : 1, marginLeft: isNudged ? ASK_LAYOUT.nudge : 0, marginTop: isNudged ? ASK_LAYOUT.nudge : 0 }}
    >
      <View
        style={{
          minWidth: size,
          height: isPill ? ASK_LAYOUT.youPinHeight : size,
          paddingHorizontal: isPill ? ASK_LAYOUT.pillPadding : 0,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: size,
          borderWidth: ASK_LAYOUT.pinBorderWidth,
          borderColor: ASK_PIN_COLORS.ring,
          backgroundColor: background,
        }}
        testID={testID}
      >
        <Text maxFontSizeMultiplier={ASK_LAYOUT.pinMaxFontScale} style={{ fontSize: fontSize.xs, fontWeight: "700", color: onLight ? ASK_PIN_COLORS.numberOnLight : ASK_PIN_COLORS.numberOnDark }}>
          {text}
        </Text>
      </View>
    </View>
  );
}
