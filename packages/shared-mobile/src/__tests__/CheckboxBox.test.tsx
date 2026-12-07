import { render, screen } from "@testing-library/react-native";
import CheckboxBox from "../components/CheckboxBox";
import { CHECKBOX_DISABLED_OPACITY, CHECKBOX_GLYPH } from "../constants/checkbox";

describe("CheckboxBox", () => {
  it("draws the tick only when checked", async () => {
    await render(<CheckboxBox isChecked size={24} variant="outline" />);
    expect(screen.getByText(CHECKBOX_GLYPH, { includeHiddenElements: true })).toBeTruthy();
  });

  it("draws no tick when unchecked", async () => {
    await render(<CheckboxBox isChecked={false} size={24} variant="outline" />);
    expect(screen.queryByText(CHECKBOX_GLYPH, { includeHiddenElements: true })).toBeNull();
  });

  it("is hidden from screen readers: the row it sits in carries the state", async () => {
    await render(<CheckboxBox isChecked size={24} variant="filled" />);
    const glyph = screen.getByText(CHECKBOX_GLYPH, { includeHiddenElements: true });
    expect(glyph.parent?.props.accessibilityElementsHidden).toBe(true);
    expect(glyph.parent?.props.importantForAccessibility).toBe("no-hide-descendants");
  });

  it("dims when disabled", async () => {
    await render(<CheckboxBox isChecked isDisabled size={24} variant="outline" />);
    const box = screen.getByText(CHECKBOX_GLYPH, { includeHiddenElements: true }).parent;
    expect(box?.props.style.opacity).toBe(CHECKBOX_DISABLED_OPACITY);
  });
});
