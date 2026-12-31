import { render, screen } from "@testing-library/react-native";
import NowScreen from "../src/features/now/NowScreen";
import PlacesScreen from "../src/features/places/PlacesScreen";

describe("the first tabs, before any visit exists", () => {
  it("Now says there is nothing to log and what will appear", async () => {
    await render(<NowScreen />);
    expect(screen.getByRole("header", { name: "Nothing to log right now" })).toBeTruthy();
    expect(screen.getByText(/your visit will start here/)).toBeTruthy();
  });

  it("Places says no places yet", async () => {
    await render(<PlacesScreen />);
    expect(screen.getByRole("header", { name: "No places yet" })).toBeTruthy();
  });
});
