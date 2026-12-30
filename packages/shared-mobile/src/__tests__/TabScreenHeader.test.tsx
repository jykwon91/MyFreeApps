import { render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { PixelRatio, Platform, StyleSheet, Text, useColorScheme } from "react-native";
import { setFontScale } from "../../test-support/fontScale";
import TabScreenHeader from "../components/TabScreenHeader";
import { TAB_HEADER_TITLE_MARGIN } from "../constants/tabScreenHeader";
import { darkColors, lightColors } from "../theme/colors";
import type { TabScreenHeaderProps } from "../types/TabScreenHeaderProps";

jest.mock("react-native/Libraries/Utilities/useColorScheme", () => ({
  __esModule: true,
  default: jest.fn(),
}));

const mockInsets = { current: { top: 0, left: 0, right: 0, bottom: 0 } };
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => mockInsets.current }));

type Style = Record<string, unknown>;

const THEMES = [
  ["light", lightColors],
  ["dark", darkColors],
] as const;

function propsFor(options: Record<string, unknown>) {
  return { options, route: { key: "index-1", name: "index" } } as unknown as TabScreenHeaderProps;
}

function actions(): ReactNode {
  return <Text>Import</Text>;
}

function styleOf(node: { props: { style?: unknown } }): Style {
  return (StyleSheet.flatten(node.props.style as never) ?? {}) as Style;
}

function everyStyleAbove(text: string): Style[] {
  const styles: Style[] = [];
  let node = screen.getByText(text).parent;
  while (node?.parent) {
    styles.push(styleOf(node));
    node = node.parent;
  }
  return styles;
}

function frameStyle(): Style {
  const frame = everyStyleAbove("Recipes").find((style) => style.backgroundColor !== undefined);
  if (!frame) throw new Error("no header frame");
  return frame;
}

function rowOf(text: string) {
  let node = screen.getByText(text).parent;
  while (node && styleOf(node).flexDirection !== "row") node = node.parent;
  if (!node) throw new Error("no row");
  return node;
}

function isWithin(text: string, ancestor: unknown): boolean {
  for (let node = screen.getByText(text).parent; node; node = node.parent) if (node === ancestor) return true;
  return false;
}

function setUp({ os, scheme, fontScale = 1, top = 0 }: { os: "ios" | "android"; scheme: "light" | "dark"; fontScale?: number; top?: number }) {
  jest.replaceProperty(Platform, "OS", os);
  jest.mocked(useColorScheme).mockReturnValue(scheme);
  setFontScale(fontScale);
  mockInsets.current = { top, left: 0, right: 0, bottom: 0 };
}

describe("TabScreenHeader", () => {
  describe.each(THEMES)("in the %s theme", (scheme, colors) => {
    it("paints the card colour, the foreground title and the button tint", async () => {
      setUp({ os: "ios", scheme });
      const headerRight = jest.fn(actions);
      await render(<TabScreenHeader {...propsFor({ title: "Recipes", headerRight })} />);

      expect(frameStyle().backgroundColor).toBe(colors.card);
      expect(styleOf(screen.getByText("Recipes")).color).toBe(colors.foreground);
      expect(headerRight).toHaveBeenCalledWith(expect.objectContaining({ tintColor: colors.foreground }));
    });

    it("draws the border colour as a bottom line on iOS", async () => {
      setUp({ os: "ios", scheme });
      await render(<TabScreenHeader {...propsFor({ title: "Recipes" })} />);

      expect(frameStyle().borderBottomColor).toBe(colors.border);
      expect(frameStyle().borderBottomWidth).toBe(StyleSheet.hairlineWidth);
      expect(frameStyle().elevation).toBeUndefined();
    });
  });

  it("casts a shadow instead of a bottom line on Android", async () => {
    setUp({ os: "android", scheme: "light" });
    await render(<TabScreenHeader {...propsFor({ title: "Recipes" })} />);

    expect(frameStyle().elevation).toBeGreaterThan(0);
    expect(frameStyle().borderBottomWidth).toBeUndefined();
  });

  it("keeps the title below the status bar", async () => {
    setUp({ os: "ios", scheme: "light", top: 47 });
    await render(<TabScreenHeader {...propsFor({ title: "Recipes" })} />);

    expect(frameStyle().paddingTop).toBe(47);
  });

  it("is as tall as the stock header: 44 below the status bar, less the Dynamic Island's extra inset", async () => {
    setUp({ os: "ios", scheme: "light", top: 47 });
    const plain = await render(<TabScreenHeader {...propsFor({ title: "Recipes" })} />);
    expect(frameStyle().minHeight).toBe(44 + 47);
    await plain.unmount();

    setUp({ os: "ios", scheme: "light", top: 59 });
    await render(<TabScreenHeader {...propsFor({ title: "Recipes" })} />);
    expect(frameStyle().minHeight).toBeCloseTo(44 + 59 - (5 + 1 / PixelRatio.get()));
  });

  it("centres the title on iOS and starts it at the start on Android", async () => {
    setUp({ os: "ios", scheme: "light" });
    const ios = await render(<TabScreenHeader {...propsFor({ title: "Recipes", headerRight: actions })} />);
    const [iosStart, , iosEnd] = rowOf("Recipes").children;
    expect([styleOf(iosStart as never).flexGrow, styleOf(iosEnd as never).flexGrow]).toEqual([1, 1]);
    await ios.unmount();

    setUp({ os: "android", scheme: "light" });
    await render(<TabScreenHeader {...propsFor({ title: "Recipes", headerRight: actions })} />);
    const [androidStart, , androidEnd] = rowOf("Recipes").children;
    expect(styleOf(androidStart as never).flexGrow).toBeUndefined();
    expect(styleOf(androidEnd as never).flexGrow).toBe(1);
  });

  it("spaces the title from its neighbours as the stock header does, with no padding on the row", async () => {
    setUp({ os: "android", scheme: "light" });
    await render(<TabScreenHeader {...propsFor({ title: "Recipes", headerRight: actions })} />);

    const row = rowOf("Recipes");
    expect(styleOf(row).paddingHorizontal).toBeUndefined();
    expect(styleOf((row.children as never[])[1]).marginHorizontal).toBe(TAB_HEADER_TITLE_MARGIN);
  });

  it.each([1, 2, 3.1])("never fixes the header's height, at a text size of %s", async (fontScale) => {
    setUp({ os: "ios", scheme: "light", fontScale });
    await render(<TabScreenHeader {...propsFor({ title: "Recipes", headerRight: actions })} />);

    for (const style of everyStyleAbove("Recipes")) {
      expect(style.height).toBeUndefined();
      expect(style.maxHeight).toBeUndefined();
    }
  });

  it("keeps the title to one line at the default text size and lets it wrap at a large one", async () => {
    setUp({ os: "ios", scheme: "light", fontScale: 1 });
    const small = await render(<TabScreenHeader {...propsFor({ title: "Recipes" })} />);
    expect(screen.getByText("Recipes").props.numberOfLines).toBe(1);
    await small.unmount();

    setUp({ os: "ios", scheme: "light", fontScale: 3.1 });
    await render(<TabScreenHeader {...propsFor({ title: "Recipes" })} />);
    expect(screen.getByText("Recipes").props.numberOfLines).toBeUndefined();
  });

  it("puts the buttons in the title's row at the default text size and wraps them below it at a large one", async () => {
    setUp({ os: "ios", scheme: "light", fontScale: 1 });
    const small = await render(<TabScreenHeader {...propsFor({ title: "Recipes", headerRight: actions })} />);
    expect(isWithin("Import", rowOf("Recipes"))).toBe(true);
    await small.unmount();

    setUp({ os: "ios", scheme: "light", fontScale: 3.1 });
    await render(<TabScreenHeader {...propsFor({ title: "Recipes", headerRight: actions })} />);
    expect(isWithin("Import", rowOf("Recipes"))).toBe(false);
    expect(everyStyleAbove("Import").some((style) => style.flexWrap === "wrap")).toBe(true);
  });

  it("marks the title as a heading", async () => {
    setUp({ os: "ios", scheme: "light" });
    await render(<TabScreenHeader {...propsFor({ title: "Discover" })} />);

    expect(screen.getByRole("header", { name: "Discover" })).toBeTruthy();
  });
});
