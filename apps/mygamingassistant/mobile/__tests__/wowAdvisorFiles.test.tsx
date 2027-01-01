import { ADVISOR_FILE_MAX_BYTES } from "@mygamingassistant/api-client/wow/data/advisor/advisorConfig";
import { ADVISOR_FILE_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorFileCopy";
import * as addUploadTextModule from "@mygamingassistant/api-client/wow/lib/advisor/addUploadText";
import { uploadsValue, NO_UPLOADS } from "@mygamingassistant/api-client/wow/lib/advisor/uploadsStore";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { PROFESSIONS_FILE, SYNDICATOR_FILE, TEST_CHARACTER } from "@mygamingassistant/api-client/testSupport/advisorFiles";
import { reportClientError } from "@platform/mobile";
import { fakeFiles, File, Paths, resetFakeFiles, setFakeFileSize } from "@platform/mobile/test-support/fakeFileSystem";
import { act, renderHook } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import { nextFrame } from "../src/utils/nextFrame";
import * as readPickedModule from "../src/utils/readPickedAdvisorFile";
import { ADVISOR_FILE_ERROR_CODES } from "../src/constants/wowAdvisorFile";
import { useImportAdvisorFiles } from "../src/features/wow/advisor/useImportAdvisorFiles";
import type { AdvisorFileOutcome } from "../src/types/AdvisorFileOutcome";
import "../src/lib/store";

// The fake file system reads synchronously only; the phone reads asynchronously, off the JavaScript thread.
jest.mock("expo-file-system", () => {
  const fake = jest.requireActual("@platform/mobile/test-support/fakeFileSystem");
  fake.File.prototype.text = async function text(this: { textSync(): string }) {
    return this.textSync();
  };
  return fake;
});
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("../src/utils/nextFrame", () => ({ nextFrame: jest.fn(() => Promise.resolve()) }));
jest.mock("@platform/mobile", () => ({ ...jest.requireActual("@platform/mobile"), reportClientError: jest.fn() }));

/** The part of a real File the fake lacks (see the mock above). */
interface FileReads {
  text(): Promise<string>;
}

const getDocument = jest.mocked(DocumentPicker.getDocumentAsync);
const MODIFIED = 1_700_000_000_000;

interface Seeded {
  name: string;
  text: string;
  size?: number;
}

/** One of the picker's copies in the cache, with its text in the fake file system. */
function pickedAsset({ name, text, size }: Seeded) {
  const copy = new File("cache:/DocumentPicker", name);
  copy.writeSync(text);
  setFakeFileSize(copy.uri, size ?? text.length);
  return { uri: copy.uri, name, size: size ?? text.length, lastModified: MODIFIED };
}

/** What the picker hands back next. */
function picks(...seeded: Seeded[]): void {
  getDocument.mockResolvedValueOnce({ canceled: false, assets: seeded.map(pickedAsset) } as DocumentPicker.DocumentPickerResult);
}

function importer() {
  return renderHook(() => useImportAdvisorFiles(TEST_CHARACTER));
}

async function pickOnce(result: { current: ReturnType<typeof useImportAdvisorFiles> }): Promise<AdvisorFileOutcome> {
  let outcome: AdvisorFileOutcome | undefined;
  await act(async () => {
    outcome = await result.current.pick();
  });
  if (!outcome) throw new Error("no outcome");
  return outcome;
}

/** The picker's copies still in the cache. */
function leftBehind(): string[] {
  return fakeFiles().filter((uri) => uri.startsWith("cache:"));
}

function problemText(outcome: AdvisorFileOutcome): string {
  if (outcome.kind !== "problem") throw new Error(`expected a problem, got ${outcome.kind}`);
  return outcome.message;
}

beforeEach(() => {
  resetFakeFiles();
  getDocument.mockReset();
  jest.mocked(reportClientError).mockClear();
  uploadsValue.remove();
});

describe("picking the Advisor's files", () => {
  it("asks for any file, more than one, and reads the one picked", async () => {
    picks({ name: "Syndicator.lua", text: SYNDICATOR_FILE });
    const { result } = await importer();
    expect(await pickOnce(result)).toEqual({ kind: "saved" });
    expect(getDocument).toHaveBeenCalledWith({ type: ["*/*"], multiple: true, copyToCacheDirectory: true });
    expect(result.current.uploads.bags["test character 1"]).toEqual({
      character: TEST_CHARACTER,
      savedAt: MODIFIED,
      items: {
        14342: { bags: 3, bank: 2, mail: 0, auctions: 5, unbound: 5 },
        100: { bags: 1, bank: 0, mail: 1, auctions: 0, unbound: 1 },
      },
    });
    expect(result.current.problem).toBeNull();
  });

  it("reads both files in one pick, and saves them for the next launch", async () => {
    picks({ name: "Syndicator.lua", text: SYNDICATOR_FILE }, { name: "MGAProfessions.lua", text: PROFESSIONS_FILE });
    const { result } = await importer();
    expect(await pickOnce(result)).toEqual({ kind: "saved" });
    expect(Object.keys(result.current.uploads.bags)).toEqual(["test character 1"]);
    expect(result.current.uploads.log?.known).toEqual([18560]);
    expect(getWowPlatform().storage.read("mga.wowForever.advisor.uploads.v1")).toContain('"known":[18560]');
  });

  it("shows picking while the picker is open, then reading (drawn before the parse starts), then rests", async () => {
    let finish: (result: DocumentPicker.DocumentPickerResult) => void = () => undefined;
    getDocument.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const { result } = await importer();
    let outcome: Promise<AdvisorFileOutcome> | undefined;
    await act(async () => {
      outcome = result.current.pick();
    });
    expect(result.current.phase).toBe("picking");
    let drawn: () => void = () => undefined;
    jest.mocked(nextFrame).mockReturnValueOnce(new Promise((resolve) => (drawn = resolve)));
    await act(async () => {
      finish({ canceled: false, assets: [pickedAsset({ name: "Syndicator.lua", text: SYNDICATOR_FILE })] } as DocumentPicker.DocumentPickerResult);
    });
    // The frame that shows "Reading…" hasn't been drawn yet, so nothing has been parsed.
    expect(result.current.phase).toBe("reading");
    expect(result.current.uploads).toEqual(NO_UPLOADS);
    await act(async () => {
      drawn();
      expect(await outcome).toEqual({ kind: "saved" });
    });
    expect(result.current.phase).toBe("idle");
  });

  it("lets go of the picker's copies when the file was read, and when it wasn't", async () => {
    picks({ name: "Syndicator.lua", text: SYNDICATOR_FILE });
    const { result } = await importer();
    await pickOnce(result);
    expect(leftBehind()).toEqual([]);
    picks({ name: "Syndicator.lua", text: "A = {" });
    await pickOnce(result);
    expect(leftBehind()).toEqual([]);
  });

  it("is silent when the person backs out", async () => {
    getDocument.mockResolvedValueOnce({ canceled: true, assets: null });
    const { result } = await importer();
    expect(await pickOnce(result)).toEqual({ kind: "cancelled" });
    expect(result.current.problem).toBeNull();
    expect(result.current.phase).toBe("idle");
    expect(reportClientError).not.toHaveBeenCalled();
  });

  it("ignores a second pick while one is open", async () => {
    let finish: (result: DocumentPicker.DocumentPickerResult) => void = () => undefined;
    getDocument.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const { result } = await importer();
    let first: Promise<AdvisorFileOutcome> | undefined;
    await act(async () => {
      first = result.current.pick();
    });
    expect(await pickOnce(result)).toEqual({ kind: "cancelled" });
    expect(getDocument).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish({ canceled: true, assets: null });
      await first;
    });
    expect(result.current.phase).toBe("idle");
  });
});

describe("the files it refuses, each with its own message", () => {
  async function refused(file: Seeded): Promise<{ message: string; stored: string | null }> {
    picks(file);
    const { result } = await importer();
    const named = problemText(await pickOnce(result));
    expect(result.current.problem).toBe(named);
    expect(result.current.uploads).toEqual(NO_UPLOADS);
    expect(leftBehind()).toEqual([]);
    // Each message says which file it is about.
    expect(named.startsWith(`${file.name}: `)).toBe(true);
    const message = named.slice(file.name.length + 2);
    return { message, stored: getWowPlatform().storage.read("mga.wowForever.advisor.uploads.v1") };
  }

  it("is empty", async () => {
    expect((await refused({ name: "Syndicator.lua", text: "", size: 0 })).message).toBe(ADVISOR_FILE_COPY.empty);
    expect((await refused({ name: "Syndicator.lua", text: " \n ", size: 3 })).message).toBe(ADVISOR_FILE_COPY.empty);
  });

  it("is over the size limit, by what the picker says and by the copy's own size, without reading it", async () => {
    const read = jest.spyOn(File.prototype as unknown as FileReads, "text");
    try {
      const bigText = "A = {}";
      expect((await refused({ name: "Syndicator.lua", text: bigText, size: ADVISOR_FILE_MAX_BYTES + 1 })).message).toBe(ADVISOR_FILE_COPY.tooBig);
      picks({ name: "Syndicator.lua", text: bigText, size: 6 });
      setFakeFileSize("cache:/DocumentPicker/Syndicator.lua", ADVISOR_FILE_MAX_BYTES + 1);
      const { result } = await importer();
      expect(problemText(await pickOnce(result))).toBe(`Syndicator.lua: ${ADVISOR_FILE_COPY.tooBig}`);
      expect(read).not.toHaveBeenCalled();
    } finally {
      read.mockRestore();
    }
  });

  it("isn't a .lua file", async () => {
    expect((await refused({ name: "Syndicator.txt", text: SYNDICATOR_FILE })).message).toBe(ADVISOR_FILE_COPY.notLua);
  });

  it("isn't text: it has NUL bytes, or bytes that were not UTF-8", async () => {
    expect((await refused({ name: "Syndicator.lua", text: "A = {}\u0000\u0001" })).message).toBe(ADVISOR_FILE_COPY.notText);
    expect((await refused({ name: "Syndicator.lua", text: "A = \uFFFD\uFFFD" })).message).toBe(ADVISOR_FILE_COPY.notText);
  });

  it("can't be read at all (the native read fails), and is reported by its code alone", async () => {
    const read = jest.spyOn(File.prototype as unknown as FileReads, "text").mockRejectedValueOnce(new Error("failed at cache:/DocumentPicker/Syndicator.lua for Test Character 1"));
    try {
      picks({ name: "Syndicator.lua", text: SYNDICATOR_FILE });
      const { result } = await importer();
      expect(problemText(await pickOnce(result))).toBe(`Syndicator.lua: ${ADVISOR_FILE_COPY.unreadable}`);
      expect(reportClientError).toHaveBeenCalledTimes(1);
      expect(reportClientError).toHaveBeenCalledWith({ description: expect.any(String), code: ADVISOR_FILE_ERROR_CODES.unreadable });
    } finally {
      read.mockRestore();
    }
  });

  it("hits a bug in the reading, says it isn't a saved file, and reports its code alone", async () => {
    const reading = jest.spyOn(addUploadTextModule, "addUploadText").mockImplementationOnce(() => {
      throw new TypeError("broke on Test Character 1");
    });
    try {
      picks({ name: "Syndicator.lua", text: SYNDICATOR_FILE });
      const { result } = await importer();
      expect(problemText(await pickOnce(result))).toBe(`Syndicator.lua: ${ADVISOR_FILE_COPY.notSavedVariables}`);
      expect(reportClientError).toHaveBeenCalledTimes(1);
      expect(reportClientError).toHaveBeenCalledWith({ description: expect.any(String), code: ADVISOR_FILE_ERROR_CODES.unexpected });
    } finally {
      reading.mockRestore();
    }
  });

  it("hits an error that isn't the file's own, says it couldn't be read, and reports its code alone", async () => {
    const reading = jest.spyOn(readPickedModule, "readPickedAdvisorFile").mockRejectedValueOnce(new Error("failed at cache:/DocumentPicker/Syndicator.lua for Test Character 1"));
    try {
      picks({ name: "Syndicator.lua", text: SYNDICATOR_FILE });
      const { result } = await importer();
      expect(problemText(await pickOnce(result))).toBe(`Syndicator.lua: ${ADVISOR_FILE_COPY.unreadable}`);
      expect(reportClientError).toHaveBeenCalledTimes(1);
      expect(reportClientError).toHaveBeenCalledWith({ description: expect.any(String), code: ADVISOR_FILE_ERROR_CODES.unexpected });
    } finally {
      reading.mockRestore();
    }
  });

  it("can't keep what it read, says the files couldn't be read, and reports its code alone", async () => {
    const writing = jest.spyOn(uploadsValue, "write").mockImplementationOnce(() => {
      throw new Error("disk full at /private/var/Test Character 1");
    });
    try {
      picks({ name: "Syndicator.lua", text: SYNDICATOR_FILE });
      const { result } = await importer();
      expect(problemText(await pickOnce(result))).toBe(ADVISOR_FILE_COPY.unreadable);
      expect(reportClientError).toHaveBeenCalledTimes(1);
      expect(reportClientError).toHaveBeenCalledWith({ description: expect.any(String), code: ADVISOR_FILE_ERROR_CODES.unexpected });
      expect(leftBehind()).toEqual([]);
    } finally {
      writing.mockRestore();
    }
  });

  it("is a file with no bytes in the copy, whatever the picker said", async () => {
    picks({ name: "Syndicator.lua", text: SYNDICATOR_FILE });
    setFakeFileSize("cache:/DocumentPicker/Syndicator.lua", 0);
    const { result } = await importer();
    expect(problemText(await pickOnce(result))).toBe(`Syndicator.lua: ${ADVISOR_FILE_COPY.empty}`);
    expect(reportClientError).not.toHaveBeenCalled();
  });

  it("is cut off, anywhere", async () => {
    for (const cut of [12, 80, SYNDICATOR_FILE.length - 10]) {
      expect((await refused({ name: "Syndicator.lua", text: SYNDICATOR_FILE.slice(0, cut) })).message).toBe(ADVISOR_FILE_COPY.notSavedVariables);
    }
    expect(reportClientError).not.toHaveBeenCalled();
  });

  it("is code, not a saved file", async () => {
    expect((await refused({ name: "Syndicator.lua", text: "os.execute('x')\nA = 1" })).message).toBe(ADVISOR_FILE_COPY.notSavedVariables);
  });

  it("is another addon's saved file", async () => {
    expect((await refused({ name: "Other.lua", text: "OtherSettings = { 1, 2 }" })).message).toBe("That isn't Syndicator.lua or MGAProfessions.lua.");
  });

  it("is Syndicator's, without this character, and says who it has", async () => {
    const other = SYNDICATOR_FILE.replaceAll("Test Character 1", "Test Character 2");
    expect((await refused({ name: "Syndicator.lua", text: other })).message).toBe(
      "That Syndicator file has no Test Character 1 (it has Test Character 2). In the game, log in on Test Character 1, open your bank and type /reload, then pick the file again.",
    );
  });

  it("is a deeply nested or huge-string file, refused or read without crashing", async () => {
    expect((await refused({ name: "Syndicator.lua", text: `A = ${"{".repeat(50_000)}` })).message).toBe(ADVISOR_FILE_COPY.notSavedVariables);
    expect((await refused({ name: "Other.lua", text: `A = "${"x".repeat(5_000_000)}"` })).message).toBe("That isn't Syndicator.lua or MGAProfessions.lua.");
  });

  it("is more files than there are addons to read", async () => {
    picks(
      { name: "Syndicator.lua", text: SYNDICATOR_FILE },
      { name: "MGAProfessions.lua", text: PROFESSIONS_FILE },
      { name: "Third.lua", text: "A = {}" },
    );
    const { result } = await importer();
    expect(problemText(await pickOnce(result))).toBe(ADVISOR_FILE_COPY.tooMany);
    expect(result.current.uploads).toEqual(NO_UPLOADS);
    expect(leftBehind()).toEqual([]);
  });

  it("keeps the file that is fine and names the one that is refused", async () => {
    picks({ name: "Syndicator.lua", text: SYNDICATOR_FILE }, { name: "MGAProfessions.lua", text: "{ cut" });
    const { result } = await importer();
    expect(await pickOnce(result)).toEqual({ kind: "saved", skipped: `MGAProfessions.lua: ${ADVISOR_FILE_COPY.notSavedVariables}` });
    expect(result.current.problem).toBe(`MGAProfessions.lua: ${ADVISOR_FILE_COPY.notSavedVariables}`);
    expect(Object.keys(result.current.uploads.bags)).toEqual(["test character 1"]);
    expect(result.current.uploads.log).toBeNull();
    expect(leftBehind()).toEqual([]);
  });

  it("keeps the second file when the first is the one refused", async () => {
    picks({ name: "Syndicator.lua", text: "", size: 0 }, { name: "MGAProfessions.lua", text: PROFESSIONS_FILE });
    const { result } = await importer();
    expect(await pickOnce(result)).toEqual({ kind: "saved", skipped: `Syndicator.lua: ${ADVISOR_FILE_COPY.empty}` });
    expect(result.current.uploads.bags).toEqual({});
    expect(result.current.uploads.log?.known).toEqual([18560]);
  });

  it("names both files and keeps nothing when both are refused", async () => {
    picks({ name: "Syndicator.lua", text: "{ cut" }, { name: "MGAProfessions.lua", text: "", size: 0 });
    const { result } = await importer();
    expect(problemText(await pickOnce(result))).toBe(`Syndicator.lua: ${ADVISOR_FILE_COPY.notSavedVariables} MGAProfessions.lua: ${ADVISOR_FILE_COPY.empty}`);
    expect(result.current.uploads).toEqual(NO_UPLOADS);
  });

  it("clears the last message when the next pick starts", async () => {
    picks({ name: "Syndicator.txt", text: "x" });
    const { result } = await importer();
    await pickOnce(result);
    expect(result.current.problem).toBe(`Syndicator.txt: ${ADVISOR_FILE_COPY.notLua}`);
    picks({ name: "Syndicator.lua", text: SYNDICATOR_FILE });
    await pickOnce(result);
    expect(result.current.problem).toBeNull();
  });
});

describe("when the picker itself fails", () => {
  it("says so and reports only its code", async () => {
    getDocument.mockRejectedValueOnce(new Error("Permission denied for /private/var/mobile/Test Character 1"));
    const { result } = await importer();
    expect(problemText(await pickOnce(result))).toBe(ADVISOR_FILE_COPY.pickerFailed);
    expect(reportClientError).toHaveBeenCalledWith({ description: expect.any(String), code: ADVISOR_FILE_ERROR_CODES.pickerFailed });
    expect(result.current.phase).toBe("idle");
  });
});

describe("what is kept, and forgetting it", () => {
  it("keeps only what the Advisor reads, never the file's text or name", async () => {
    picks({ name: "Syndicator.lua", text: `${SYNDICATOR_FILE}\n-- secret marker in the file` });
    const { result } = await importer();
    await pickOnce(result);
    const stored = getWowPlatform().storage.read("mga.wowForever.advisor.uploads.v1") ?? "";
    expect(stored).not.toContain("secret marker");
    expect(stored).not.toContain("Syndicator.lua");
    expect(stored).not.toContain("DocumentPicker");
  });

  it("is removed by forget: gone from the screen and from storage", async () => {
    picks({ name: "Syndicator.lua", text: SYNDICATOR_FILE });
    const { result } = await importer();
    await pickOnce(result);
    expect(Object.keys(result.current.uploads.bags)).toHaveLength(1);
    await act(async () => result.current.forget());
    expect(result.current.uploads).toEqual(NO_UPLOADS);
    expect(getWowPlatform().storage.read("mga.wowForever.advisor.uploads.v1")).toBeNull();
    // What is on disk, which is what the next launch reads.
    const onDisk = new File(Paths.document, "wow-storage.json").textSync();
    expect(onDisk).not.toContain("mga.wowForever.advisor.uploads.v1");
    expect(onDisk).not.toContain("Test Character");
  });

  it("hands back what was kept when it forgets, and puts it back with restore", async () => {
    picks({ name: "Syndicator.lua", text: SYNDICATOR_FILE });
    const { result } = await importer();
    await pickOnce(result);
    const kept = result.current.uploads;
    let before: typeof kept | undefined;
    await act(async () => {
      before = result.current.forget();
    });
    expect(before).toEqual(kept);
    expect(result.current.uploads).toEqual(NO_UPLOADS);
    await act(async () => result.current.restore(kept));
    expect(result.current.uploads).toEqual(kept);
    expect(getWowPlatform().storage.read("mga.wowForever.advisor.uploads.v1")).toContain("test character");
  });

  it("never puts a name, a path or the file's text in a report, whatever failed", async () => {
    getDocument.mockRejectedValueOnce(new Error("Test Character 1 at cache:/DocumentPicker/Syndicator.lua"));
    const { result } = await importer();
    await pickOnce(result);
    picks({ name: "Syndicator.lua", text: SYNDICATOR_FILE });
    const copy = new File("cache:/DocumentPicker", "Syndicator.lua");
    copy.delete();
    setFakeFileSize(copy.uri, 100);
    await pickOnce(result);
    expect(jest.mocked(reportClientError).mock.calls).toHaveLength(2);
    const sent = JSON.stringify(jest.mocked(reportClientError).mock.calls);
    expect(sent).not.toMatch(/Test Character|Test Realm|DocumentPicker|Syndicator|SYNDICATOR/);
  });
});
