import { fontSize, scaledTextHeight } from "@platform/mobile";
import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { render, screen } from "@testing-library/react-native";
import { StyleSheet, type ViewStyle } from "react-native";
import CookBarButton from "../src/features/cook/CookBarButton";
import DiscoveryResultsSkeleton from "../src/features/discovery/DiscoveryResultsSkeleton";

afterEach(() => setFontScale(1));

describe("a disabled cook bar button", () => {
  it("greys its label by colour and does not fade it, so it stays readable", async () => {
    await render(
      <>
        <CookBarButton label="Enabled" onPress={jest.fn()} />
        <CookBarButton disabled label="Disabled" onPress={jest.fn()} />
      </>,
    );
    const enabled = StyleSheet.flatten(screen.getByText("Enabled").props.style);
    const disabled = StyleSheet.flatten(screen.getByText("Disabled").props.style);
    expect(disabled?.color).not.toBe(enabled?.color);
    const pressable = screen.getByRole("button", { name: "Disabled" });
    expect(StyleSheet.flatten(pressable.props.style as ViewStyle)?.opacity).toBe(1);
  });
});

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

describe("the Discover results skeleton", () => {
  it.each([1, 2])("draws its text lines as tall as the text that replaces them, at text size %s", async (scale) => {
    setFontScale(scale);
    const view = await render(<DiscoveryResultsSkeleton />);
    const found = heights(view.toJSON() as Node | Node[] | null);
    expect(found).toContain(scaledTextHeight(fontSize.md, scale));
    expect(found).toContain(scaledTextHeight(fontSize.sm, scale));
  });
});
