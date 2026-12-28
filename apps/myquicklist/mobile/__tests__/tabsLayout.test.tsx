import { screen } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { Text } from "react-native";
import TabsLayout from "../app/(app)/(tabs)/_layout";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

function Stub({ name }: { name: string }) {
  return <Text>{`${name} screen`}</Text>;
}

describe("the tabs", () => {
  it("opens on Capture, with Lists and More beside it", async () => {
    await renderRouter(
      {
        "(app)/(tabs)/_layout": TabsLayout,
        "(app)/(tabs)/index": () => <Stub name="Capture" />,
        "(app)/(tabs)/lists": () => <Stub name="Lists" />,
        "(app)/(tabs)/more": () => <Stub name="More" />,
      },
      { initialUrl: "/" },
    );
    expect(screen.getByText("Capture screen")).toBeTruthy();
    const tabs = screen.getAllByRole("button").map((tab) => String(tab.props.accessibilityLabel ?? ""));
    expect(tabs.filter((label) => /Capture|Lists|More/.test(label))).toHaveLength(3);
  });
});
