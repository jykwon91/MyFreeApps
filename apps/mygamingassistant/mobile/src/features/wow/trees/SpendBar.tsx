import { MIN_TOUCH_TARGET, PinnedBar, useScreenFocused, useTheme, useToastBottomInset } from "@platform/mobile";
import Minus from "lucide-react-native/icons/minus";
import Plus from "lucide-react-native/icons/plus";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import {
  TALENT_BAR_ICON_SIZE,
  TALENT_BAR_MAX_HEIGHT_FRACTION,
} from "../../../constants/wowTalents";
import type { SpendBarPick } from "../../../types/SpendBarPick";
import GameIcon from "../shared/GameIcon";

interface SpendBarProps {
  testID: string;
  scrollTestID: string;
  /** What to do when nothing is picked. */
  hint: string;
  /** "51 points left", or why there are none. */
  pointsLine: string;
  pick: SpendBarPick | null;
  detailsLabel: string;
  onAdd: () => void;
  onRemove: () => void;
  onShowDetails: () => void;
}

/**
 * The bar pinned under a spend screen: the picked cell's name, rank and what stops it, with − and + in reach of a thumb, and a button
 * for what it does. It stays out of the way of the keyboard. The grid is taller than the screen, so the page's own details sit off screen.
 */
export default function SpendBar({
  testID,
  scrollTestID,
  hint,
  pointsLine,
  pick,
  detailsLabel,
  onAdd,
  onRemove,
  onShowDetails,
}: SpendBarProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { height } = useWindowDimensions();
  const isKeyboardVisible = useKeyboardState((state) => state.isVisible);
  const isFocused = useScreenFocused();
  const [barHeight, setBarHeight] = useState(0);
  useToastBottomInset(barHeight, isFocused && !isKeyboardVisible);
  if (isKeyboardVisible) return null;
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const button = (isEnabled: boolean) => ({
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    borderWidth: 1,
    borderRadius: radius.md,
    borderColor: isEnabled ? colors.inputBorder : colors.border,
  });
  const iconColor = (isEnabled: boolean) =>
    isEnabled ? colors.foreground : colors.mutedForeground;

  return (
    <View onLayout={(event) => setBarHeight(event.nativeEvent.layout.height)} testID={testID}>
      <PinnedBar
        bottomSpacing={spacing.sm}
        style={{
          gap: spacing.sm,
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.sm,
          borderTopWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.card,
        }}
      >
        <ScrollView
          testID={scrollTestID}
          style={{
            maxHeight: height * TALENT_BAR_MAX_HEIGHT_FRACTION,
            flexGrow: 0,
          }}
          contentContainerStyle={{ gap: spacing.sm }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.md,
            }}
          >
            {pick ? (
              <>
                <GameIcon icon={pick.icon} size={TALENT_BAR_ICON_SIZE} />
                <View style={{ flex: 1, gap: spacing.xs }}>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: fontSize.md,
                      fontWeight: "600",
                      color: colors.foreground,
                    }}
                  >
                    {pick.name}
                  </Text>
                  <Text style={note}>{pick.rankLine}</Text>
                </View>
                <Pressable
                  accessibilityLabel={pick.removeLabel}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !pick.canRemove }}
                  disabled={!pick.canRemove}
                  onPress={onRemove}
                  style={button(pick.canRemove)}
                >
                  <Minus color={iconColor(pick.canRemove)} size={fontSize.lg} />
                </Pressable>
                <Pressable
                  accessibilityLabel={pick.addLabel}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !pick.canAdd }}
                  disabled={!pick.canAdd}
                  onPress={onAdd}
                  style={button(pick.canAdd)}
                >
                  <Plus color={iconColor(pick.canAdd)} size={fontSize.lg} />
                </Pressable>
              </>
            ) : (
              <Text style={[note, { flex: 1 }]}>{hint}</Text>
            )}
          </View>
          {pick?.addReason ? (
            <Text
              style={{ fontSize: fontSize.sm, color: colors.destructiveText }}
            >
              {pick.addReason}
            </Text>
          ) : null}
          {pick?.removeReason ? (
            <Text style={note}>{pick.removeReason}</Text>
          ) : null}
          {/* Wraps, so at large text sizes the button drops under the line instead of squeezing it to a letter wide. */}
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              columnGap: spacing.md,
            }}
          >
            <Text style={[note, { flexGrow: 1, flexShrink: 1 }]}>
              {pointsLine}
            </Text>
            {pick ? (
              <Pressable
                accessibilityRole="button"
                onPress={onShowDetails}
                style={{
                  flexShrink: 1,
                  minHeight: MIN_TOUCH_TARGET,
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    fontSize: fontSize.md,
                    fontWeight: "600",
                    color: colors.primary,
                  }}
                >
                  {detailsLabel}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>
      </PinnedBar>
    </View>
  );
}
