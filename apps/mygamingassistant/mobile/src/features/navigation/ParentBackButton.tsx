import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { useRouter } from "expo-router";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import { Pressable, StyleSheet } from "react-native";
import { HEADER_BACK_ICON_SIZE, HEADER_BACK_LABEL } from "../../constants/navigation";

/**
 * Back from the first screen of a nested stack. iOS draws no back button there, since the
 * screen to go back to belongs to the parent stack.
 */
export default function ParentBackButton() {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <Pressable accessibilityLabel={HEADER_BACK_LABEL} accessibilityRole="button" onPress={() => router.back()} style={styles.button}>
      <ChevronLeft color={colors.foreground} size={HEADER_BACK_ICON_SIZE} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: "center", justifyContent: "center", minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET },
});
