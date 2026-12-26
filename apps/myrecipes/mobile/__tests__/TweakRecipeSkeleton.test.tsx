import { MULTILINE_FIELD_MIN_HEIGHT } from "@platform/mobile";
import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { render } from "@testing-library/react-native";
import { StyleSheet, type ViewStyle } from "react-native";
import { TWEAK_SKELETON_STEPS } from "../src/constants/tweakRecipe";
import TweakRecipeSkeleton from "../src/features/tweakRecipe/TweakRecipeSkeleton";

type Node = { props?: { style?: unknown }; children?: Array<Node | string> | null };

function heights(node: Node | Node[] | null, found: number[] = []): number[] {
  if (node === null) return found;
  if (Array.isArray(node)) {
    node.forEach((child) => heights(child, found));
    return found;
  }
  const height = (StyleSheet.flatten(node.props?.style as ViewStyle) ?? {}).height;
  if (typeof height === "number") found.push(height);
  (node.children ?? []).forEach((child) => typeof child !== "string" && heights(child, found));
  return found;
}

afterEach(() => setFontScale(1));

describe("the tweak form's skeleton", () => {
  it.each([1, 2])("draws the note box and each step as tall as the fields that replace them, at text size %s", async (scale) => {
    setFontScale(scale);
    const screen = await render(<TweakRecipeSkeleton />);

    const tall = heights(screen.toJSON() as Node | Node[] | null).filter((height) => height === MULTILINE_FIELD_MIN_HEIGHT * scale);
    expect(tall).toHaveLength(1 + TWEAK_SKELETON_STEPS);
  });
});
