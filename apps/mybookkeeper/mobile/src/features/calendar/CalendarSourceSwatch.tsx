import { CALENDAR_SOURCE_PALETTES } from "@mybookkeeper/api-client/constants/calendarSourceColors";
import { CALENDAR_HATCH } from "@mybookkeeper/api-client/constants/calendarHatch";
import { getSourceColor } from "@mybookkeeper/api-client/utils/calendarSourceColor";
import { isHatchedSource } from "@mybookkeeper/api-client/utils/isHatchedSource";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import Svg, { Line } from "react-native-svg";
import { CALENDAR_SWATCH_SIZE } from "../../constants/calendar";
import { hatchStripes } from "./hatchStripes";

interface CalendarSourceSwatchProps {
  source: string;
}

const HATCH_STRIPES = hatchStripes(CALENDAR_SWATCH_SIZE);

/** A source's color, as the website draws it, with its hatch for a source that has one so it reads without colour. Only decoration: every place that shows one also names the source in words. */
export default function CalendarSourceSwatch({ source }: CalendarSourceSwatchProps) {
  const mode = useTheme().isDark ? "dark" : "light";
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: CALENDAR_SWATCH_SIZE, height: CALENDAR_SWATCH_SIZE, borderRadius: 3, overflow: "hidden", backgroundColor: getSourceColor(source, mode) }}
      testID={`calendar-swatch-${source}`}
    >
      {isHatchedSource(source) ? (
        <Svg height={CALENDAR_SWATCH_SIZE} testID={`calendar-swatch-hatch-${source}`} width={CALENDAR_SWATCH_SIZE}>
          {HATCH_STRIPES.map((stripe) => (
            <Line
              key={stripe.x1}
              stroke={CALENDAR_SOURCE_PALETTES[mode].label}
              strokeOpacity={CALENDAR_HATCH.stripeOpacity}
              strokeWidth={CALENDAR_HATCH.stripePx}
              testID="calendar-swatch-stripe"
              {...stripe}
            />
          ))}
        </Svg>
      ) : null}
    </View>
  );
}
