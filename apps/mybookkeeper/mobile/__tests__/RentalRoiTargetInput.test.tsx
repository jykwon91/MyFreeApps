import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { RENTAL_ROI_MESSAGES as MESSAGES, RENTAL_ROI_TARGET_INPUT_MIN_WIDTH } from "../src/constants/rentalRoi";
import RentalRoiTargetInput from "../src/features/analytics/RentalRoiTargetInput";

let mockDecimalSeparator: "." | "," = ".";
// deviceDecimalSeparator reads the device locale through this.
jest.mock("@platform/core/utils/localeDecimalSeparator", () => ({ localeDecimalSeparator: () => mockDecimalSeparator }));

async function showInput(isUpdating = false) {
  await render(<RentalRoiTargetInput isUpdating={isUpdating} onChange={jest.fn()} value={8} />);
  return screen.getByTestId("rental-roi-target-input");
}

describe("RentalRoiTargetInput accessibility", () => {
  afterEach(() => setFontScale(1));

  it("gives the label to the input and leaves the visible label out of the reading order", async () => {
    const input = await showInput();

    expect(input.props.accessibilityLabel).toBe(MESSAGES.targetLabel);
    const label = screen.getByText(MESSAGES.targetLabel, { includeHiddenElements: true });
    expect(label.props.importantForAccessibility).toBe("no");
    expect(label.props.accessibilityElementsHidden).toBe(true);
    expect(screen.queryByText(MESSAGES.targetLabel)).toBeNull();
    expect(screen.getAllByLabelText(MESSAGES.targetLabel)).toHaveLength(1);
  });

  it("is not fixed at 72 wide", async () => {
    const input = await showInput();
    const style = StyleSheet.flatten(input.props.style);
    expect(style.width).toBeUndefined();
    expect(style.minWidth).toBe(RENTAL_ROI_TARGET_INPUT_MIN_WIDTH);
  });

  it("grows with the text size so the typed number is not cut off", async () => {
    setFontScale(2);
    const large = await showInput();
    expect(StyleSheet.flatten(large.props.style).minWidth).toBe(RENTAL_ROI_TARGET_INPUT_MIN_WIDTH * 2);
  });

  it("shows the updating region as a busy progress indicator while updating", async () => {
    await showInput(true);
    expect(screen.getByRole("progressbar", { name: MESSAGES.updatingLabel })).toBeTruthy();
  });
});

describe("RentalRoiTargetInput typed percentage", () => {
  beforeEach(() => {
    mockDecimalSeparator = ",";
  });
  afterEach(() => {
    mockDecimalSeparator = ".";
  });

  async function typeAndBlur(text: string, onChange = jest.fn()) {
    await render(<RentalRoiTargetInput isUpdating={false} onChange={onChange} value={8} />);
    await act(async () => {
      fireEvent.changeText(screen.getByTestId("rental-roi-target-input"), text);
    });
    await act(async () => {
      fireEvent(screen.getByTestId("rental-roi-target-input"), "blur");
    });
    return { input: screen.getByTestId("rental-roi-target-input"), onChange };
  }

  it.each(["7,5", "7.5"])("commits %s as 7.5 on a comma keypad", async (text) => {
    const { input, onChange } = await typeAndBlur(text);
    expect(onChange).toHaveBeenCalledWith(7.5);
    expect(input.props.value).toBe("7,5");
    expect(screen.queryByText(MESSAGES.targetInvalid(","))).toBeNull();
  });

  it("keeps a separator typed so far without an error, so a pause after it is not flagged", async () => {
    const { onChange } = await typeAndBlur("5,");
    expect(onChange).toHaveBeenCalledWith(5);
    expect(screen.queryByText(MESSAGES.targetInvalid(","))).toBeNull();
  });

  it.each(["7%", "7,555"])("reads %s as a percentage on a comma keypad", async (text) => {
    const { onChange } = await typeAndBlur(text);
    expect(onChange).toHaveBeenCalledWith(text === "7%" ? 7 : 7.56);
    expect(screen.queryByText(MESSAGES.targetInvalid(","))).toBeNull();
  });

  it.each(["101", "7.555"])("refuses %s with the error instead of clamping to 100", async (text) => {
    const { onChange } = await typeAndBlur(text);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(MESSAGES.targetInvalid(","))).toBeTruthy();
  });

  it("names text that isn't a number and sends nothing, instead of using the default", async () => {
    const { input, onChange } = await typeAndBlur("abc");
    expect(onChange).not.toHaveBeenCalled();
    expect(input.props.value).toBe("abc");
    expect(screen.getByText(MESSAGES.targetInvalid(","))).toBeTruthy();
    expect(input.props.accessibilityHint).toBe(MESSAGES.targetInvalid(","));
    expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledWith(expect.stringContaining(MESSAGES.targetInvalid(",")), expect.anything());
  });
});
