import { CALENDAR_SOURCE_PALETTES } from "@mybookkeeper/api-client/constants/calendarSourceColors";
import { ThemeSettings } from "@platform/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Appearance, StyleSheet, useColorScheme } from "react-native";
import CalendarSourceSwatch from "../src/features/calendar/CalendarSourceSwatch";

jest.mock("react-native/Libraries/Utilities/useColorScheme", () => ({ __esModule: true, default: jest.fn() }));
jest.spyOn(Appearance, "setColorScheme").mockImplementation(() => undefined);

const swatchColor = () => StyleSheet.flatten(screen.getByTestId("calendar-swatch-airbnb", { includeHiddenElements: true }).props.style).backgroundColor;

async function renderSwatchWithThemeChoice() {
  await render(
    <>
      <ThemeSettings />
      <CalendarSourceSwatch source="airbnb" />
    </>,
  );
}

/** The app's choice outlives a test, so every test hands the theme back to the phone's setting. */
async function backToSystem() {
  await fireEvent.press(screen.getByRole("radio", { name: "System" }));
}

describe("the calendar swatch's theme", () => {
  it("follows the theme chosen in the app over the phone's own setting, in both directions", async () => {
    jest.mocked(useColorScheme).mockReturnValue("light");
    await renderSwatchWithThemeChoice();
    try {
      expect(swatchColor()).toBe(CALENDAR_SOURCE_PALETTES.light.sources.airbnb);

      await fireEvent.press(screen.getByRole("radio", { name: "Dark" }));
      expect(swatchColor()).toBe(CALENDAR_SOURCE_PALETTES.dark.sources.airbnb);

      jest.mocked(useColorScheme).mockReturnValue("dark");
      await fireEvent.press(screen.getByRole("radio", { name: "Light" }));
      expect(swatchColor()).toBe(CALENDAR_SOURCE_PALETTES.light.sources.airbnb);
    } finally {
      await backToSystem();
    }
  });

  it("follows the phone's setting while the app's choice is System", async () => {
    jest.mocked(useColorScheme).mockReturnValue("dark");
    await renderSwatchWithThemeChoice();
    try {
      expect(swatchColor()).toBe(CALENDAR_SOURCE_PALETTES.dark.sources.airbnb);
    } finally {
      await backToSystem();
    }
  });
});
