import { onAccountLeft } from "@platform/mobile";
import { fakeFiles, File, resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { PICKER_INBOX, pickedOnIos } from "@platform/mobile/test-support/pickedOnIos";
import { render } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import RootLayout from "../app/_layout";
import { MAX_FILES_AT_ONCE } from "../src/constants/capture";
import { pickDocuments } from "../src/features/capture/pickFiles";
import { chooseHeldFile } from "../src/features/uploads/pickHeldFile";

jest.mock("@platform/mobile", () => ({
  ...jest.requireActual("@platform/mobile"),
  onAccountLeft: jest.fn(),
}));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("../src/features/account/RootStack", () => ({ __esModule: true, default: () => null }));

// What an earlier pick can have left behind: iOS's copy, and Expo's if the app was killed before taking it.
const LEFT_BEHIND = [`${PICKER_INBOX}/lease.pdf`, "cache:/DocumentPicker/0f3a.pdf"];
const accountLeft = jest.mocked(onAccountLeft).mock.calls[0]![1];
const picker = jest.mocked(DocumentPicker.getDocumentAsync);

beforeEach(() => {
  resetFakeFiles();
  picker.mockReset();
});

describe("a document picked on the phone", () => {
  it("is held for upload with no copy left anywhere else", async () => {
    picker.mockImplementation(pickedOnIos("lease.pdf"));
    const held = await chooseHeldFile(["application/pdf"]);
    expect(fakeFiles()).toEqual([held?.uri]);
    expect(held?.uri).toContain("held-uploads");
  });

  it("leaves only the copies Capture goes on to queue, none for files past the limit", async () => {
    picker.mockImplementation(pickedOnIos(...Array.from({ length: MAX_FILES_AT_ONCE + 2 }, (_, index) => `receipt-${index}.pdf`)));
    const picked = await pickDocuments();
    expect(picked).toHaveLength(MAX_FILES_AT_ONCE);
    expect(fakeFiles()).toEqual(picked.map(({ uri }) => uri));
  });

  it("doesn't keep iOS's copy when the pick fails after iOS made it", async () => {
    picker.mockImplementation(async () => {
      new File(PICKER_INBOX, "lease.pdf").writeSync("pdf");
      throw new Error("disk full");
    });
    await expect(chooseHeldFile(["application/pdf"])).rejects.toThrow("disk full");
    expect(fakeFiles()).toEqual([]);
  });
});

describe("a picker's copy left on the phone", () => {
  it("is removed at launch", async () => {
    resetFakeFiles([...LEFT_BEHIND, "cache:/other/keep.txt"]);
    await render(<RootLayout />);
    expect(fakeFiles()).toEqual(["cache:/other/keep.txt"]);
  });

  it("goes when the account leaves the phone", () => {
    resetFakeFiles(LEFT_BEHIND);
    accountLeft();
    expect(fakeFiles()).toEqual([]);
  });
});
