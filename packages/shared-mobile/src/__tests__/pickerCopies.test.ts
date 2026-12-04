import { Platform } from "react-native";
import * as Application from "expo-application";
import { Directory, fakeFiles, File, resetFakeFiles } from "../../test-support/fakeFileSystem";
import { PICKER_INBOX } from "../../test-support/pickedOnIos";
import { reportClientError } from "../errorReporting/errorReporter";
import { clearPickerCopies, releasePickedFile } from "../utils/pickerCopies";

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

  it("reports a folder that won't delete, and carries on", () => {
    resetFakeFiles([IN_THE_CACHE]);
    jest.spyOn(Directory.prototype, "delete").mockImplementation(() => {
      throw new Error("busy");
    });
    expect(() => clearPickerCopies()).not.toThrow();
    expect(reportClientError).toHaveBeenCalledWith(expect.objectContaining({ code: "picked_file_cleanup_failed" }));
  });

  it("says so when it can't tell where iOS keeps its copies, and still removes Expo's", () => {
    jest.replaceProperty(Application, "applicationId", null);
    resetFakeFiles([IN_THE_CACHE]);
    clearPickerCopies();
    expect(fakeFiles()).toEqual([]);
    expect(reportClientError).toHaveBeenCalledWith(expect.objectContaining({ code: "picked_file_cleanup_failed" }));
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
    expect(reportClientError).toHaveBeenCalledWith(expect.objectContaining({ code: "picked_file_cleanup_failed" }));
  });
});
