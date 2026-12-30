import { render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { StyleSheet, Text } from "react-native";
import TabScreenHeader from "../components/TabScreenHeader";
import { TAB_HEADER_MIN_HEIGHT } from "../constants/tabScreenHeader";
import type { TabScreenHeaderProps } from "../types/TabScreenHeaderProps";
import { setFontScale } from "../../test-support/fontScale";

const atFontScale = setFontScale;

function propsFor(options: Record<string, unknown>) {
  return { options, route: { key: "index-1", name: "index" } } as unknown as TabScreenHeaderProps;
}

function actions(): ReactNode {
  return <Text>Import</Text>;
}

function everyStyleBetween(text: string): Record<string, unknown>[] {
  const styles: Record<string, unknown>[] = [];
  let node = screen.getByText(text).parent;
  while (node?.parent) {
    styles.push(StyleSheet.flatten(node.props.style) ?? {});
    node = node.parent;
  }
  return styles;
}

describe("TabScreenHeader", () => {
  it.each([1, 2, 3.1])("never fixes the header's height, at a text size of %s", async (fontScale) => {
    atFontScale(fontScale);
    await render(<TabScreenHeader {...propsFor({ title: "Recipes", headerRight: actions })} />);

    for (const style of everyStyleBetween("Recipes")) {
      expect(style.height).toBeUndefined();
      expect(style.maxHeight).toBeUndefined();
    }
  });

  it("keeps the platform's height at the default text size", async () => {
    atFontScale(1);
    await render(<TabScreenHeader {...propsFor({ title: "Recipes" })} />);

    expect(everyStyleBetween("Recipes").some((style) => style.minHeight === TAB_HEADER_MIN_HEIGHT)).toBe(true);
  });

  it("does not cut the title to one line", async () => {
    atFontScale(3.1);
    await render(<TabScreenHeader {...propsFor({ title: "Recipes" })} />);

    expect(screen.getByText("Recipes").props.numberOfLines).toBeUndefined();
  });

  it("puts the title and its buttons in one row at the default text size", async () => {
    atFontScale(1);
    await render(<TabScreenHeader {...propsFor({ title: "Recipes", headerRight: actions })} />);

    const rowOfTitle = everyStyleBetween("Recipes").find((style) => style.flexDirection === "row");
    const rowOfButtons = everyStyleBetween("Import").find((style) => style.flexDirection === "row");
    expect(rowOfTitle).toBeDefined();
    expect(rowOfButtons).toBeDefined();
    expect(everyStyleBetween("Import").some((style) => style.flexWrap === "wrap")).toBe(false);
  });

  it("lets the buttons wrap below the title at a large text size", async () => {
    atFontScale(3.1);
    await render(<TabScreenHeader {...propsFor({ title: "Recipes", headerRight: actions })} />);

    expect(everyStyleBetween("Import").some((style) => style.flexWrap === "wrap")).toBe(true);
    expect(everyStyleBetween("Recipes").some((style) => style.flexWrap === "wrap")).toBe(false);
  });

  it("marks the title as a heading", async () => {
    atFontScale(1);
    await render(<TabScreenHeader {...propsFor({ title: "Discover" })} />);

    expect(screen.getByRole("header", { name: "Discover" })).toBeTruthy();
  });
});
