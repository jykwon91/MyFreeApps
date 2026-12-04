import { Platform } from "react-native";
import { fakeFiles, File, resetFakeFiles } from "../../test-support/fakeFileSystem";
import { PICKER_INBOX, pickedOnIos } from "../../test-support/pickedOnIos";
import { reportClientError } from "../errorReporting/errorReporter";
import { clearingPickerInbox, clearPickerCopies, releasePickedFile } from "../utils/pickerCopies";

jest.mock("expo-application", () => jest.requireActual("../../test-support/fakeApplication"));
jest.mock("expo-file-system", () => jest.requireActual("../../test-support/fakeFileSystem"));
jest.mock("../errorReporting/errorReporter", () => ({ reportClientError: jest.fn() }));

const IN_THE_INBOX = `${PICKER_INBOX}/lease.pdf`;
const IN_THE_CACHE = "cache:/DocumentPicker/0f3a.pdf";
const UNRELATED = "cache:/other/keep.txt";

beforeEach(() => {
  resetFakeFiles();
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("clearingPickerInbox", () => {
  it("hands back the pick, leaving Expo's copy and not iOS's", async () => {
    const result = await clearingPickerInbox(pickedOnIos("lease.pdf"));
    expect(result.assets.map(({ uri }) => uri)).toEqual(["cache:/DocumentPicker/lease.pdf"]);
    expect(fakeFiles()).toEqual(["cache:/DocumentPicker/lease.pdf"]);
  });

  it("removes iOS's copy when the pick fails", async () => {
    const pick = async (): Promise<void> => {
      new File(IN_THE_INBOX).writeSync("pdf");
      throw new Error("disk full");
    };
    await expect(clearingPickerInbox(pick)).rejects.toThrow("disk full");
    expect(fakeFiles()).toEqual([]);
  });

  it("leaves Android alone, which has no inbox", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    resetFakeFiles([IN_THE_INBOX]);
    await clearingPickerInbox(async () => null);
    expect(fakeFiles()).toEqual([IN_THE_INBOX]);
  });
});

describe("clearPickerCopies", () => {
  it("removes both kinds of copy and nothing else", () => {
    resetFakeFiles([IN_THE_INBOX, IN_THE_CACHE, UNRELATED]);
    clearPickerCopies();
    expect(fakeFiles()).toEqual([UNRELATED]);
  });

  it("removes Expo's copies on Android", () => {
    jest.replaceProperty(Platform, "OS", "android");
    resetFakeFiles([IN_THE_CACHE, UNRELATED]);
    clearPickerCopies();
    expect(fakeFiles()).toEqual([UNRELATED]);
  });
});

describe("releasePickedFile", () => {
  it("removes the file, and doesn't mind one that's already gone", () => {
    resetFakeFiles([IN_THE_CACHE, UNRELATED]);
    releasePickedFile(IN_THE_CACHE);
    releasePickedFile(IN_THE_CACHE);
    expect(fakeFiles()).toEqual([UNRELATED]);
    expect(reportClientError).not.toHaveBeenCalled();
  });

  it("reports a file that won't delete instead of throwing", () => {
    resetFakeFiles([IN_THE_CACHE]);
    jest.spyOn(File.prototype, "delete").mockImplementation(() => {
      throw new Error("busy");
    });
    expect(() => releasePickedFile(IN_THE_CACHE)).not.toThrow();
    expect(reportClientError).toHaveBeenCalledWith(expect.objectContaining({ code: "download_cleanup_failed" }));
  });
});
