import { ADVISOR_COPY, ADVISOR_UPLOAD_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import { ADVISOR_FILE_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorFileCopy";
import { loadGearData } from "@mygamingassistant/api-client/wow/gear/gearDataLoader";
import { loadAdvisorData } from "@mygamingassistant/api-client/wow/lib/advisor/loadAdvisorData";
import { NO_UPLOADS, uploadsValue } from "@mygamingassistant/api-client/wow/lib/advisor/uploadsStore";
import { loadPreBisPlan } from "@mygamingassistant/api-client/wow/lib/preBis/loadPreBisPlan";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { PROFESSIONS_FILE, SYNDICATOR_FILE } from "@mygamingassistant/api-client/testSupport/advisorFiles";
import { reportClientError } from "@platform/mobile";
import { baseApi } from "@platform/core/store/baseApi";
import { fakeFiles, File, resetFakeFiles, setFakeFileSize } from "@platform/mobile/test-support/fakeFileSystem";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import { AccessibilityInfo } from "react-native";
import { ADVISOR_FILE_ERROR_CODES } from "../src/constants/wowAdvisorFile";
import { ADVISOR_FLAGS_SHOWN, ADVISOR_HOW_TO_STEPS, ADVISOR_MESSAGES, ADVISOR_TEST_IDS } from "../src/constants/wowAdvisor";
import { RETRY_MESSAGES } from "../src/constants/retry";
import { store } from "../src/lib/store";
import { nextFrame } from "../src/utils/nextFrame";
import { renderApp } from "../test-support/renderApp";
import { ADVISOR_PAGE, CHARACTER_ROUTE, forgetSettings, HIDDEN, selectTestCharacter, serveAdvisor } from "../test-support/wowAdvisorHarness";
import { memoryArchive, useArchive as swapArchive } from "../test-support/wowPriceHarness";

// The fake file system reads synchronously only; the phone reads asynchronously, off the JavaScript thread.
jest.mock("expo-file-system", () => {
  const fake = jest.requireActual("@platform/mobile/test-support/fakeFileSystem");
  fake.File.prototype.text = async function text(this: { textSync(): string }) {
    return this.textSync();
  };
  return fake;
});
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("@platform/mobile", () => ({ ...jest.requireActual("@platform/mobile"), reportClientError: jest.fn() }));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("../src/utils/nextFrame", () => ({ nextFrame: jest.fn(() => Promise.resolve()) }));
// The real loaders, which a test can make fail for one call or hold back.
jest.mock("@mygamingassistant/api-client/wow/gear/gearDataLoader", () => ({
  loadGearData: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/gear/gearDataLoader").loadGearData),
}));
jest.mock("@mygamingassistant/api-client/wow/lib/preBis/loadPreBisPlan", () => ({
  loadPreBisPlan: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/preBis/loadPreBisPlan").loadPreBisPlan),
}));
jest.mock("@mygamingassistant/api-client/wow/lib/advisor/loadAdvisorData", () => ({
  loadAdvisorData: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/advisor/loadAdvisorData").loadAdvisorData),
}));

const T = ADVISOR_TEST_IDS;
const SELECTED = "Test Character";
const MODIFIED = Date.parse("2026-12-20T09:00:00Z");
const STORAGE_KEY = "mga.wowForever.advisor.uploads.v1";
const loadGear = jest.mocked(loadGearData);
const loadPlan = jest.mocked(loadPreBisPlan);
const loadAdvice = jest.mocked(loadAdvisorData);
const getDocument = jest.mocked(DocumentPicker.getDocumentAsync);
const frame = jest.mocked(nextFrame);
let announce: jest.SpiedFunction<typeof AccessibilityInfo.announceForAccessibilityWithOptions>;
let announceNow: jest.SpiedFunction<typeof AccessibilityInfo.announceForAccessibility>;
let restore: () => void;

/** The made-up files, for the selected character. */
const SYNDICATOR = SYNDICATOR_FILE.replaceAll("Test Character 1", SELECTED);
const PROFESSIONS = PROFESSIONS_FILE.replaceAll("Test Character 1", SELECTED);

interface Seeded {
  name: string;
  text: string;
  size?: number;
}

function pickedAsset({ name, text, size }: Seeded) {
  const copy = new File("cache:/DocumentPicker", name);
  copy.writeSync(text);
  setFakeFileSize(copy.uri, size ?? text.length);
  return { uri: copy.uri, name, size: size ?? text.length, lastModified: MODIFIED };
}

function picks(...seeded: Seeded[]): void {
  getDocument.mockResolvedValueOnce({ canceled: false, assets: seeded.map(pickedAsset) } as DocumentPicker.DocumentPickerResult);
}

const settle = () => act(async () => jest.advanceTimersByTimeAsync(1000));
const stored = () => getWowPlatform().storage.read(STORAGE_KEY);
const advice = () => screen.queryAllByTestId(T.card, HIDDEN);
const choose = () => fireEvent.press(screen.getByRole("button", { name: /^Choose files/ }));
const said = (words: string) => [...announce.mock.calls, ...announceNow.mock.calls].filter(([message]) => message === words);

async function open() {
  await renderApp(ADVISOR_PAGE);
  await screen.findByTestId(T.freshness, HIDDEN);
}

beforeAll(() => {
  announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
  announceNow = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
});

afterAll(() => {
  announce.mockRestore();
  announceNow.mockRestore();
});

beforeEach(() => {
  forgetSettings();
  selectTestCharacter();
  uploadsValue.remove();
  resetFakeFiles();
  store.dispatch(baseApi.util.resetApiState());
  getDocument.mockReset();
  frame.mockClear();
  loadGear.mockClear();
  loadPlan.mockClear();
  loadAdvice.mockClear();
  announce.mockClear();
  announceNow.mockClear();
  jest.mocked(reportClientError).mockClear();
  restore = swapArchive(memoryArchive());
  serveAdvisor();
});
afterEach(() => restore());

describe("the advice for the selected character", () => {
  it("outlines the screen while it works the advice out, then draws the cards and nothing else", async () => {
    let release: () => void = () => undefined;
    const real = jest.requireActual<{ loadAdvisorData: typeof loadAdvisorData }>("@mygamingassistant/api-client/wow/lib/advisor/loadAdvisorData").loadAdvisorData;
    loadAdvice.mockImplementationOnce((input) => new Promise((resolve) => (release = () => resolve(real(input)))));
    await renderApp(ADVISOR_PAGE);
    expect(await screen.findByLabelText(ADVISOR_MESSAGES.loading, HIDDEN)).toBeTruthy();
    expect(screen.getAllByTestId(T.skeletonCard, HIDDEN)).toHaveLength(ADVISOR_FLAGS_SHOWN);
    expect(screen.queryByTestId(T.freshness, HIDDEN)).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    await act(async () => release());
    await screen.findByTestId(T.freshness, HIDDEN);
    expect(screen.queryByTestId(T.skeleton, HIDDEN)).toBeNull();
    expect(advice().length).toBeGreaterThan(0);
  });

  it("shows, from the real checks, a few cards per group under a heading with the group's count, each with a work icon and a next step", async () => {
    await open();
    const groups = screen.getAllByTestId(T.group, HIDDEN);
    expect(groups.length).toBeGreaterThan(0);
    for (const group of groups) {
      const [title] = within(group).getAllByRole("header", HIDDEN);
      const total = Number(/\((\d+)\)$/.exec(String(title.props.children))?.[1]);
      expect(within(group).getAllByTestId(T.card, HIDDEN)).toHaveLength(Math.min(total, ADVISOR_FLAGS_SHOWN));
    }
    for (const card of advice()) {
      expect(within(card).getAllByTestId(/^game-icon/, HIDDEN).length).toBeGreaterThan(0);
      expect(within(card).getByTestId(T.steps, HIDDEN)).toBeTruthy();
    }
  });

  it("says which things were not checked because there are no files yet", async () => {
    await open();
    expect(screen.getByTestId(T.freshness, HIDDEN)).toBeTruthy();
    expect(within(screen.getByTestId(T.freshness, HIDDEN)).getByText("Bags and bank: Not uploaded yet.", HIDDEN)).toBeTruthy();
  });

  it.each([
    ["the character can't be read", async () => serveAdvisor({ [CHARACTER_ROUTE]: () => ({ status: 500 }) })],
    ["the gear data can't be loaded", async () => loadGear.mockRejectedValueOnce(new Error("offline"))],
    ["the pre-raid plan can't be built", async () => loadPlan.mockRejectedValueOnce(new Error("offline"))],
    ["the checks' own data can't be loaded", async () => loadAdvice.mockRejectedValueOnce(new Error("offline"))],
  ])("says it couldn't work the advice out when %s, and gets it right on Try again, in place", async (_name, fail) => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      await fail();
      await renderApp(ADVISOR_PAGE);
      const problem = await screen.findByTestId(T.loadProblem, HIDDEN);
      expect(within(problem).getByText(ADVISOR_COPY.loadError, HIDDEN)).toBeTruthy();
      expect(screen.getByTestId(T.settings, HIDDEN)).toBeTruthy();
      serveAdvisor();
      await fireEvent.press(within(problem).getByRole("button", { name: RETRY_MESSAGES.retry }));
      await screen.findByTestId(T.freshness, HIDDEN);
      expect(screen.queryByTestId(T.loadProblem, HIDDEN)).toBeNull();
      expect(advice().length).toBeGreaterThan(0);
    } finally {
      warn.mockRestore();
    }
  });
});

describe("adding the files with nothing kept", () => {
  it("puts the upload above the advice, with the steps for getting the files onto the phone open and in order", async () => {
    await open();
    const order = screen.queryAllByTestId(/^wow-advisor-(upload|freshness)$/, HIDDEN).map((node) => node.props.testID);
    expect(order).toEqual([T.upload, T.freshness]);
    const upload = within(screen.getByTestId(T.upload, HIDDEN));
    expect(upload.getByRole("header", { name: ADVISOR_UPLOAD_COPY.title, ...HIDDEN })).toBeTruthy();
    expect(upload.getByText(ADVISOR_MESSAGES.noFilesYet, HIDDEN)).toBeTruthy();
    expect(upload.getByRole("button", { name: ADVISOR_MESSAGES.howToTitle, ...HIDDEN }).props.accessibilityState).toMatchObject({ expanded: true });
    for (const [index, step] of ADVISOR_HOW_TO_STEPS.entries()) {
      expect(upload.getByText(step, HIDDEN)).toBeTruthy();
      expect(upload.getByText(`${index + 1}.`, HIDDEN)).toBeTruthy();
    }
    expect(upload.getByText(ADVISOR_UPLOAD_COPY.stays, HIDDEN)).toBeTruthy();
    expect(upload.getByRole("button", { name: ADVISOR_MESSAGES.choose })).toBeTruthy();
    expect(upload.queryByRole("button", { name: ADVISOR_UPLOAD_COPY.forget })).toBeNull();
  });

  it("names the two files and the folder they are in, in the website's words", () => {
    const steps = ADVISOR_HOW_TO_STEPS.join("\n");
    expect(steps).toContain(ADVISOR_UPLOAD_COPY.folder);
    expect(steps).toContain(ADVISOR_UPLOAD_COPY.syndicatorFile);
    expect(steps).toContain(ADVISOR_UPLOAD_COPY.professionsFile);
    expect(steps).toContain(ADVISOR_UPLOAD_COPY.reload);
  });

  it("draws Reading before the files are parsed, with the button busy, says so once, and keeps the card where it was when it is done", async () => {
    await open();
    picks({ name: "Syndicator.lua", text: SYNDICATOR }, { name: "MGAProfessions.lua", text: PROFESSIONS });
    let drawn: () => void = () => undefined;
    frame.mockReturnValueOnce(new Promise((resolve) => (drawn = resolve)));
    await choose();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    // The frame that shows "Reading…" hasn't come yet, so nothing has been parsed or kept.
    const reading = screen.getByTestId(T.reading, HIDDEN);
    expect(within(reading).getByText(ADVISOR_MESSAGES.readingFiles, HIDDEN)).toBeTruthy();
    expect(within(reading).getByText(ADVISOR_MESSAGES.readingNote, HIDDEN)).toBeTruthy();
    expect(reading.props.accessibilityRole).toBe("progressbar");
    expect(stored()).toBeNull();
    const button = screen.getByRole("button", { name: ADVISOR_MESSAGES.readingFiles });
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(said(ADVISOR_MESSAGES.readingAnnouncement)).toHaveLength(1);
    await act(async () => drawn());
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(screen.queryByTestId(T.reading, HIDDEN)).toBeNull();
    expect(stored()).toContain('"known":[18560]');
    expect(screen.queryAllByTestId(/^wow-advisor-(upload|freshness)$/, HIDDEN).map((node) => node.props.testID)).toEqual([T.upload, T.freshness]);
    expect(said(ADVISOR_MESSAGES.readingAnnouncement)).toHaveLength(1);
    expect(screen.getByText(ADVISOR_MESSAGES.added, HIDDEN)).toBeTruthy();
    expect(screen.getByRole("button", { name: ADVISOR_MESSAGES.chooseAgain })).toBeTruthy();
  });

  it("uses the files: the freshness panel says when each was saved and the bags are the selected character's", async () => {
    await open();
    picks({ name: "Syndicator.lua", text: SYNDICATOR }, { name: "MGAProfessions.lua", text: PROFESSIONS });
    await choose();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    const panel = within(screen.getByTestId(T.freshness, HIDDEN));
    expect(await panel.findByText(/^Bags and bank: Your Syndicator file, saved /, HIDDEN)).toBeTruthy();
    expect(panel.getByText(/^Craft cooldowns: Your MGA Professions file, saved /, HIDDEN)).toBeTruthy();
    expect(Object.keys(uploadsValue.read().bags)).toEqual(["test character"]);
  });

  it("is silent when the person backs out of the picker", async () => {
    await open();
    getDocument.mockResolvedValueOnce({ canceled: true, assets: null });
    await choose();
    await settle();
    expect(screen.queryByTestId(T.problem, HIDDEN)).toBeNull();
    expect(screen.queryByText(ADVISOR_MESSAGES.added, HIDDEN)).toBeNull();
    expect(said(ADVISOR_MESSAGES.readingAnnouncement)).toHaveLength(0);
    expect(uploadsValue.read()).toEqual(NO_UPLOADS);
    expect(screen.getByRole("button", { name: ADVISOR_MESSAGES.choose })).toBeTruthy();
  });

  it("names a file that can't be used, keeps nothing, and leaves the steps where they were", async () => {
    await open();
    picks({ name: "Syndicator.lua", text: "", size: 0 });
    await choose();
    await settle();
    expect(within(screen.getByTestId(T.problem, HIDDEN)).getByText(`Syndicator.lua: ${ADVISOR_FILE_COPY.empty}`, HIDDEN)).toBeTruthy();
    expect(stored()).toBeNull();
    expect(screen.queryByText(ADVISOR_MESSAGES.added, HIDDEN)).toBeNull();
    expect(screen.getByTestId(T.howTo, HIDDEN)).toBeTruthy();
    expect(screen.getByRole("button", { name: ADVISOR_MESSAGES.choose })).toBeTruthy();
  });

  it("keeps the file that is fine, names the one that isn't, and says so", async () => {
    await open();
    picks({ name: "Syndicator.lua", text: SYNDICATOR }, { name: "MGAProfessions.lua", text: "{ cut" });
    await choose();
    await settle();
    expect(screen.getByText(`MGAProfessions.lua: ${ADVISOR_FILE_COPY.notSavedVariables}`, HIDDEN)).toBeTruthy();
    expect(screen.getByText(ADVISOR_MESSAGES.addedSome, HIDDEN)).toBeTruthy();
    expect(screen.queryByText(ADVISOR_MESSAGES.added, HIDDEN)).toBeNull();
    expect(Object.keys(uploadsValue.read().bags)).toEqual(["test character"]);
    expect(uploadsValue.read().log).toBeNull();
  });

  it("says when the picker itself can't open", async () => {
    await open();
    getDocument.mockRejectedValueOnce(new Error("no picker"));
    await choose();
    await settle();
    expect(within(screen.getByTestId(T.problem, HIDDEN)).getByText(ADVISOR_FILE_COPY.pickerFailed, HIDDEN)).toBeTruthy();
    expect(reportClientError).toHaveBeenCalledWith({ description: expect.any(String), code: ADVISOR_FILE_ERROR_CODES.pickerFailed });
  });

  it("says the files couldn't be read, and keeps nothing, when something unexpected goes wrong while reading", async () => {
    await open();
    picks({ name: "Syndicator.lua", text: SYNDICATOR });
    frame.mockRejectedValueOnce(new Error("no frame"));
    await choose();
    await settle();
    expect(within(screen.getByTestId(T.problem, HIDDEN)).getByText(ADVISOR_FILE_COPY.unreadable, HIDDEN)).toBeTruthy();
    expect(reportClientError).toHaveBeenCalledWith({ description: expect.any(String), code: ADVISOR_FILE_ERROR_CODES.unexpected });
    expect(stored()).toBeNull();
    expect(screen.getByRole("button", { name: ADVISOR_MESSAGES.choose })).toBeTruthy();
  });

  it("leaves no copy of a picked file in the cache", async () => {
    await open();
    picks({ name: "Syndicator.lua", text: SYNDICATOR });
    await choose();
    await settle();
    expect(fakeFiles().filter((uri) => uri.startsWith("cache:/DocumentPicker"))).toEqual([]);
  });
});

describe("with files kept", () => {
  async function keepFiles() {
    uploadsValue.write(JSON.parse(JSON.stringify({ bags: { "test character": { character: SELECTED, savedAt: MODIFIED, items: {} } }, log: null })));
  }

  it("puts the upload below the advice, with the steps shut, 'Choose files again' and a way to forget them", async () => {
    await keepFiles();
    await open();
    const order = screen.queryAllByTestId(/^wow-advisor-(upload|freshness)$/, HIDDEN).map((node) => node.props.testID);
    expect(order).toEqual([T.freshness, T.upload]);
    const upload = within(screen.getByTestId(T.upload, HIDDEN));
    expect(upload.getByText(ADVISOR_MESSAGES.keptFiles, HIDDEN)).toBeTruthy();
    expect(upload.getByRole("button", { name: ADVISOR_MESSAGES.howToTitle, ...HIDDEN }).props.accessibilityState).toMatchObject({ expanded: false });
    expect(upload.queryByTestId(T.howTo, HIDDEN)).toBeNull();
    expect(upload.getByRole("button", { name: ADVISOR_MESSAGES.chooseAgain })).toBeTruthy();
    expect(upload.getByRole("button", { name: ADVISOR_UPLOAD_COPY.forget })).toBeTruthy();
  });

  it("treats files kept for another character as not kept: the upload card goes above the advice, with the steps open and nothing to forget", async () => {
    uploadsValue.write({ bags: { "other person": { character: "Other Person", savedAt: MODIFIED, items: {} } }, log: null });
    await open();
    expect(screen.queryAllByTestId(/^wow-advisor-(upload|freshness)$/, HIDDEN).map((node) => node.props.testID)).toEqual([T.upload, T.freshness]);
    const upload = within(screen.getByTestId(T.upload, HIDDEN));
    expect(upload.getByText(ADVISOR_MESSAGES.noFilesYet, HIDDEN)).toBeTruthy();
    expect(upload.queryByText(ADVISOR_MESSAGES.keptFiles, HIDDEN)).toBeNull();
    expect(upload.getByRole("button", { name: ADVISOR_MESSAGES.howToTitle, ...HIDDEN }).props.accessibilityState).toMatchObject({ expanded: true });
    expect(upload.getByRole("button", { name: ADVISOR_MESSAGES.choose })).toBeTruthy();
    expect(upload.queryByRole("button", { name: ADVISOR_UPLOAD_COPY.forget })).toBeNull();
    expect(within(screen.getByTestId(T.freshness, HIDDEN)).getByText("Bags and bank: Not uploaded yet.", HIDDEN)).toBeTruthy();
  });

  it("forgets them: gone from the screen and from the phone, said aloud, and the advice goes back to not having them", async () => {
    await keepFiles();
    await open();
    await fireEvent.press(screen.getByRole("button", { name: ADVISOR_UPLOAD_COPY.forget }));
    await settle();
    expect(stored()).toBeNull();
    expect(screen.getByText(ADVISOR_MESSAGES.forgotten, HIDDEN)).toBeTruthy();
    expect(screen.queryByRole("button", { name: ADVISOR_UPLOAD_COPY.forget })).toBeNull();
    expect(screen.getByRole("button", { name: ADVISOR_MESSAGES.choose })).toBeTruthy();
    expect(within(screen.getByTestId(T.freshness, HIDDEN)).getByText("Bags and bank: Not uploaded yet.", HIDDEN)).toBeTruthy();
    expect(said(ADVISOR_MESSAGES.forgotten)).toHaveLength(1);
  });

  it("brings the files back with Undo on the forgotten banner: the bags and the craft cooldowns, said aloud", async () => {
    await open();
    picks({ name: "Syndicator.lua", text: SYNDICATOR }, { name: "MGAProfessions.lua", text: PROFESSIONS });
    await choose();
    await settle();
    const before = uploadsValue.read();
    expect(before.log).not.toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: ADVISOR_UPLOAD_COPY.forget }));
    await settle();
    expect(stored()).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: ADVISOR_MESSAGES.undo }));
    await settle();
    expect(uploadsValue.read()).toEqual(before);
    expect(screen.getByText(ADVISOR_MESSAGES.restored, HIDDEN)).toBeTruthy();
    expect(screen.queryByRole("button", { name: ADVISOR_MESSAGES.undo })).toBeNull();
    expect(screen.getByRole("button", { name: ADVISOR_UPLOAD_COPY.forget })).toBeTruthy();
    expect(within(screen.getByTestId(T.freshness, HIDDEN)).getByText(/^Bags and bank: Your Syndicator file, saved /, HIDDEN)).toBeTruthy();
    expect(said(ADVISOR_MESSAGES.restored)).toHaveLength(1);
  });

  it("has no undo once the forgotten banner is dismissed", async () => {
    await keepFiles();
    await open();
    await fireEvent.press(screen.getByRole("button", { name: ADVISOR_UPLOAD_COPY.forget }));
    await settle();
    await fireEvent.press(screen.getByRole("button", { name: ADVISOR_MESSAGES.dismiss }));
    await settle();
    expect(screen.queryByText(ADVISOR_MESSAGES.forgotten, HIDDEN)).toBeNull();
    expect(screen.queryByRole("button", { name: ADVISOR_MESSAGES.undo })).toBeNull();
    expect(stored()).toBeNull();
  });

  it("has no undo once new files are being chosen", async () => {
    await keepFiles();
    await open();
    await fireEvent.press(screen.getByRole("button", { name: ADVISOR_UPLOAD_COPY.forget }));
    await settle();
    getDocument.mockResolvedValueOnce({ canceled: true, assets: null });
    await choose();
    await settle();
    expect(screen.queryByRole("button", { name: ADVISOR_MESSAGES.undo })).toBeNull();
    expect(stored()).toBeNull();
  });

  it("clears an earlier file problem when the files are forgotten", async () => {
    await keepFiles();
    await open();
    picks({ name: "MGAProfessions.lua", text: "{ cut" });
    await choose();
    await settle();
    expect(screen.getByTestId(T.problem, HIDDEN)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: ADVISOR_UPLOAD_COPY.forget }));
    await settle();
    expect(screen.queryByTestId(T.problem, HIDDEN)).toBeNull();
    expect(screen.getByText(ADVISOR_MESSAGES.forgotten, HIDDEN)).toBeTruthy();
  });

  it("keeps the files across the app being closed and opened again, and the card stays below the advice", async () => {
    await open();
    picks({ name: "Syndicator.lua", text: SYNDICATOR });
    await choose();
    await settle();
    expect(stored()).not.toBeNull();
    await screen.unmount();
    await renderApp(ADVISOR_PAGE);
    await screen.findByTestId(T.freshness, HIDDEN);
    expect(screen.queryAllByTestId(/^wow-advisor-(upload|freshness)$/, HIDDEN).map((node) => node.props.testID)).toEqual([T.freshness, T.upload]);
    expect(within(screen.getByTestId(T.freshness, HIDDEN)).getByText(/^Bags and bank: Your Syndicator file, saved /, HIDDEN)).toBeTruthy();
  });
});
