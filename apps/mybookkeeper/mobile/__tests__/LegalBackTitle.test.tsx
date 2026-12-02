import { act } from "@testing-library/react-native";
import { router, Stack } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import { Text } from "react-native";
import { useLegalBackTitle } from "../src/features/legal/useLegalBackTitle";

// The latest back title each legal screen computed on its last render.
const latest: Record<string, string | undefined> = {};

function legalScreen(name: string) {
  return function Document() {
    latest[name] = useLegalBackTitle();
    return <Text>{name}</Text>;
  };
}

async function push(href: string): Promise<void> {
  await act(async () => {
    router.push(href);
  });
}

describe("the back title of the legal screens", () => {
  it("follows the screen underneath, as the stack reorders its single-copy screens", async () => {
    await renderRouter(
      {
        _layout: () => (
          <Stack>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen dangerouslySingular name="privacy" />
            <Stack.Screen dangerouslySingular name="terms" />
          </Stack>
        ),
        "(tabs)/_layout": () => <Stack />,
        "(tabs)/index": () => <Text>home</Text>,
        privacy: legalScreen("privacy"),
        terms: legalScreen("terms"),
      },
      { initialUrl: "/" },
    );

    // Opened from the tabs (the More menu): the back button says More, not the tab's own title.
    await push("/privacy");
    expect(latest.privacy).toBe("More");

    // Opened from Privacy: the screen underneath names itself.
    await push("/terms");
    expect(latest.terms).toBeUndefined();
    expect(latest.privacy).toBe("More");

    // Back to Privacy from Terms puts Terms directly over the tabs, so it now says More.
    await push("/privacy");
    expect(latest.terms).toBe("More");
    expect(latest.privacy).toBeUndefined();
  });
});
