import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import FormSkeleton from "../components/FormSkeleton";
import { SKELETON_BLANK_LINE } from "../constants/skeleton";

const bars = (testID: string) => screen.queryAllByTestId(testID, { hidden: true });
const flat = (testID: string, index = 0) => StyleSheet.flatten(screen.getAllByTestId(testID, { hidden: true })[index].props.style);

describe("FormSkeleton", () => {
  it("draws each control, a label bar over all but a switch and a fact", async () => {
    await render(
      <FormSkeleton
        fields={["input", "picker", "switch", "fact", "date", { choice: ["One", "Two", "Three"] }, { multiline: 120 }]}
        label="Loading this form"
      />,
    );

    expect(bars("form-skeleton-input")).toHaveLength(1);
    expect(bars("form-skeleton-picker")).toHaveLength(1);
    expect(bars("form-skeleton-switch")).toHaveLength(1);
    expect(bars("form-skeleton-date")).toHaveLength(1);
    expect(bars("form-skeleton-choice")).toHaveLength(1);
    expect(bars("form-skeleton-multiline")).toHaveLength(1);
    expect(bars("fact-skeleton-value")).toHaveLength(1);
    expect(bars("form-skeleton-label")).toHaveLength(5);
  });

  it("reads as one busy region to a screen reader, by the label it is given", async () => {
    await render(<FormSkeleton fields={["input"]} label="Loading this form" />);

    expect(screen.getByLabelText("Loading this form")).toBeTruthy();
  });

  it("lays out a label line at the label's own size and weight, and a date's label one size up", async () => {
    await render(<FormSkeleton fields={["input", "date"]} label="Loading this form" />);

    expect(flat("form-skeleton-label-sizer", 0)).toMatchObject({ fontSize: 12, fontWeight: "500" });
    expect(flat("form-skeleton-label-sizer", 1)).toMatchObject({ fontSize: 14, fontWeight: "500" });
  });

  it("lays out a hint and a paragraph with the form's own words, so they wrap as they do in the form", async () => {
    await render(<FormSkeleton fields={[{ control: "input", hint: "For example Chase." }, { paragraph: "A balance is only true as of a date." }]} label="Loading this form" />);

    expect(screen.getByTestId("form-skeleton-hint-sizer", { hidden: true }).props.children).toBe("For example Chase.");
    expect(screen.getByTestId("form-skeleton-paragraph-sizer", { hidden: true }).props.children).toBe("A balance is only true as of a date.");
    expect(flat("form-skeleton-hint-sizer")).toMatchObject({ fontSize: 12 });
    expect(flat("form-skeleton-paragraph-sizer")).toMatchObject({ fontSize: 14 });
  });

  it("sizes a hint under a list of options at the size the form draws it", async () => {
    await render(<FormSkeleton fields={[{ control: { choice: ["Fixed", "ARM"] }, hint: "Whether the rate can move.", hintSize: "sm" }]} label="Loading this form" />);

    expect(flat("form-skeleton-hint-sizer")).toMatchObject({ fontSize: 14 });
  });

  it("draws a section's heading and the fields in it", async () => {
    await render(<FormSkeleton fields={[{ section: { heading: "What it costs", fields: [{ paragraph: "Words." }, "input"] } }]} label="Loading this form" />);

    expect(screen.getByTestId("form-skeleton-heading-sizer", { hidden: true }).props.children).toBe("What it costs");
    expect(flat("form-skeleton-heading-sizer")).toMatchObject({ fontSize: 16, fontWeight: "600" });
    expect(bars("form-skeleton-paragraph")).toHaveLength(1);
    expect(bars("form-skeleton-input")).toHaveLength(1);
  });

  it("lays out one row per option, each with its own label", async () => {
    await render(<FormSkeleton fields={[{ choice: ["Fixed rate", "Adjustable"] }]} label="Loading this form" />);

    expect(screen.getAllByText(/Fixed rate|Adjustable/, { hidden: true })).toHaveLength(2);
  });

  it("lays out a label with the form's own words and its asterisk, so a long label wraps as it does in the form", async () => {
    await render(<FormSkeleton fields={[{ control: "input", label: "Remaining balance ($)", required: true }, { control: "input" }]} label="Loading this form" />);

    expect(screen.getAllByTestId("form-skeleton-label-sizer", { hidden: true }).map((sizer) => sizer.props.children)).toEqual(["Remaining balance ($) *", SKELETON_BLANK_LINE]);
  });

  it("lays out a switch's words beside it, a button's text inside it and a fact's label above its value", async () => {
    await render(
      <FormSkeleton
        fields={[{ control: "switch", label: "This plan has a usage-based bill credit" }, { control: "button", label: "Save changes" }, { control: "fact", label: "Property" }]}
        label="Loading this form"
      />,
    );

    expect(screen.getByText("This plan has a usage-based bill credit", { hidden: true })).toBeTruthy();
    expect(screen.getByText("Save changes", { hidden: true })).toBeTruthy();
    expect(screen.getByTestId("fact-skeleton-label-sizer", { hidden: true }).props.children).toBe("Property");
    expect(bars("form-skeleton-label")).toHaveLength(0);
  });

  it("lays out fields side by side in a row, each taking its share of the width", async () => {
    await render(
      <FormSkeleton
        fields={[{ row: [{ flex: 1, field: { control: "input", label: "State" } }, { flex: 2, field: { control: "input", label: "ZIP" } }] }]}
        label="Loading this form"
      />,
    );

    const [state, zip] = screen.getAllByTestId("form-skeleton-input", { hidden: true });
    expect(StyleSheet.flatten(state.parent?.parent?.parent?.props.style ?? {}).flex).toBe(1);
    expect(StyleSheet.flatten(zip.parent?.parent?.parent?.props.style ?? {}).flex).toBe(2);
    expect(bars("form-skeleton-label")).toHaveLength(2);
  });

  it("lays out a picker's own value beside its arrow, and a date's buttons by their words", async () => {
    await render(<FormSkeleton fields={[{ control: "picker", value: "Not Sure Yet" }, "date"]} label="Loading this form" />);

    expect(screen.getByText("Not Sure Yet", { hidden: true })).toBeTruthy();
    expect(screen.getByText("Change", { hidden: true })).toBeTruthy();
    expect(screen.getByText("Clear", { hidden: true })).toBeTruthy();
  });

  it("pulls a tight paragraph up against the field above it", async () => {
    await render(<FormSkeleton fields={[{ paragraph: "A note.", tight: true }, { paragraph: "Another." }]} label="Loading this form" />);

    const [tight, loose] = screen.getAllByTestId("form-skeleton-paragraph", { hidden: true });
    expect(StyleSheet.flatten(tight.parent?.parent?.props.style).marginTop).toBe(-8);
    expect(StyleSheet.flatten(loose.parent?.parent?.props.style)?.marginTop).toBeUndefined();
  });

  it("lays out a heading at the heading's size and weight, and a switch's note inside the switch row", async () => {
    await render(
      <FormSkeleton
        fields={[{ paragraph: "Files", size: "lg", weight: "600" }, { control: "switch", label: "Start with the usual sections", hint: "Wi-Fi, parking and trash." }]}
        label="Loading this form"
      />,
    );

    expect(flat("form-skeleton-paragraph-sizer")).toMatchObject({ fontSize: 18, fontWeight: "600" });
    expect(screen.getByText("Wi-Fi, parking and trash.", { hidden: true })).toBeTruthy();
    expect(bars("form-skeleton-hint")).toHaveLength(0);
  });
});
