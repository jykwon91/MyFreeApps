import { useMemo } from "react";
import { useTheme } from "../theme/useTheme";
import { renderTabScreenHeader } from "../utils/renderTabScreenHeader";
import type { TabScreenOptions } from "../types/TabScreenOptions";
import type { TabScreenOptionsSettings } from "../types/TabScreenOptionsSettings";

// Header (see TabScreenHeader), tab bar and scene colours for a Tabs navigator, from the same tokens as
// useStackScreenOptions, so the tab bar follows the chosen light/dark theme.
export function useTabScreenOptions({ showIcons = false }: TabScreenOptionsSettings = {}): TabScreenOptions {
  const { colors } = useTheme();
  return useMemo(
    () => ({
      header: renderTabScreenHeader,
      tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border },
      tabBarActiveTintColor: colors.primary,
      tabBarInactiveTintColor: colors.mutedForeground,
      ...(showIcons ? {} : { tabBarIconStyle: { display: "none" as const } }),
      sceneStyle: { backgroundColor: colors.background },
    }),
    [colors, showIcons],
  );
}
