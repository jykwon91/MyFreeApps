import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import type { WorkspaceMessageProps } from "../../types/WorkspaceMessageProps";
import SignOutButton from "./SignOutButton";

export default function WorkspaceMessage({ heading, body, action, canSignOut = true }: WorkspaceMessageProps) {
  const { colors, fontSize, spacing } = useTheme();

  return (
    <View style={{ flex: 1, justifyContent: "center", gap: spacing.sm, padding: spacing.lg, backgroundColor: colors.background }}>
      <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.lg, fontWeight: "700" }}>
        {heading}
      </Text>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{body}</Text>
      <LoadingButton onPress={action.onPress}>{action.label}</LoadingButton>
      {canSignOut ? <SignOutButton /> : null}
    </View>
  );
}
