import { clearPickerCopies } from "@platform/mobile";
import { render } from "@testing-library/react-native";
import RootLayout from "../app/_layout";

jest.mock("@platform/mobile", () => ({
  ...jest.requireActual("@platform/mobile"),
  clearPickerCopies: jest.fn(),
  RootProviders: ({ children }: { children: unknown }) => children,
  useReportedScreen: jest.fn(),
}));
jest.mock("../src/features/navigation/RootStack", () => ({ __esModule: true, default: () => null }));

describe("the root layout", () => {
  it("clears files picked for the Advisor that a closed app left behind, once, at launch", async () => {
    const { rerender } = await render(<RootLayout />);
    await rerender(<RootLayout />);
    expect(clearPickerCopies).toHaveBeenCalledTimes(1);
  });
});
