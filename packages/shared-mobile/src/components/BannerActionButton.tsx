import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { DISABLED_OPACITY } from "../constants/disabledOpacity";
import { usePendingPress } from "../hooks/usePendingPress";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { useTheme } from "../theme/useTheme";
import type { BannerAction } from "../types/BannerProps";

interface BannerActionButtonProps extends BannerAction {
  foreground: string;
}

export default function BannerActionButton({ label, accessibilityHint, onPress, foreground, disabled = false }: BannerActionButtonProps) {
  const { spacing, fontSize } = useTheme();
  const { isPending, press } = usePendingPress(onPress);

  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityRole="button"
      accessibilityState={{ disabled: isPending || disabled, busy: isPending }}
      disabled={isPending || disabled}
      onPress={press}
      style={{
        minHeight: MIN_TOUCH_TARGET,
        minWidth: MIN_TOUCH_TARGET,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? DISABLED_OPACITY : 1,
      }}
    >
      {isPending ? (
        <View style={{ marginRight: spacing.sm }}>
          <ActivityIndicator color={foreground} size="small" testID="banner-action-spinner" />
        </View>
      ) : null}
      <Text style={{ color: foreground, fontSize: fontSize.sm, fontWeight: "600", textDecorationLine: "underline" }}>
        {label}
      </Text>
    </Pressable>
  );
}
