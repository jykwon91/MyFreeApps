import { useStackScreenOptions } from "@platform/mobile";
import { Stack } from "expo-router";
import { Platform } from "react-native";
import { SERVER_STATUS_MESSAGES } from "../../../src/constants/serverStatus";
import { WOW_GAME_NAME, WOW_MENU_ROUTE } from "../../../src/constants/wowMenu";
import ParentBackButton from "../../../src/features/navigation/ParentBackButton";

// A cold deep link to a WoW page still has the menu underneath.
export const unstable_settings = { anchor: WOW_MENU_ROUTE };

export default function WowForeverLayout() {
  const stackOptions = useStackScreenOptions();
  return (
    <Stack screenOptions={stackOptions}>
      {/* iOS draws no back button on a nested stack's first screen; Android already does. */}
      <Stack.Screen
        name={WOW_MENU_ROUTE}
        options={{ title: WOW_GAME_NAME, headerLeft: Platform.OS === "ios" ? () => <ParentBackButton /> : undefined }}
      />
      <Stack.Screen name="server-status" options={{ title: SERVER_STATUS_MESSAGES.title }} />
    </Stack>
  );
}
