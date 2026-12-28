import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import FormSkeleton from "../components/FormSkeleton";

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
});
