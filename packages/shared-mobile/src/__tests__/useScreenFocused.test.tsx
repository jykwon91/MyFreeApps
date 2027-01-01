import { act, screen } from "@testing-library/react-native";
import { router, Stack, Tabs } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import { useSyncExternalStore } from "react";
import { Text } from "react-native";
import { useScreenFocused } from "../hooks/useScreenFocused";

function WatchedScreen() {
  return <Text testID="watched">{useScreenFocused() ? "focused" : "unfocused"}</Text>;
}

const routes = {
  _layout: () => <Stack />,
  index: () => <WatchedScreen />,
  other: () => <Text>other-screen</Text>,
};

it("is true while the screen shows, false under another, and true again on the way back", async () => {
  await renderRouter(routes, { initialUrl: "/" });
  expect(screen.getByTestId("watched")).toHaveTextContent(/^focused$/);

  await act(async () => router.push("/other"));
  expect(screen.getByTestId("watched", { includeHiddenElements: true })).toHaveTextContent(/^unfocused$/);

  await act(async () => router.back());
  expect(screen.getByTestId("watched")).toHaveTextContent(/^focused$/);
});

// A session, as the app's root stack reads it to guard its screens.
let isSignedIn = false;
const sessionListeners = new Set<() => void>();
function subscribeToSession(listener: () => void): () => void {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
}

function GuardedRoot() {
  const signedIn = useSyncExternalStore(subscribeToSession, () => isSignedIn);
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  );
}

const guardedRoutes = {
  _layout: GuardedRoot,
  "sign-in": () => <Text>sign-in</Text>,
  "(app)/_layout": () => <Stack screenOptions={{ headerShown: false }} />,
  "(app)/(tabs)/_layout": () => (
    <Tabs>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="lists" />
    </Tabs>
  ),
  "(app)/(tabs)/index": WatchedScreen,
  "(app)/(tabs)/lists": () => <Text>lists</Text>,
};

// The guard swapping sign-in for the app sends the first tab no focus event; a relaunch, already signed in, does.
it("is true on the first tab shown right after signing in, not only after a relaunch", async () => {
  isSignedIn = false;
  await renderRouter(guardedRoutes, { initialUrl: "/sign-in" });
  expect(screen.getByText("sign-in")).toBeTruthy();

  await act(async () => {
    isSignedIn = true;
    sessionListeners.forEach((listener) => listener());
  });
  expect(screen.getByTestId("watched")).toHaveTextContent(/^focused$/);
});
