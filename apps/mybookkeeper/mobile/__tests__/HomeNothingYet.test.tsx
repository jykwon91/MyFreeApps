import { fireEvent, render, screen } from "@testing-library/react-native";
import HomeNothingYet from "../src/features/home/HomeNothingYet";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (path: string) => mockPush(path) } }));

beforeEach(() => jest.clearAllMocks());

describe("HomeNothingYet", () => {
  it("offers a photo to someone who can add documents", async () => {
    await render(<HomeNothingYet canWrite />);
    expect(screen.getByText("Nothing here yet")).toBeTruthy();
    expect(screen.getByText("Snap a receipt and I'll start your books.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Take a photo" }));
    expect(mockPush).toHaveBeenCalledWith("/camera");
  });

  it("offers a viewer no action", async () => {
    await render(<HomeNothingYet canWrite={false} />);
    expect(screen.getByText("Numbers will show up here once someone adds a document.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Take a photo" })).toBeNull();
  });
});
