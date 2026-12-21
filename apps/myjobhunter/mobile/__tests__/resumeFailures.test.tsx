import { RATE_LIMITED_MESSAGES } from "@myjobhunter/api-client/constants/rateLimitedMessages";
import { REFINEMENT_CONFLICT_CODES } from "@myjobhunter/api-client/constants/refinementConflictCodes";
import { REFINEMENT_FAILURES } from "@myjobhunter/api-client/constants/refinementFailures";
import { REFINEMENT_POLL_INTERVAL_MS } from "@myjobhunter/api-client/constants/refinementPolling";
import type { RefinementSession } from "@myjobhunter/api-client/types/resume-refinement/refinement-session";
import type { ResumeUploadJob } from "@myjobhunter/api-client/types/resume-upload-job/resume-upload-job";
import { baseApi } from "@platform/core/store/baseApi";
import { SHOWING_LAST_LOADED_MESSAGE } from "@platform/mobile";
import { fakeFiles, resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { File } from "expo-file-system";
import { RESUME_MESSAGES as MESSAGES } from "../src/constants/resume";
import { RESUME_SESSION_ID_KEY } from "../src/constants/resumeStorage";
import { store } from "../src/lib/store";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { refinementSessionRecord, resumeJobRecord } from "../test-support/refinementSessionRecord";
import { renderApp } from "../test-support/renderApp";
import { type HeldRefinementSession, resumeRoutes } from "../test-support/resumeRoutes";
import { storeSession } from "@platform/mobile/test-support/storedSession";
import type { FakeReply } from "@platform/mobile/test-support/types/FakeReply";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { SHOWN } from "@platform/mobile/test-support/shown";
import { unsureRepeatableMessage } from "@platform/core/utils/unsureRepeatableMessage";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
const mockShareAsync = jest.fn();
jest.mock("expo-sharing", () => ({ shareAsync: (...args: unknown[]) => mockShareAsync(...args) }));

const SESSION = "/resume-refinement/sessions/rs1";
const RATE_LIMITED = RATE_LIMITED_MESSAGES.resumeRefinement;
const LOST: FakeRoute = () => {
  throw new Error("Network Error");
};
const SECOND_REWRITE = "Led a team of four engineers through a rewrite";
const fail = (status: number, detail: unknown = "Anthropic overloaded_error 529") => (): FakeReply => ({ status, data: { detail } });

function serveResume(session: RefinementSession, routes: Record<string, FakeRoute> = {}, jobs: readonly ResumeUploadJob[] = [resumeJobRecord()]) {
  const held: HeldRefinementSession = { current: session };
  return { held, sent: serve(resumeRoutes(jobs, held, routes)) };
}

async function openResume(): Promise<void> {
  await renderApp("/more");
  await fireEvent.press(await screen.findByRole("button", { name: "Resume" }));
  await screen.findByTestId("resume");
}

async function openOnSession(session: RefinementSession, routes: Record<string, FakeRoute> = {}, landsOn = "resume-suggestion") {
  storedItems.set(RESUME_SESSION_ID_KEY, session.id);
  const served = serveResume(session, routes);
  await openResume();
  await screen.findByTestId(landsOn);
  return served;
}

beforeEach(() => {
  storedItems.clear();
  storeSession();
  mockShareAsync.mockReset();
  resetFakeFiles();
  store.dispatch(baseApi.util.resetApiState());
});

describe("starting", () => {
  it("says the uploads didn't load, and loads them on Try again", async () => {
    let failing = true;
    serveResume(refinementSessionRecord(), {
      "GET /resume-upload-jobs": (): FakeReply => (failing ? fail(500)() : { status: 200, data: [resumeJobRecord()] }),
    });
    await openResume();

    expect(await screen.findByText(MESSAGES.couldntLoadResumes)).toBeTruthy();
    expect(screen.getByText(MESSAGES.couldntLoadResumesBody)).toBeTruthy();
    expect(screen.queryByText(MESSAGES.noResumeBody)).toBeNull();
    // The panel re-reads the failed list as it opens; Try again only counts once that read has settled.
    await waitFor(() => expect(screen.getByRole("button", { name: MESSAGES.tryAgain })).toBeEnabled());
    failing = false;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.tryAgain }));
    expect(await screen.findByRole("radio", { name: /ada\.pdf/ })).toBeTruthy();
  });

  it.each([
    [429, RATE_LIMITED],
    [500, MESSAGES.couldntStart],
  ])("says why a start failed with a %s, never in the server's words, and stores nothing", async (status, why) => {
    serveResume(refinementSessionRecord(), { "POST /resume-refinement/sessions": fail(status) });
    await openResume();

    await fireEvent.press(await screen.findByRole("radio", { name: /ada\.pdf/ }));
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.start }));

    expect(await screen.findByText(why)).toBeTruthy();
    expect(screen.queryByText(/overloaded_error/, SHOWN)).toBeNull();
    expect(await screen.findByRole("button", { name: MESSAGES.start })).toBeEnabled();
    expect(storedItems.has(RESUME_SESSION_ID_KEY)).toBe(false);
  });
});

describe("loading the session", () => {
  it("says a stored session couldn't load, and loads it on Try again", async () => {
    let failing = true;
    storedItems.set(RESUME_SESSION_ID_KEY, "rs1");
    serveResume(refinementSessionRecord(), {
      [`GET ${SESSION}`]: (): FakeReply => (failing ? fail(500)() : { status: 200, data: refinementSessionRecord() }),
    });
    await openResume();

    expect(await screen.findByText(MESSAGES.couldntLoadSession)).toBeTruthy();
    expect(screen.getByRole("button", { name: MESSAGES.startNew })).toBeTruthy();
    // The panel re-reads the failed list as it opens; Try again only counts once that read has settled.
    await waitFor(() => expect(screen.getByRole("button", { name: MESSAGES.tryAgain })).toBeEnabled());
    failing = false;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.tryAgain }));
    expect(await screen.findByTestId("resume-suggestion")).toBeTruthy();
  });

  it("says a session deleted elsewhere is gone, and starts over from there", async () => {
    storedItems.set(RESUME_SESSION_ID_KEY, "rs1");
    serveResume(refinementSessionRecord(), { [`GET ${SESSION}`]: fail(404, "Not found") });
    await openResume();

    expect(await screen.findByText(MESSAGES.sessionGoneHeading)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.startNew }));
    expect(await screen.findByRole("button", { name: MESSAGES.start })).toBeTruthy();
    await waitFor(() => expect(storedItems.has(RESUME_SESSION_ID_KEY)).toBe(false));
  });

  it("says a session deleted elsewhere mid-poll is gone, not offline, and stops asking for it", async () => {
    let gone = false;
    const preparing = refinementSessionRecord({ status: "preparing", improvement_targets: null, pending_proposal: null, proposals_ready_count: 0 });
    const { sent } = await openOnSession(preparing, { [`GET ${SESSION}`]: (): FakeReply => (gone ? fail(404, "Not found")() : { status: 200, data: preparing }) }, "resume-preparing");
    const gets = () => sent.filter(({ route }) => route === `GET ${SESSION}`).length;

    gone = true;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(REFINEMENT_POLL_INTERVAL_MS);
    });

    expect(await screen.findByText(MESSAGES.sessionGoneHeading)).toBeTruthy();
    expect(screen.queryByText(SHOWING_LAST_LOADED_MESSAGE)).toBeNull();
    expect(screen.queryByText(MESSAGES.critiquingHeading)).toBeNull();
    const after = gets();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(REFINEMENT_POLL_INTERVAL_MS * 3);
    });
    expect(gets()).toBe(after);
  });

  it("keeps showing the last session when a poll fails, and says so", async () => {
    let failing = false;
    const preparing = refinementSessionRecord({ status: "preparing", improvement_targets: null, pending_proposal: null, proposals_ready_count: 0 });
    await openOnSession(preparing, { [`GET ${SESSION}`]: (): FakeReply => (failing ? fail(503)() : { status: 200, data: preparing }) }, "resume-preparing");

    failing = true;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(REFINEMENT_POLL_INTERVAL_MS);
    });

    expect(await screen.findByText(SHOWING_LAST_LOADED_MESSAGE)).toBeTruthy();
    expect(screen.getByText(MESSAGES.critiquingHeading)).toBeTruthy();
  });
});

describe("acting on a suggestion", () => {
  it("shows the next suggestion the moment an accept lands, even when the phone can't reload, so a second tap answers that one", async () => {
    const next = refinementSessionRecord({ target_index: 1, turn_count: 3, pending_proposal: SECOND_REWRITE });
    let offline = false;
    const { sent } = await openOnSession(refinementSessionRecord(), {
      [`POST ${SESSION}/accept`]: (): FakeReply => {
        // The phone loses its signal right after the accept lands: a reload gets nothing.
        offline = true;
        return { status: 200, data: next };
      },
      [`GET ${SESSION}`]: (body, params): FakeReply | Promise<FakeReply> => (offline ? LOST(body, params) : { status: 200, data: refinementSessionRecord() }),
    });
    const FIRST_REWRITE = "Built 12 APIs serving 3M requests a day";
    expect(screen.getByText(FIRST_REWRITE)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.accept }));

    expect(await screen.findByText(SECOND_REWRITE)).toBeTruthy();
    expect(screen.queryByText(FIRST_REWRITE)).toBeNull();
    await fireEvent.press(await screen.findByRole("button", { name: MESSAGES.accept }));
    const accepts = sent.filter(({ route }) => route === `POST ${SESSION}/accept`).map(({ body }) => body);
    expect(accepts).toEqual([
      { seen_target_index: 0, seen_turn_count: 1 },
      { seen_target_index: 1, seen_turn_count: 3 },
    ]);
  });

  it("says an accept with no answer may have gone through, and that trying again is safe", async () => {
    await openOnSession(refinementSessionRecord(), { [`POST ${SESSION}/accept`]: LOST });

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.accept }));

    expect(await screen.findByText(unsureRepeatableMessage("that went through"))).toBeTruthy();
    expect(screen.queryByText(MESSAGES.actionFailed)).toBeNull();
  });

  it("says when the suggestion had already moved on, and shows the current one", async () => {
    const next = refinementSessionRecord({ target_index: 1, turn_count: 3, pending_proposal: SECOND_REWRITE });
    const { held } = await openOnSession(refinementSessionRecord(), {
      [`POST ${SESSION}/skip`]: (): FakeReply => {
        held.current = next;
        return { status: 409, data: { detail: { code: REFINEMENT_CONFLICT_CODES.suggestionChanged, message: "server words" } } };
      },
    });

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.skip }));

    expect(await screen.findByText(REFINEMENT_FAILURES.suggestionChanged)).toBeTruthy();
    expect(await screen.findByText(SECOND_REWRITE)).toBeTruthy();
    expect(screen.queryByText("server words", SHOWN)).toBeNull();
  });

  it("says a rate-limited accept was rate limited, and keeps the suggestion to try again", async () => {
    await openOnSession(refinementSessionRecord(), { [`POST ${SESSION}/accept`]: fail(429) });

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.accept }));

    expect(await screen.findByText(RATE_LIMITED)).toBeTruthy();
    expect(screen.getByText("Built 12 APIs serving 3M requests a day")).toBeTruthy();
    expect(await screen.findByRole("button", { name: MESSAGES.accept })).toBeEnabled();
  });

  const REFUSALS = [
    { code: "ai_daily_limit_reached", reason: "You've used today's AI limit. It resets at midnight UTC." },
    { code: "ai_capacity_reached", reason: "AI is at capacity for today." },
    { code: "ai_disabled", reason: "AI features are switched off right now." },
    { code: "ai_not_enabled", reason: "AI features are in private testing." },
  ] as const;
  const ACTIONS: { name: string; route: string; run: () => Promise<void> }[] = [
    { name: "try another take", route: "alternative", run: async () => fireEvent.press(screen.getByRole("button", { name: MESSAGES.anotherTake })) },
    { name: "accept", route: "accept", run: async () => fireEvent.press(screen.getByRole("button", { name: MESSAGES.accept })) },
    { name: "skip", route: "skip", run: async () => fireEvent.press(screen.getByRole("button", { name: MESSAGES.skip })) },
    {
      name: "send",
      route: "alternative",
      run: async () => {
        await fireEvent.changeText(screen.getByLabelText(MESSAGES.messageLabel), "no em dashes");
        await fireEvent.press(screen.getByRole("button", { name: MESSAGES.send }));
      },
    },
    {
      name: "write my own",
      route: "custom",
      run: async () => {
        await fireEvent.press(screen.getByRole("button", { name: MESSAGES.writeMyOwn }));
        await fireEvent.changeText(await screen.findByLabelText(MESSAGES.customLabel), "Shipped 12 APIs");
        await fireEvent.press(screen.getByRole("button", { name: MESSAGES.useMine }));
      },
    },
  ];

  describe.each(REFUSALS)("when the server answers 200 with $code", ({ code, reason }) => {
    it.each(ACTIONS)("says why after $name, not that the answer was lost", async ({ route, run }) => {
      const refused = refinementSessionRecord({ ai_refusal: { code, reason, retry_after_seconds: 60 } });
      await openOnSession(refinementSessionRecord(), { [`POST ${SESSION}/${route}`]: (): FakeReply => ({ status: 200, data: refused }) });

      await run();

      // Once, as a toast: never also as the failure line of a sheet that is closing.
      expect(await screen.findAllByText(reason)).toHaveLength(1);
      expect(screen.queryByText(unsureRepeatableMessage("that went through"))).toBeNull();
    });
  });

  it.each(ACTIONS)("still says a lost answer may have gone through after $name", async ({ route, run }) => {
    await openOnSession(refinementSessionRecord(), { [`POST ${SESSION}/${route}`]: LOST });

    await run();

    expect((await screen.findAllByText(unsureRepeatableMessage("that went through"))).length).toBeGreaterThan(0);
  });

  it("says a skip on a session deleted elsewhere is gone", async () => {
    await openOnSession(refinementSessionRecord(), { [`POST ${SESSION}/skip`]: fail(404, "Not found") });

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.skip }));

    expect(await screen.findByText(MESSAGES.sessionGone)).toBeTruthy();
  });

  it("gives back a message the assistant couldn't take, without the server's words", async () => {
    await openOnSession(refinementSessionRecord(), { [`POST ${SESSION}/alternative`]: fail(502) });

    await fireEvent.changeText(screen.getByLabelText(MESSAGES.messageLabel), "no em dashes");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.send }));

    expect(await screen.findByText(MESSAGES.actionFailed)).toBeTruthy();
    expect(screen.queryByText(/overloaded_error/, SHOWN)).toBeNull();
    expect(screen.queryByText(MESSAGES.sending)).toBeNull();
    expect(screen.getByLabelText(MESSAGES.messageLabel).props.value).toBe("no em dashes");
  });

  it("shows a failed rewrite inside its sheet and keeps what was typed", async () => {
    await openOnSession(refinementSessionRecord(), { [`POST ${SESSION}/custom`]: fail(429) });

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.writeMyOwn }));
    await fireEvent.changeText(await screen.findByLabelText(MESSAGES.customLabel), "Shipped 12 APIs");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.useMine }));

    expect(await screen.findByText(RATE_LIMITED)).toBeTruthy();
    expect(screen.getByLabelText(MESSAGES.customLabel).props.value).toBe("Shipped 12 APIs");
    expect(screen.getByRole("button", { name: MESSAGES.useMine })).toBeEnabled();
  });
});

describe("finishing", () => {
  it("says Mark done failed, keeping the button", async () => {
    await openOnSession(refinementSessionRecord({ target_index: 2 }), { [`POST ${SESSION}/complete`]: fail(500) }, "resume-complete");

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.markDone }));

    expect(await screen.findByText(MESSAGES.couldntMarkDone)).toBeTruthy();
    expect(await screen.findByRole("button", { name: MESSAGES.markDone })).toBeEnabled();
  });

  it("says the person was signed out when the download is refused for it", async () => {
    const download = jest.spyOn(File, "downloadFileAsync").mockRejectedValueOnce(new Error("response has status 401"));
    await openOnSession(refinementSessionRecord({ status: "completed" }), {}, "resume-complete");

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.downloadPdf }));

    expect(await screen.findByText("You've been signed out. Sign in again, then try once more.")).toBeTruthy();
    expect(mockShareAsync).not.toHaveBeenCalled();
    expect(fakeFiles()).toEqual([]);
    download.mockRestore();
  });

  it("says a download failed, opens no share sheet and leaves no file behind", async () => {
    const download = jest.spyOn(File, "downloadFileAsync").mockRejectedValueOnce(new Error("HTTP 500"));
    await openOnSession(refinementSessionRecord({ status: "completed" }), {}, "resume-complete");

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.downloadPdf }));

    expect(await screen.findByText(MESSAGES.couldntDownload)).toBeTruthy();
    expect(mockShareAsync).not.toHaveBeenCalled();
    expect(fakeFiles()).toEqual([]);
    expect(screen.getByRole("button", { name: MESSAGES.downloadPdf })).toBeEnabled();
    download.mockRestore();
  });
});
