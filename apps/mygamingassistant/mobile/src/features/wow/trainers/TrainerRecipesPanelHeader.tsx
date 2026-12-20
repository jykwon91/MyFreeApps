import { TRAINER_PANEL_COPY } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import X from "lucide-react-native/icons/x";
import { Pressable, Text, View } from "react-native";
import { TRAINER_UNLOCK_ICON_SIZE } from "../../../constants/wowTrainers";

interface TrainerRecipesPanelHeaderProps {
  name: string;
  onClose: () => void;
}

/** The trainer's name and a close button. */
export default function TrainerRecipesPanelHeader({ name, onClose }: TrainerRecipesPanelHeaderProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ flex: 1, fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {name}
      </Text>
      <Pressable
        accessibilityLabel={TRAINER_PANEL_COPY.close(name)}
        accessibilityRole="button"
        onPress={onClose}
        style={({ pressed }) => ({ alignItems: "center", justifyContent: "center", minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET, opacity: pressed ? 0.6 : 1 })}
      >
        <X color={colors.mutedForeground} size={TRAINER_UNLOCK_ICON_SIZE} />
      </Pressable>
    </View>
  );
}
