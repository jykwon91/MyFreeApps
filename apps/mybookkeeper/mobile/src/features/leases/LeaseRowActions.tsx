import { Ionicons } from "@expo/vector-icons";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { ActivityIndicator, Pressable, View } from "react-native";
import { addFilesLabel, deleteLeaseLabel } from "../../constants/leases";

interface LeaseRowActionsProps {
  tenantName: string | null;
  isDeleting: boolean;
  onAddFiles: () => void;
  onDelete: () => void;
}

/** What the website's lease table offers on each row, for someone who can edit: add files, delete. Each is its own 44-point target, beside the row and not inside it. */
export default function LeaseRowActions({ tenantName, isDeleting, onAddFiles, onDelete }: LeaseRowActionsProps) {
  const { colors, spacing } = useTheme();
  const target = { minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" } as const;

  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingRight: spacing.xs }}>
      <Pressable accessibilityLabel={addFilesLabel(tenantName)} accessibilityRole="button" disabled={isDeleting} onPress={onAddFiles} style={({ pressed }) => ({ ...target, opacity: pressed || isDeleting ? 0.5 : 1 })}>
        <Ionicons accessibilityElementsHidden color={colors.mutedForeground} importantForAccessibility="no-hide-descendants" name="cloud-upload-outline" size={22} />
      </Pressable>
      <Pressable
        accessibilityLabel={deleteLeaseLabel(tenantName)}
        accessibilityRole="button"
        accessibilityState={{ busy: isDeleting, disabled: isDeleting }}
        disabled={isDeleting}
        onPress={onDelete}
        style={({ pressed }) => ({ ...target, opacity: pressed ? 0.5 : 1 })}
      >
        {isDeleting ? (
          <ActivityIndicator color={colors.mutedForeground} size="small" testID="lease-row-deleting" />
        ) : (
          <Ionicons accessibilityElementsHidden color={colors.destructiveText} importantForAccessibility="no-hide-descendants" name="trash-outline" size={22} />
        )}
      </Pressable>
    </View>
  );
}
