import { fireEvent, render, screen } from "@testing-library/react-native";
import { setStringAsync } from "expo-clipboard";
import { Pressable, Text } from "react-native";
import ToastProvider from "../components/ToastProvider";
import { useCopyText } from "../hooks/useCopyText";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));

const clipboard = jest.mocked(setStringAsync);

function CopyIt() {
  const copyText = useCopyText();
  return (
    <Pressable accessibilityRole="button" onPress={() => void copyText("/cast Life Tap", "Copied it", "Couldn't copy it")}>
      <Text>Copy</Text>
    </Pressable>
  );
}

async function pressCopy() {
  await render(
    <ToastProvider bottomOffset={0}>
      <CopyIt />
    </ToastProvider>,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Copy" }));
}

describe("useCopyText", () => {
  beforeEach(() => clipboard.mockReset());

  it("puts the text on the clipboard and says so", async () => {
    clipboard.mockResolvedValue(true);
    await pressCopy();
    expect(clipboard).toHaveBeenCalledWith("/cast Life Tap");
    expect(await screen.findByText("Copied it")).toBeTruthy();
  });

  it("says so when the clipboard reports it didn't copy", async () => {
    clipboard.mockResolvedValue(false);
    await pressCopy();
    expect(await screen.findByText("Couldn't copy it")).toBeTruthy();
    expect(screen.queryByText("Copied it")).toBeNull();
  });

  it("says when the phone won't take it", async () => {
    clipboard.mockRejectedValue(new Error("no clipboard"));
    await pressCopy();
    expect(await screen.findByText("Couldn't copy it")).toBeTruthy();
    expect(screen.queryByText("Copied it")).toBeNull();
  });
});
