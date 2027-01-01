import { setStringAsync } from "expo-clipboard";
import { copyText } from "../utils/copyText";

jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));

const clipboard = jest.mocked(setStringAsync);

describe("copyText", () => {
  it("puts the text on the clipboard and says it did", async () => {
    clipboard.mockResolvedValueOnce(true);

    expect(await copyText("Hello there")).toBe(true);
    expect(clipboard).toHaveBeenCalledWith("Hello there");
  });

  it("says so when the phone reports it didn't copy", async () => {
    clipboard.mockResolvedValueOnce(false);

    expect(await copyText("Hello there")).toBe(false);
  });

  it("says so when the phone won't take it", async () => {
    clipboard.mockRejectedValueOnce(new Error("no clipboard"));

    expect(await copyText("Hello there")).toBe(false);
  });
});
