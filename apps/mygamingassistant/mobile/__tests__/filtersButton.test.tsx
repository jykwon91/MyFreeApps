import { render, screen } from "@testing-library/react-native";
import FiltersButton from "../src/components/filters/FiltersButton";

describe("the filters button", () => {
  it("draws its own outline in a page", async () => {
    await render(<FiltersButton count={0} onPress={() => {}} />);
    expect(screen.getByRole("button", { name: "Filters" })).toHaveStyle({ borderWidth: 1 });
  });

  it("leaves the outline to iOS in the navigation bar, which draws its own", async () => {
    await render(<FiltersButton count={2} isHeaderButton onPress={() => {}} />);
    expect(screen.getByRole("button", { name: "Filters (2)" })).toHaveStyle({ borderWidth: 0 });
  });
});
