import { AI_REFUSAL_MESSAGES } from "@myjobhunter/api-client/constants/aiRefusalMessages";
import { baseApi } from "@platform/core/store/baseApi";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { ANALYZE_MESSAGES } from "../src/constants/analyze";
import { ADD_APPLICATION_MESSAGES as ADD } from "../src/constants/addApplication";
import { RESUME_MESSAGES } from "../src/constants/resume";
import { RESUME_SESSION_ID_KEY } from "../src/constants/resumeStorage";
import { store } from "../src/lib/store";
import { analyzeRoutes } from "../test-support/analyzeRoutes";
import { refinementSessionRecord, resumeJobRecord } from "../test-support/refinementSessionRecord";
import { renderApp } from "../test-support/renderApp";
import { resumeRoutes } from "../test-support/resumeRoutes";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { storeSession } from "@platform/mobile/test-support/storedSession";
import type { FakeReply } from "@platform/mobile/test-support/types/FakeReply";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const NOTICE = AI_REFUSAL_MESSAGES.ai_not_enabled;
const NOT_ENABLED = { "GET /users/me": (): FakeReply => ({ status: 200, data: { id: "u1", email: "test.person1@example.com", ai_enabled: false } }) };

beforeEach(() => {
  storedItems.clear();
  storeSession();
  store.dispatch(baseApi.util.resetApiState());
});

describe("while the user is still loading", () => {
  it("leaves the AI actions enabled and says nothing, since only an explicit refusal disables them", async () => {
    let answer: (reply: FakeReply) => void = () => undefined;
    serve(analyzeRoutes({ "GET /users/me": () => new Promise<FakeReply>((resolve) => (answer = resolve)) }));
    await renderApp("/analyze");
    await screen.findByTestId("analyze");

    expect(screen.queryByText(NOTICE)).toBeNull();
    expect(screen.getByRole("button", { name: ANALYZE_MESSAGES.pasteLink })).toBeEnabled();
    await act(async () => answer({ status: 200, data: { id: "u1", email: "test.person1@example.com", ai_enabled: true } }));
  });
});

describe("for a user outside private testing", () => {
  it("disables Analyze, Paste link and Analyze text, and says why, sending nothing", async () => {
    const sent = serve(analyzeRoutes(NOT_ENABLED));
    await renderApp("/analyze");
    await screen.findByTestId("analyze");

    expect(await screen.findByText(NOTICE)).toBeTruthy();
    expect(screen.getByRole("button", { name: ANALYZE_MESSAGES.pasteLink })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText(new RegExp(ANALYZE_MESSAGES.linkLabel)), "https://jobs.example.com/posting/1");
    // The keyboard's Go key analyzes too, so it is refused as well.
    await fireEvent(screen.getByLabelText(new RegExp(ANALYZE_MESSAGES.linkLabel)), "submitEditing");
    expect(screen.getByRole("button", { name: ANALYZE_MESSAGES.analyze })).toBeDisabled();
    await fireEvent.press(screen.getByRole("tab", { name: "Paste text" }));
    await fireEvent.changeText(screen.getByLabelText(new RegExp(ANALYZE_MESSAGES.textLabel)), "A job description");
    expect(screen.getByRole("button", { name: ANALYZE_MESSAGES.analyze })).toBeDisabled();
    expect(screen.getByText(NOTICE)).toBeTruthy();
    expect(sent.filter(({ route }) => route.includes("/jobs/analyze"))).toEqual([]);
  });

  it("disables reading a link when adding an application, and says why, sending nothing", async () => {
    const sent = serve({ ...analyzeRoutes(NOT_ENABLED), "GET /companies": (): FakeReply => ({ status: 200, data: { items: [], total: 0 } }) });
    await renderApp("/applications/new");
    await screen.findByTestId("add-application");
    await fireEvent.changeText(screen.getByLabelText(new RegExp(ADD.linkLabel)), "https://jobs.example.com/posting/1");
    await fireEvent(screen.getByLabelText(new RegExp(ADD.linkLabel)), "submitEditing");

    expect(await screen.findByText(NOTICE)).toBeTruthy();
    expect(screen.getByRole("button", { name: ADD.pasteLink })).toBeDisabled();
    expect(screen.getByRole("button", { name: ADD.autoFill })).toBeDisabled();
    expect(sent.filter(({ route }) => route.includes("/applications/extract-from-url"))).toEqual([]);
  });

  it("disables reading a pasted description when adding an application, and says why", async () => {
    serve({ ...analyzeRoutes(NOT_ENABLED), "GET /companies": (): FakeReply => ({ status: 200, data: { items: [], total: 0 } }) });
    await renderApp("/applications/new");
    await screen.findByTestId("add-application");
    await fireEvent.press(screen.getByRole("tab", { name: "Paste text" }));
    await fireEvent.changeText(screen.getByLabelText(new RegExp(ADD.textLabel)), "We're hiring.");

    expect(await screen.findByText(NOTICE)).toBeTruthy();
    expect(screen.getByRole("button", { name: ADD.autoFillFromText })).toBeDisabled();
  });

  it("disables Start on Resume, and says why", async () => {
    serve(resumeRoutes([resumeJobRecord()], { current: refinementSessionRecord() }, NOT_ENABLED));
    await renderApp("/resume");
    await screen.findByTestId("resume");

    expect(await screen.findByText(NOTICE)).toBeTruthy();
    expect(screen.getByRole("button", { name: RESUME_MESSAGES.start })).toBeDisabled();
  });

  it("replaces Try again on a failed preparation with the notice", async () => {
    const failed = refinementSessionRecord({ status: "failed", improvement_targets: null });
    storedItems.set(RESUME_SESSION_ID_KEY, failed.id);
    serve(resumeRoutes([resumeJobRecord()], { current: failed }, NOT_ENABLED));
    await renderApp("/resume");

    expect(await screen.findByText(RESUME_MESSAGES.failedHeading)).toBeTruthy();
    await waitFor(() => expect(screen.getByText(NOTICE)).toBeTruthy());
    expect(screen.queryByRole("button", { name: RESUME_MESSAGES.tryAgain })).toBeNull();
  });

  it("shows the notice in place of an open suggestion", async () => {
    const active = refinementSessionRecord();
    storedItems.set(RESUME_SESSION_ID_KEY, active.id);
    serve(resumeRoutes([resumeJobRecord()], { current: active }, NOT_ENABLED));
    await renderApp("/resume");
    await screen.findByTestId("resume");

    expect(await screen.findByText(NOTICE)).toBeTruthy();
    expect(screen.queryByTestId("resume-suggestion")).toBeNull();
    // The draft is still readable, but no line of it can be picked, which would ask for a suggestion.
    await fireEvent.press(screen.getByRole("tab", { name: "Draft" }));
    expect(await screen.findByTestId("resume-draft")).toBeTruthy();
    expect(screen.queryByText(RESUME_MESSAGES.draftTip)).toBeNull();
  });
});
