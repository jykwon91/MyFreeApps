import { useStackScreenOptions } from "@platform/mobile";
import { Stack } from "expo-router";

export default function RootStack() {
  const stackOptions = useStackScreenOptions();
  return (
    <Stack screenOptions={{ ...stackOptions, headerShown: false }}>
      <Stack.Screen name="(app)" />
    </Stack>
  );
}
