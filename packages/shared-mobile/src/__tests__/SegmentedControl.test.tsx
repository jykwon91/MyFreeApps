import { fireEvent, render, screen } from "@testing-library/react-native";
import { ScrollView, StyleSheet } from "react-native";
import SegmentedControl from "../components/SegmentedControl";
import { lightColors } from "../theme/colors";
import { SEGMENT_ROLE } from "../constants/segmentRole";
import { LARGE_TEXT_FONT_SCALE } from "../constants/largeText";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { DEFAULT_FONT_SCALE, setFontScale } from "../../test-support/fontScale";

const SEGMENTS = [
  { value: "one", label: "One" },
  { value: "two", label: "Two" },
] as const;

async function setup() {
  const onChange = jest.fn();
  await render(<SegmentedControl accessibilityLabel="Pick" onChange={onChange} segments={SEGMENTS} value="one" />);
  return onChange;
}

describe("SegmentedControl", () => {
  it("tells a screen reader which segment is selected", async () => {
    await setup();
    expect(screen.getByRole("tab", { name: "One", selected: true })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Two", selected: false })).toBeTruthy();
  });

  it("speaks a segment's own label when it has one, and its shown text otherwise", async () => {
    await render(
      <SegmentedControl
        accessibilityLabel="Pick"
        onChange={jest.fn()}
        segments={[
          { value: "one", label: "Arcane 31", accessibilityLabel: "Arcane, 31 points" },
          { value: "two", label: "Two" },
        ]}
        value="one"
      />,
    );
    expect(screen.getByRole("tab", { name: "Arcane, 31 points", selected: true })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Arcane 31" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Two" })).toBeTruthy();
  });

  it("reports the segment that was pressed", async () => {
    const onChange = await setup();
    fireEvent.press(screen.getByRole("tab", { name: "Two" }));
    expect(onChange).toHaveBeenCalledWith("two");
  });

  it("is big enough to tap", async () => {
    await setup();
    const style = StyleSheet.flatten(screen.getByRole("tab", { name: "One" }).props.style);
    expect(style.minHeight).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });

  it("ignores presses and says so to a screen reader while disabled", async () => {
    const onChange = jest.fn();
    await render(<SegmentedControl accessibilityLabel="Pick" disabled onChange={onChange} segments={SEGMENTS} value="one" />);
    const tab = screen.getByRole("tab", { name: "Two" });
    expect(tab.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(tab);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("reads as radios that pick a setting when asked to", async () => {
    await render(
      <SegmentedControl accessibilityLabel="Pick" onChange={jest.fn()} role={SEGMENT_ROLE.radio} segments={SEGMENTS} value="two" />,
    );
    // The group stays not-accessible itself, so a screen reader still reaches each radio inside it.
    expect(screen.getByLabelText("Pick").props.accessibilityRole).toBe("radiogroup");
    expect(screen.getByRole("radio", { name: "Two", checked: true })).toBeTruthy();
    // Checked only, as the apps' other radios: a screen reader would say "selected" on top of "checked".
    expect(screen.getByRole("radio", { name: "Two" }).props.accessibilityState).toEqual({ checked: true, disabled: false });
    expect(screen.getByRole("radio", { name: "One", checked: false })).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("outlines only the selected segment, so it shows without relying on text weight", async () => {
    await setup();
    const selected = StyleSheet.flatten(screen.getByRole("tab", { name: "One" }).props.style);
    const other = StyleSheet.flatten(screen.getByRole("tab", { name: "Two" }).props.style);

    expect(selected.borderColor).toBe(lightColors.inputBorder);
    expect(other.borderColor).toBe("transparent");
    expect(other.borderWidth).toBe(selected.borderWidth);
  });

  describe("when a label won't fit its share", () => {
    const groupStyle = () => StyleSheet.flatten(screen.getByLabelText("Pick").props.style);
    const layout = async (label: string, lines: string[]) =>
      fireEvent(screen.getByText(label), "textLayout", { nativeEvent: { lines: lines.map((text) => ({ text })) } });

    it("sits side by side while every label fits or wraps at a space", async () => {
      await render(<SegmentedControl accessibilityLabel="Pick" onChange={jest.fn()} segments={[{ value: "a", label: "Beast Mastery" }, { value: "b", label: "Survival" }]} value="a" />);
      await layout("Beast Mastery", ["Beast ", "Mastery"]);
      expect(groupStyle().flexDirection).toBe("row");
    });

    it("stacks one to a row once a label breaks inside a word", async () => {
      await render(<SegmentedControl accessibilityLabel="Pick" onChange={jest.fn()} segments={[{ value: "a", label: "Marksmanship" }, { value: "b", label: "Survival" }]} value="a" />);
      await layout("Marksmanship", ["Marksmansh", "ip"]);
      expect(groupStyle().flexDirection).toBe("column");
      expect(StyleSheet.flatten(screen.getByRole("tab", { name: "Survival" }).props.style).flex).toBeUndefined();
    });
  });
});

describe("SegmentedControl that scrolls sideways", () => {
  const TABS = [
    { value: "home", label: "Home" },
    { value: "roster", label: "Roster" },
    { value: "firsts", label: "Firsts" },
    { value: "titles", label: "Titles" },
    { value: "crafting", label: "Who can craft?" },
  ] as const;
  const VIEWPORT = 300;
  const TAB_WIDTH = 100;
  const GAP = 4;
  // The last tab ends the row: the row scrolls no further than that, margin or not.
  const END = TABS.length * (TAB_WIDTH + GAP) - GAP - VIEWPORT;
  let scrollTo: jest.SpyInstance;
  beforeAll(() => {
    scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => undefined);
  });
  afterAll(() => scrollTo.mockRestore());
  afterEach(() => setFontScale(DEFAULT_FONT_SCALE));

  // The tabs sit in the row's content container, inside the scroll view.
  const row = () => screen.getByRole("tab", { name: "Home" }).parent!.parent!;
  const layout = (x: number, width: number) => ({ nativeEvent: { layout: { x, y: 0, width, height: 44 } } });

  async function renderTabs(value: (typeof TABS)[number]["value"], onChange = jest.fn()) {
    const element = (selected: string) => <SegmentedControl accessibilityLabel="Sections" isScrollable onChange={onChange} segments={TABS} value={selected as typeof value} />;
    const view = await render(element(value));
    await fireEvent(row(), "layout", layout(0, VIEWPORT));
    await fireEvent(row(), "contentSizeChange", TABS.length * (TAB_WIDTH + GAP) - GAP, 44);
    for (const [index, tab] of TABS.entries()) await fireEvent(screen.getByRole("tab", { name: tab.label }), "layout", layout(index * (TAB_WIDTH + GAP), TAB_WIDTH));
    return { onChange, change: (selected: string) => view.rerender(element(selected)) };
  }

  beforeEach(() => scrollTo.mockClear());

  it("keeps every tab on one line and never stacks them, at any text size", async () => {
    setFontScale(LARGE_TEXT_FONT_SCALE + 1);
    await renderTabs("home");
    expect(screen.getByText("Who can craft?").props.numberOfLines).toBe(1);
    expect(StyleSheet.flatten(screen.getByLabelText("Sections").props.style).flexDirection).toBe("row");
    expect(row().props.horizontal).toBe(true);
  });

  it("gives the selected tab the weight of the others, so selecting one never moves the tabs after it", async () => {
    await renderTabs("home");
    const weight = (name: string) => StyleSheet.flatten(screen.getByText(name).props.style).fontWeight;
    expect(weight("Home")).toBe(weight("Titles"));
  });

  it("still tells a screen reader the tabs and which is selected, and reports a press", async () => {
    const { onChange } = await renderTabs("roster");
    expect(screen.getByLabelText("Sections").props.accessibilityRole).toBe("tablist");
    expect(screen.getByRole("tab", { name: "Roster", selected: true })).toBeTruthy();
    fireEvent.press(screen.getByRole("tab", { name: "Titles" }));
    expect(onChange).toHaveBeenCalledWith("titles");
  });

  it("is a full touch target tall", async () => {
    await renderTabs("home");
    expect(StyleSheet.flatten(screen.getByRole("tab", { name: "Home" }).props.style).minHeight).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });

  it("opens with the selected tab in view when it is cut off", async () => {
    await renderTabs("crafting");
    expect(scrollTo).toHaveBeenLastCalledWith({ x: END, animated: false });
  });

  it("brings a tab in a margin short of the edge when more tabs follow it", async () => {
    await renderTabs("titles");
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 3 * (TAB_WIDTH + GAP) + TAB_WIDTH + GAP - VIEWPORT, animated: false });
  });

  it("does not move when the selected tab is already showing", async () => {
    await renderTabs("home");
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("scrolls the newly selected tab into view when the selection changes", async () => {
    const { change } = await renderTabs("home");
    await change("crafting");
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenLastCalledWith({ x: END, animated: false });
  });

  it("follows where the reader has scrolled to: a tab they scrolled to and picked stays put", async () => {
    const { change } = await renderTabs("home");
    await fireEvent.scroll(row(), { nativeEvent: { contentOffset: { x: 200, y: 0 } } });
    await change("firsts");
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
