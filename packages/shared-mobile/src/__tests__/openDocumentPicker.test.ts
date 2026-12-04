import * as DocumentPicker from "expo-document-picker";
import { Platform } from "react-native";
import { fakeFiles, File, resetFakeFiles } from "../../test-support/fakeFileSystem";
import { PICKER_INBOX, pickedOnIos } from "../../test-support/pickedOnIos";
import { openDocumentPicker } from "../utils/openDocumentPicker";

jest.mock("expo-application", () => jest.requireActual("../../test-support/fakeApplication"));
jest.mock("expo-file-system", () => jest.requireActual("../../test-support/fakeFileSystem"));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));

const picker = jest.mocked(DocumentPicker.getDocumentAsync);
const IN_THE_INBOX = `${PICKER_INBOX}/lease.pdf`;

beforeEach(() => {
  resetFakeFiles();
  picker.mockReset();
});

afterEach(() => {
  jest.restoreAllMocks();
});

it("asks for a copy of the app's own, whatever else is asked for", async () => {
  picker.mockImplementation(pickedOnIos("lease.pdf"));
  // Without the copy, the one handed back would be iOS's, gone before it could be read.
  await openDocumentPicker({ type: ["application/pdf"], multiple: true, ...{ copyToCacheDirectory: false } });
  expect(picker).toHaveBeenCalledWith({ type: ["application/pdf"], multiple: true, copyToCacheDirectory: true });
});

it("hands back the pick, leaving Expo's copy and not iOS's", async () => {
  picker.mockImplementation(pickedOnIos("lease.pdf"));
  const result = await openDocumentPicker({});
  expect(result.assets?.map(({ uri }) => uri)).toEqual(["cache:/DocumentPicker/lease.pdf"]);
  expect(fakeFiles()).toEqual(["cache:/DocumentPicker/lease.pdf"]);
});

it("removes iOS's copy when the pick fails", async () => {
  picker.mockImplementation(async () => {
    new File(IN_THE_INBOX).writeSync("pdf");
    throw new Error("disk full");
  });
  await expect(openDocumentPicker({})).rejects.toThrow("disk full");
  expect(fakeFiles()).toEqual([]);
});

it("leaves Android alone, which has no inbox", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  resetFakeFiles([IN_THE_INBOX]);
  picker.mockResolvedValue({ canceled: true, assets: null });
  await openDocumentPicker({});
  expect(fakeFiles()).toEqual([IN_THE_INBOX]);
});
