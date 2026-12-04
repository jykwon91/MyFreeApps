import { darkColors, lightColors } from "@platform/mobile";
import { render } from "@testing-library/react-native";
import { Stack } from "expo-router";
import { Children, type ReactElement, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import AppLayout from "../app/(app)/_layout";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("react-native/Libraries/Utilities/useColorScheme", () => ({ __esModule: true, default: jest.fn() }));
jest.mock("expo-router", () => ({ Stack: Object.assign(jest.fn(() => null), { Screen: jest.fn(() => null) }) }));

describe("the app layout header", () => {
  it.each([
    ["dark", darkColors],
    ["light", lightColors],
  ])("follows a %s system scheme", async (scheme, colors) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme as ReturnType<typeof useColorScheme>);

    await render(<AppLayout />);

    const calls = jest.mocked(Stack).mock.calls;
    expect((calls[calls.length - 1][0] as { screenOptions: unknown }).screenOptions).toMatchObject({
      headerStyle: { backgroundColor: colors.card },
      headerTintColor: colors.foreground,
      contentStyle: { backgroundColor: colors.background },
    });
  });

  // iOS names a Back button after the screen it goes to, and falls back to that screen's route name.
  it("names the WoW stack, for the Back button of a screen opened over it", async () => {
    jest.mocked(useColorScheme).mockReturnValue("light");

    await render(<AppLayout />);

    const calls = jest.mocked(Stack).mock.calls;
    const { children } = calls[calls.length - 1][0] as { children: ReactNode };
    const declared = Children.toArray(children).map((child) => (child as ReactElement<{ name: string; options: { title: string } }>).props);
    expect(declared).toContainEqual({ name: "wow-forever", options: { title: "WoW Forever" } });
  });
});
