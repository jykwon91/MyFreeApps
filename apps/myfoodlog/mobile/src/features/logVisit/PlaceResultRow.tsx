import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";
import { PLACE_STEP_COPY } from "../../constants/logVisit";

interface PlaceResultRowProps {
  name: string;
  detail: string | null;
  onPress: () => void;
  testID?: string;
}

/** One place to pick: its name over its address or cuisine. */
export default function PlaceResultRow({ name, detail, onPress, testID }: PlaceResultRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityLabel={detail === null ? PLACE_STEP_COPY.pick(name) : `${PLACE_STEP_COPY.pick(name)}, ${detail}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        justifyContent: "center",
        paddingVertical: spacing.sm,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        opacity: pressed ? 0.6 : 1,
      })}
      testID={testID}
    >
      <Text style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "500" }}>{name}</Text>
      {detail === null ? null : <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{detail}</Text>}
    </Pressable>
  );
}
