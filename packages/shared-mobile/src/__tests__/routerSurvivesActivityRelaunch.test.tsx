import { act, fireEvent, screen } from "@testing-library/react-native";
import { router, Stack, useRouter } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import { Pressable, Text } from "react-native";

// An Android activity relaunch (display size, bold text, language) starts the new React root
// before it stops the old one, so the old root unmounts last. The router must stay bound to
// the new root: before expo-router 58.0.33 the old unmount cleared the shared navigation ref,
// and router.setParams threw "Attempted to navigate before mounting the Root Layout component".

function TabsScreen() {
  const screenRouter = useRouter();
  return (
    <Pressable accessibilityRole="button" onPress={() => screenRouter.setParams({ tab: "talents" })}>
      <Text>tabs-screen</Text>
    </Pressable>
  );
}

const routes = {
  _layout: () => <Stack />,
  index: () => <Text>home-screen</Text>,
  tabs: () => <TabsScreen />,
};

const SCREEN_TEXT: Record<string, string> = { "/": "home-screen", "/tabs": "tabs-screen" };

async function relaunch(initialUrl: string) {
  const oldRoot = await renderRouter(routes, { initialUrl });
  const newRoot = await renderRouter(routes, { initialUrl });
  // Both roots are mounted at once, as on the phone.
  expect(oldRoot.getByText(SCREEN_TEXT[initialUrl])).toBeTruthy();
  expect(newRoot.getByText(SCREEN_TEXT[initialUrl])).toBeTruthy();
  await oldRoot.unmount();
}

const consoleWarn = console.warn;

beforeEach(() => {
  // Expo Router warns in development that the app mounted a second time; that is the point here.
  // Any other warning still reaches the console.
  jest.spyOn(console, "warn").mockImplementation((message: unknown, ...rest: unknown[]) => {
    if (typeof message === "string" && message.includes("mounted a second time")) return;
    consoleWarn(message, ...rest);
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

it("sets params on the new root after the old root unmounts", async () => {
  await relaunch("/tabs");
  await act(async () => router.setParams({ tab: "talents" }));
  expect(screen).toHavePathnameWithParams("/tabs?tab=talents");
});

it("sets params from a screen's useRouter after the old root unmounts", async () => {
  await relaunch("/tabs");
  await fireEvent.press(screen.getByRole("button"));
  expect(screen).toHavePathnameWithParams("/tabs?tab=talents");
});

it("still knows there is a screen to go back to", async () => {
  await relaunch("/");
  await act(async () => router.push("/tabs"));
  expect(router.canGoBack()).toBe(true);
});
