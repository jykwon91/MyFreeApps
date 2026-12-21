import { PRACTICE_COPY } from "@mylanguagetutor/api-client/constants/practiceCopy";
import { SESSION_BLOCK_COPY } from "@mylanguagetutor/api-client/constants/sessionBlockCopy";
import { sessionBlockMessage } from "@mylanguagetutor/api-client/utils/sessionBlockMessage";
import { CONNECTION_LOST, NETWORK_ERROR, SESSION_NOT_FOUND } from "@mylanguagetutor/api-client/constants/turnFailureCodes";
import { RESUMED_TURN_SILENCE_MS, TURN_RESPONSE_TIMEOUT_MS, TURN_STREAM_IDLE_TIMEOUT_MS } from "@mylanguagetutor/api-client/constants/turnRequest";
import { practicePath } from "@mylanguagetutor/api-client/utils/practicePath";
import { turnErrorCopy } from "@mylanguagetutor/api-client/utils/turnErrorCopy";
import { baseApi } from "@platform/core/store/baseApi";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { storeSession } from "@platform/mobile/test-support/storedSession";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo, ScrollView } from "react-native";
import { KEEP_AWAKE_IDLE_MS, SCENARIO_COMPLETE_MESSAGE } from "../src/constants/conversation";
import { store } from "../src/lib/store";
import { finish, finishAfterReply, moveApp, openCafe, passSessionCheck, refreshCount, serveConversation, serverWrites, write } from "../test-support/conversation";
import { serveTurns, turnStream } from "../test-support/fakeExpoFetch";
import { resetSpeech } from "../test-support/fakeSpeech";
import { PRACTICE_HEADING } from "../test-support/onboardedLearner";
import { renderApp } from "../test-support/renderApp";
import { CORRECTION, TUTOR_SESSION, USAGE_LEFT, USAGE_USED_UP } from "../test-support/tutorRecords";
import { SHOWN } from "@platform/mobile/test-support/shown";

/** 15:00 UTC, before that day's 00:00 UTC reset of the practice budget, and just after the reset. */
const BEFORE_RESET = new Date("2026-01-15T15:00:00Z");
const PAST_RESET = new Date("2026-01-16T00:01:00Z");

const mockKeepAwake = { active: 0 };

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo/fetch", () => jest.requireActual("../test-support/fakeExpoFetch"));
jest.mock("expo-speech", () => jest.requireActual("../test-support/fakeSpeech"));
jest.mock("expo-keep-awake", () => {
  const { useEffect } = jest.requireActual<typeof import("react")>("react");
  return {
    useKeepAwake: () =>
      useEffect(() => {
        mockKeepAwake.active += 1;
        return () => {
          mockKeepAwake.active -= 1;
        };
      }, []),
  };
});

const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");

beforeEach(() => {
  storedItems.clear();
  storeSession();
  resetSpeech();
  announce.mockClear();
  store.dispatch(baseApi.util.resetApiState());
});

describe("a typed conversation", () => {
  it("shows the reply as it streams, then the corrections, and reads the finished reply out", async () => {
    const sent = serveConversation();
    const stream = turnStream();
    const turns = serveTurns(() => ({ stream }));
    await openCafe();
    expect(screen.getByText("Say hello in Spanish to start the conversation.")).toBeTruthy();
    expect(mockKeepAwake.active).toBe(1);

    await write("Quiero un cafe");
    expect(screen.getByText("Quiero un cafe")).toBeTruthy();
    expect(screen.getByLabelText(PRACTICE_COPY.tutorThinking)).toBeTruthy();
    expect(screen.getByRole("button", { name: PRACTICE_COPY.sending })).toBeDisabled();

    await serverWrites(() => stream.emit("reply.delta", { text: "¡Hola! " }));
    expect(screen.getByText("¡Hola!")).toBeTruthy();
    expect(screen.queryByLabelText(PRACTICE_COPY.tutorThinking)).toBeNull();
    await serverWrites(() => stream.emit("reply.delta", { text: "¿Qué quieres?" }));
    expect(screen.getByText("¡Hola! ¿Qué quieres?")).toBeTruthy();
    expect(announce).not.toHaveBeenCalledWith("¡Hola! ¿Qué quieres?", { queue: true });

    await finish(stream);
    expect(await screen.findByRole("button", { name: PRACTICE_COPY.send })).toBeTruthy();
    expect(screen.getByText(/It looked like you said/)).toHaveTextContent('It looked like you said "un cafe" — natural Spanish: "un café"');
    expect(screen.getByText(CORRECTION.explanation)).toBeTruthy();
    expect(screen.getByText("Try saying: Quiero un café.")).toBeTruthy();
    expect(announce).toHaveBeenCalledWith("¡Hola! ¿Qué quieres?", { queue: true });

    expect(screen.queryByText("Hi! What would you like?")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.showTranslation }));
    expect(screen.getByText("Hi! What would you like?")).toBeTruthy();

    expect(turns).toEqual([{ path: `/sessions/${TUTOR_SESSION.id}/turns`, authorization: "Bearer a1", text: "Quiero un cafe" }]);
    expect(sent.find((request) => request.route === "POST /sessions")?.body).toEqual({
      language_code: "es",
      scenario_slug: "cafe",
      level: "some_phrases",
    });
  });

  it("says up front when today's practice is used up", async () => {
    serveConversation({ "GET /usage/today": () => ({ status: 200, data: USAGE_USED_UP }) });
    serveTurns(() => ({ status: 429, data: { detail: "daily_limit_reached" } }));
    await openCafe();

    expect(await screen.findByText(sessionBlockMessage("daily_limit"))).toBeTruthy();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.send })).toBeNull();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.pickScenario })).toBeNull();
  });

  it("stops the learner when the server refuses a turn for today's limit, keeping what they wrote", async () => {
    serveConversation();
    serveTurns(() => ({ status: 429, data: { detail: "daily_limit_reached" } }));
    await openCafe();

    await write("Hola");
    expect(await screen.findByText(sessionBlockMessage("daily_limit"))).toBeTruthy();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.send })).toBeNull();
    expect(screen.getByText("Hola")).toBeTruthy();
    expect(screen.getByText(turnErrorCopy("daily_limit_reached"))).toBeTruthy();
    // Nothing can be sent before the budget is back, so "Try again" waits for it.
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.tryAgain })).toBeNull();
  });

  it("lets the learner answer again on coming back after the day's reset, once usage shows budget", async () => {
    const sent = serveConversation({ "GET /usage/today": () => ({ status: 200, data: USAGE_LEFT }) });
    let refusing = true;
    const stream = turnStream();
    const turns = serveTurns(() => (refusing ? { status: 429, data: { detail: "daily_limit_reached" } } : { stream }));
    await openCafe();
    jest.setSystemTime(BEFORE_RESET);
    const usageRequests = () => sent.filter((request) => request.route === "GET /usage/today").length;

    await write("Hola");
    expect(await screen.findByText(sessionBlockMessage("daily_limit"))).toBeTruthy();
    // Usage refetched the same day may still say a turn fits (read before budget was spent elsewhere): the block stays.
    const beforeSameDayReturn = usageRequests();
    await moveApp("background");
    await moveApp("active");
    await waitFor(() => expect(usageRequests()).toBeGreaterThan(beforeSameDayReturn));
    expect(screen.getByText(sessionBlockMessage("daily_limit"))).toBeTruthy();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.send })).toBeNull();

    jest.setSystemTime(PAST_RESET);
    refusing = false;
    await moveApp("background");
    await moveApp("active");

    expect(await screen.findByRole("button", { name: PRACTICE_COPY.send })).toBeTruthy();
    expect(screen.queryByText(sessionBlockMessage("daily_limit"))).toBeNull();
    // Usage is asked about this conversation's next turn.
    expect(sent.filter((request) => request.route === "GET /usage/today").at(-1)?.params).toEqual({ session_id: TUTOR_SESSION.id });
    // The words the limit refused are sent again as they were.
    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.tryAgain }));
    await serverWrites(() => stream.emit("reply.delta", { text: "¡Hola! Bienvenido" }));
    await finish(stream);
    expect(screen.getByText("¡Hola! Bienvenido")).toBeTruthy();
    expect(screen.getAllByText("Hola")).toHaveLength(1);
    expect(turns).toHaveLength(2);
  });

  it("says when the last message is still being answered, and sends it again", async () => {
    serveConversation();
    const stream = turnStream();
    let isBusy = true;
    const turns = serveTurns(() => (isBusy ? { status: 429, data: { detail: "turn_in_progress" } } : { stream }));
    await openCafe();

    await write("Hola");
    expect(await screen.findByText(turnErrorCopy("turn_in_progress"))).toBeTruthy();
    isBusy = false;
    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.tryAgain }));
    await serverWrites(() => stream.emit("reply.delta", { text: "¡Hola!" }));
    await finish(stream);
    expect(screen.getByText("¡Hola!")).toBeTruthy();
    expect(screen.queryByText(turnErrorCopy("turn_in_progress"), SHOWN)).toBeNull();
    expect(turns.map((turn) => turn.text)).toEqual(["Hola", "Hola"]);
  });

  it("says when the connection is down, and sends the same words again", async () => {
    serveConversation();
    const stream = turnStream();
    let isDown = true;
    const turns = serveTurns(() => (isDown ? { unreachable: true } : { stream }));
    await openCafe();

    await write("Hola");
    expect(await screen.findByText(turnErrorCopy(NETWORK_ERROR))).toBeTruthy();
    expect(screen.queryByText("Hola")).toBeNull();

    isDown = false;
    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.tryAgain }));
    await serverWrites(() => stream.emit("reply.delta", { text: "¡Hola!" }));
    await finish(stream);
    expect(screen.getByText("Hola")).toBeTruthy();
    expect(screen.getByText("¡Hola!")).toBeTruthy();
    expect(screen.queryByText(turnErrorCopy(NETWORK_ERROR), SHOWN)).toBeNull();
    expect(turns.map((turn) => turn.text)).toEqual(["Hola", "Hola"]);
  });

  it("says the connection dropped when a reply goes quiet, keeps what arrived, and sends the same words again", async () => {
    serveConversation();
    const streams = [turnStream(), turnStream()];
    let turn = 0;
    const turns = serveTurns(() => ({ stream: streams[turn++] }));
    await openCafe();

    await write("Hola");
    await serverWrites(() => streams[0].emit("reply.delta", { text: "¡Hola! Bienvenido" }));
    // The phone moved between networks: the connection stays open, but nothing more arrives.
    await act(async () => jest.advanceTimersByTime(TURN_STREAM_IDLE_TIMEOUT_MS - 1));
    expect(screen.getByRole("button", { name: PRACTICE_COPY.sending })).toBeDisabled();
    expect(streams[0].isAborted()).toBe(false);

    await act(async () => jest.advanceTimersByTime(1));
    expect(await screen.findByText(turnErrorCopy(CONNECTION_LOST))).toBeTruthy();
    expect(streams[0].isAborted()).toBe(true);
    expect(screen.getByText("¡Hola! Bienvenido …")).toBeTruthy();
    expect(screen.getByText(PRACTICE_COPY.replyCutOff)).toBeTruthy();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.sending })).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.tryAgain }));
    await serverWrites(() => streams[1].emit("reply.delta", { text: "¡Hola! Bienvenido al café." }));
    await finish(streams[1]);
    expect(screen.getByText("¡Hola! Bienvenido al café.")).toBeTruthy();
    expect(screen.queryByText(turnErrorCopy(CONNECTION_LOST), SHOWN)).toBeNull();
    expect(screen.getAllByText("Hola")).toHaveLength(1);
    expect(turns.map((sent) => sent.text)).toEqual(["Hola", "Hola"]);
  });

  it("says the connection dropped when a turn gets no answer at all, and sends the same words again", async () => {
    serveConversation();
    const stream = turnStream();
    let answered = false;
    const turns = serveTurns(() => (answered ? { stream } : new Promise<never>(() => {})));
    await openCafe();

    await write("Hola");
    await act(async () => jest.advanceTimersByTime(TURN_RESPONSE_TIMEOUT_MS));
    expect(await screen.findByText(turnErrorCopy(CONNECTION_LOST))).toBeTruthy();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.sending })).toBeNull();

    answered = true;
    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.tryAgain }));
    await serverWrites(() => stream.emit("reply.delta", { text: "¡Hola!" }));
    await finish(stream);
    expect(screen.getByText("¡Hola!")).toBeTruthy();
    expect(screen.queryByText(turnErrorCopy(CONNECTION_LOST), SHOWN)).toBeNull();
    expect(screen.getAllByText("Hola")).toHaveLength(1);
    expect(turns.map((sent) => sent.text)).toEqual(["Hola", "Hola"]);
  });

  it("stops the reply when the app goes to the background, keeps what arrived, and tries again on return", async () => {
    serveConversation();
    const streams = [turnStream(), turnStream()];
    let turn = 0;
    serveTurns(() => ({ stream: streams[turn++] }));
    await openCafe();

    await write("Hola");
    await serverWrites(() => streams[0].emit("reply.delta", { text: "¡Hola! Bienvenido" }));
    await moveApp("background");
    expect(streams[0].isAborted()).toBe(true);
    await moveApp("active");

    expect(await screen.findByText(turnErrorCopy(CONNECTION_LOST))).toBeTruthy();
    expect(screen.getByText("¡Hola! Bienvenido …")).toBeTruthy();
    expect(screen.getByText(PRACTICE_COPY.replyCutOff)).toBeTruthy();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.sending })).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.tryAgain }));
    await serverWrites(() => streams[1].emit("reply.delta", { text: "¡Hola! Bienvenido al café." }));
    await finish(streams[1]);
    expect(screen.getByText("¡Hola! Bienvenido al café.")).toBeTruthy();
    expect(screen.queryByText(PRACTICE_COPY.replyCutOff)).toBeNull();
    expect(screen.queryByText(turnErrorCopy(CONNECTION_LOST), SHOWN)).toBeNull();
    expect(screen.getAllByText("Hola")).toHaveLength(1);
  });

  it("stops the reply when the learner leaves the conversation", async () => {
    serveConversation();
    const stream = turnStream();
    serveTurns(() => ({ stream }));
    await openCafe();

    await write("Hola");
    await serverWrites(() => stream.emit("reply.delta", { text: "¡Hola!" }));
    await act(async () => router.back());

    expect(await screen.findByRole("header", { name: PRACTICE_HEADING })).toBeTruthy();
    expect(stream.isAborted()).toBe(true);
    expect(mockKeepAwake.active).toBe(0);
  });

  it("ends the scenario once its goals are covered, and moves on to the next one", async () => {
    serveConversation();
    const stream = turnStream();
    serveTurns(() => ({ stream }));
    await openCafe();

    await write("Quiero un cafe");
    await serverWrites(() => stream.emit("reply.delta", { text: "¡Claro!" }));
    await finish(stream, { complete: true });
    expect(await screen.findByText(SCENARIO_COMPLETE_MESSAGE)).toBeTruthy();
    expect(screen.getByLabelText(`Order ${PRACTICE_COPY.goalDone}`)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.keepTalking }));
    expect(screen.queryByText(SCENARIO_COMPLETE_MESSAGE)).toBeNull();
    expect(screen.getByRole("button", { name: PRACTICE_COPY.send })).toBeTruthy();
  });

  it("goes back to the scenarios from a finished scenario", async () => {
    serveConversation();
    const stream = turnStream();
    serveTurns(() => ({ stream }));
    await openCafe();

    await write("Quiero un cafe");
    await finish(stream, { complete: true });
    await fireEvent.press(await screen.findByRole("button", { name: PRACTICE_COPY.nextScenario }));

    expect(await screen.findByRole("header", { name: PRACTICE_HEADING })).toBeTruthy();
    expect(screen).toHavePathname("/");
    expect(router.canGoBack()).toBe(false);
  });

  it("says when the conversation has ended, and offers another scenario", async () => {
    serveConversation();
    serveTurns(() => ({ status: 409, data: { detail: "session_ended" } }));
    await openCafe();

    await write("Hola");
    expect(await screen.findByText(SESSION_BLOCK_COPY.session_ended)).toBeTruthy();
    expect(screen.getByText("Hola")).toBeTruthy();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.send })).toBeNull();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.tryAgain })).toBeNull();
    expect(mockKeepAwake.active).toBe(0);

    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.pickScenario }));
    expect(await screen.findByRole("header", { name: PRACTICE_HEADING })).toBeTruthy();
  });

  it("says when the scenario doesn't exist, and goes to the list", async () => {
    serveConversation();
    await renderApp(practicePath("moon-landing"));

    expect(await screen.findByRole("header", { name: PRACTICE_COPY.scenarioNotFound })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.seeScenarios }));
    expect(await screen.findByRole("header", { name: PRACTICE_HEADING })).toBeTruthy();
  });

  it("goes to the scenarios when no scenario is named", async () => {
    serveConversation();
    await renderApp("/practice");

    expect(await screen.findByRole("header", { name: PRACTICE_HEADING })).toBeTruthy();
    expect(screen).toHavePathname("/");
  });

  it("renews the sign-in once when a turn is refused it, then sends the turn", async () => {
    serveConversation();
    const stream = turnStream();
    let isSignInStale = true;
    const turns = serveTurns(() => {
      if (!isSignInStale) return { stream };
      isSignInStale = false;
      return { status: 401, data: { detail: "Unauthorized" } };
    });
    await openCafe();
    const before = refreshCount();

    await write("Hola");
    await serverWrites(() => stream.emit("reply.delta", { text: "¡Hola!" }));
    await finish(stream);

    expect(screen.getByText("¡Hola!")).toBeTruthy();
    expect(refreshCount()).toBe(before + 1);
    expect(turns.map((turn) => turn.authorization)).toEqual([`Bearer a${before}`, `Bearer a${before + 1}`]);
    expect(screen).toHavePathname("/practice");
  });

  it("says up front when the tutor is unavailable", async () => {
    serveConversation({ "GET /usage/today": () => ({ status: 200, data: { ...USAGE_LEFT, tutor_available: false } }) });
    await openCafe();

    expect(await screen.findByText(SESSION_BLOCK_COPY.unavailable)).toBeTruthy();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.send })).toBeNull();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.pickScenario })).toBeNull();
  });

  it("stops the learner when the server says the tutor is unavailable, keeping what they wrote to send once it's back", async () => {
    let tutorOn = true;
    serveConversation({ "GET /usage/today": () => ({ status: 200, data: { ...USAGE_LEFT, tutor_available: tutorOn } }) });
    const stream = turnStream();
    let refusing = true;
    const turns = serveTurns(() => {
      if (!refusing) return { stream };
      // The tutor's shared budget ran out: usage asked from now on says so too.
      tutorOn = false;
      return { status: 503, data: { detail: "tutor_unavailable" } };
    });
    await openCafe();

    await write("Hola");
    expect(await screen.findByText(SESSION_BLOCK_COPY.unavailable)).toBeTruthy();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.send })).toBeNull();
    expect(screen.getByText("Hola")).toBeTruthy();
    expect(screen.getByText(turnErrorCopy("tutor_unavailable"))).toBeTruthy();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.tryAgain })).toBeNull();

    tutorOn = true;
    refusing = false;
    await moveApp("background");
    await moveApp("active");
    await fireEvent.press(await screen.findByRole("button", { name: PRACTICE_COPY.tryAgain }));
    await serverWrites(() => stream.emit("reply.delta", { text: "¡Hola!" }));
    await finish(stream);

    expect(screen.getByText("¡Hola!")).toBeTruthy();
    expect(screen.queryByText(SESSION_BLOCK_COPY.unavailable)).toBeNull();
    expect(screen.getAllByText("Hola")).toHaveLength(1);
    expect(turns.map((turn) => turn.text)).toEqual(["Hola", "Hola"]);
  });

  it("says up front when the conversation has used all its turns", async () => {
    serveConversation({ "GET /usage/today": () => ({ status: 200, data: { ...USAGE_LEFT, session_limit_reached: true } }) });
    await openCafe();

    expect(await screen.findByText(SESSION_BLOCK_COPY.session_limit)).toBeTruthy();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.send })).toBeNull();
  });

  it("says when the conversation has reached its length limit, keeps the refused words, and offers another scenario", async () => {
    serveConversation();
    serveTurns(() => ({ status: 409, data: { detail: "session_turn_limit" } }));
    await openCafe();

    await write("Hola");
    expect(await screen.findByText(SESSION_BLOCK_COPY.session_limit)).toBeTruthy();
    expect(screen.getByText("Hola")).toBeTruthy();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.send })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.pickScenario }));
    expect(await screen.findByRole("header", { name: PRACTICE_HEADING })).toBeTruthy();
  });

  it("keeps what arrived when the tutor fails mid-reply, and sends the same words again", async () => {
    serveConversation();
    const streams = [turnStream(), turnStream()];
    let turn = 0;
    const turns = serveTurns(() => ({ stream: streams[turn++] }));
    await openCafe();

    await write("Hola");
    await serverWrites(() => {
      streams[0].emit("reply.delta", { text: "¡Hola! Bien" });
      streams[0].emit("error", { code: "tutor_busy", retryable: true });
      streams[0].emit("done", { status: "partial", usage: { remaining_fraction: 0.5 } });
      streams[0].close();
    });
    expect(await screen.findByText(turnErrorCopy("tutor_busy"))).toBeTruthy();
    expect(screen.getByText("¡Hola! Bien …")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.tryAgain }));
    await serverWrites(() => streams[1].emit("reply.delta", { text: "¡Hola! Bienvenido." }));
    await finish(streams[1]);
    expect(screen.getByText("¡Hola! Bienvenido.")).toBeTruthy();
    expect(screen.queryByText(turnErrorCopy("tutor_busy"), SHOWN)).toBeNull();
    expect(turns.map((sent) => sent.text)).toEqual(["Hola", "Hola"]);
  });

  it("starts a new conversation when the server no longer has this one", async () => {
    const sent = serveConversation();
    const stream = turnStream();
    let isGone = true;
    serveTurns(() => {
      if (!isGone) return { stream };
      isGone = false;
      return { status: 404, data: { detail: SESSION_NOT_FOUND } };
    });
    await openCafe();

    await write("Hola");
    expect(await screen.findByText(turnErrorCopy(SESSION_NOT_FOUND))).toBeTruthy();
    await passSessionCheck();
    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.tryAgain }));
    await serverWrites(() => stream.emit("reply.delta", { text: "¡Hola!" }));
    await finish(stream);

    expect(screen.getByText("¡Hola!")).toBeTruthy();
    expect(sent.filter((request) => request.route === "POST /sessions")).toHaveLength(2);
  });

  it("sends one turn when the keyboard's send key and the Send button both fire", async () => {
    serveConversation();
    const stream = turnStream();
    const turns = serveTurns(() => ({ stream }));
    await openCafe();

    const field = screen.getByLabelText(PRACTICE_COPY.typingOnlyLabel);
    await fireEvent.changeText(field, "Hola");
    const sendButton = screen.getByRole("button", { name: PRACTICE_COPY.send });
    await act(async () => {
      void fireEvent(field, "submitEditing");
      void fireEvent.press(sendButton);
    });
    await serverWrites(() => stream.emit("reply.delta", { text: "¡Hola!" }));
    await finish(stream);

    expect(turns).toHaveLength(1);
    expect(screen.getAllByText("Hola")).toHaveLength(1);
  });

  it("lets a reply that has fully arrived finish when the app goes to the background", async () => {
    serveConversation();
    const stream = turnStream();
    serveTurns(() => ({ stream }));
    await openCafe();

    await write("Quiero un cafe");
    await serverWrites(() => {
      stream.emit("reply.delta", { text: "¡Hola!" });
      stream.emit("reply.done", {});
    });
    await moveApp("background");
    expect(stream.isAborted()).toBe(false);
    await finishAfterReply(stream);
    await moveApp("active");

    expect(await screen.findByText(CORRECTION.explanation)).toBeTruthy();
    expect(screen.queryByText(PRACTICE_COPY.replyCutOff)).toBeNull();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.tryAgain })).toBeNull();
  });

  it("stops waiting for a whole reply's corrections once nothing has arrived for a while after the app comes back", async () => {
    serveConversation();
    const stream = turnStream();
    serveTurns(() => ({ stream }));
    await openCafe();

    await write("Hola");
    await serverWrites(() => {
      stream.emit("reply.delta", { text: "¡Hola!" });
      stream.emit("reply.done", {});
    });
    // The phone dropped the connection while asleep without telling the screen: nothing more arrives.
    await moveApp("background");
    await moveApp("active");
    await act(async () => jest.advanceTimersByTime(RESUMED_TURN_SILENCE_MS - 1));
    expect(screen.getByRole("button", { name: PRACTICE_COPY.sending })).toBeDisabled();
    expect(stream.isAborted()).toBe(false);

    await act(async () => jest.advanceTimersByTime(1));
    expect(await screen.findByText(PRACTICE_COPY.correctionsMissing)).toBeTruthy();
    expect(stream.isAborted()).toBe(true);
    expect(screen.getByText("¡Hola!")).toBeTruthy();
    expect(screen.queryByText(PRACTICE_COPY.replyCutOff)).toBeNull();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.tryAgain })).toBeNull();
    expect(screen.getByRole("button", { name: PRACTICE_COPY.send })).toBeTruthy();
  });

  it("keeps waiting for a whole reply's corrections after the app comes back while the connection keeps sending", async () => {
    serveConversation();
    const stream = turnStream();
    serveTurns(() => ({ stream }));
    await openCafe();

    await write("Quiero un cafe");
    await serverWrites(() => {
      stream.emit("reply.delta", { text: "¡Hola!" });
      stream.emit("reply.done", {});
    });
    await moveApp("background");
    await moveApp("active");
    await act(async () => jest.advanceTimersByTime(RESUMED_TURN_SILENCE_MS - 1));
    // The server is still working out the corrections, and its keep-alive says the connection lives.
    await serverWrites(() => stream.keepAlive());
    await act(async () => jest.advanceTimersByTime(RESUMED_TURN_SILENCE_MS - 1));
    expect(stream.isAborted()).toBe(false);
    expect(screen.getByRole("button", { name: PRACTICE_COPY.sending })).toBeDisabled();
    await finishAfterReply(stream);

    expect(await screen.findByText(CORRECTION.explanation)).toBeTruthy();
    expect(screen.queryByText(PRACTICE_COPY.correctionsMissing)).toBeNull();
  });

  it("shows corrections that arrive soon after the app comes back", async () => {
    serveConversation();
    const stream = turnStream();
    serveTurns(() => ({ stream }));
    await openCafe();

    await write("Quiero un cafe");
    await serverWrites(() => {
      stream.emit("reply.delta", { text: "¡Hola!" });
      stream.emit("reply.done", {});
    });
    await moveApp("background");
    await moveApp("active");
    await act(async () => jest.advanceTimersByTime(RESUMED_TURN_SILENCE_MS - 1));
    await finishAfterReply(stream);
    await act(async () => jest.advanceTimersByTime(RESUMED_TURN_SILENCE_MS));

    expect(await screen.findByText(CORRECTION.explanation)).toBeTruthy();
    expect(screen.queryByText(PRACTICE_COPY.correctionsMissing)).toBeNull();
  });

  it("leaves a turn sent after the app came back alone when the grace period ends", async () => {
    serveConversation();
    const streams = [turnStream(), turnStream()];
    let turn = 0;
    serveTurns(() => ({ stream: streams[turn++] }));
    await openCafe();

    await write("Hola");
    await serverWrites(() => {
      streams[0].emit("reply.delta", { text: "¡Hola!" });
      streams[0].emit("reply.done", {});
    });
    await moveApp("background");
    await moveApp("active");
    await finishAfterReply(streams[0]);
    await write("Quiero un cafe");
    await serverWrites(() => {
      streams[1].emit("reply.delta", { text: "¡Claro!" });
      streams[1].emit("reply.done", {});
    });
    await act(async () => jest.advanceTimersByTime(RESUMED_TURN_SILENCE_MS));

    expect(streams[1].isAborted()).toBe(false);
    expect(screen.queryByText(PRACTICE_COPY.correctionsMissing)).toBeNull();
    expect(screen.getByRole("button", { name: PRACTICE_COPY.sending })).toBeDisabled();
    await finishAfterReply(streams[1]);
    expect(await screen.findAllByText(CORRECTION.explanation)).toHaveLength(2);
    expect(screen.queryByText(PRACTICE_COPY.correctionsMissing)).toBeNull();
  });

  it("keeps a whole reply when the connection drops before its corrections, without offering to send it again", async () => {
    serveConversation();
    const stream = turnStream();
    serveTurns(() => ({ stream }));
    await openCafe();

    await write("Hola");
    await serverWrites(() => {
      stream.emit("reply.delta", { text: "¡Hola!" });
      stream.emit("reply.done", {});
      stream.fail();
    });

    expect(await screen.findByText(PRACTICE_COPY.correctionsMissing)).toBeTruthy();
    expect(screen.getByText("¡Hola!")).toBeTruthy();
    expect(screen.queryByText(PRACTICE_COPY.replyCutOff)).toBeNull();
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.tryAgain })).toBeNull();
    expect(screen.getByRole("button", { name: PRACTICE_COPY.send })).toBeTruthy();
  });

  it("stops a turn still waiting for its first words when the app goes to the background, and tries again on return", async () => {
    serveConversation();
    const stream = turnStream();
    let isFirst = true;
    const turns = serveTurns(() => {
      if (!isFirst) return { stream };
      isFirst = false;
      return new Promise<never>(() => {});
    });
    await openCafe();

    await write("Hola");
    expect(screen.getByLabelText(PRACTICE_COPY.tutorThinking)).toBeTruthy();
    await moveApp("background");
    await moveApp("active");

    expect(await screen.findByText(turnErrorCopy(CONNECTION_LOST))).toBeTruthy();
    expect(screen.queryByLabelText(PRACTICE_COPY.tutorThinking)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.tryAgain }));
    await serverWrites(() => stream.emit("reply.delta", { text: "¡Hola!" }));
    await finish(stream);
    expect(screen.getByText("¡Hola!")).toBeTruthy();
    expect(screen.getAllByText("Hola")).toHaveLength(1);
    expect(turns).toHaveLength(2);
  });

  it("keeps the newest message in view when the keyboard opens, unless the learner has scrolled up", async () => {
    serveConversation();
    const stream = turnStream();
    serveTurns(() => ({ stream }));
    await openCafe();
    await write("Hola");
    await serverWrites(() => stream.emit("reply.delta", { text: "¡Hola!" }));
    await finish(stream);
    const scrollToEnd = jest.spyOn(ScrollView.prototype, "scrollToEnd");
    const conversation = screen.getByTestId("conversation");
    const keyboardOpens = () => fireEvent(conversation, "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 300 } } });

    await keyboardOpens();
    expect(scrollToEnd).toHaveBeenCalledTimes(1);

    await fireEvent.scroll(conversation, {
      nativeEvent: {
        contentOffset: { x: 0, y: 0 },
        contentSize: { width: 300, height: 1000 },
        layoutMeasurement: { width: 300, height: 600 },
      },
    });
    await keyboardOpens();
    expect(scrollToEnd).toHaveBeenCalledTimes(1);
    scrollToEnd.mockRestore();
  });

  it("lets the screen sleep once the learner has been idle a while, and wakes it on the next keystroke", async () => {
    serveConversation();
    const stream = turnStream();
    serveTurns(() => ({ stream }));
    await openCafe();
    const field = screen.getByLabelText(PRACTICE_COPY.typingOnlyLabel);

    await write("Hola");
    await act(async () => jest.advanceTimersByTime(KEEP_AWAKE_IDLE_MS));
    expect(mockKeepAwake.active).toBe(1);
    await serverWrites(() => stream.emit("reply.delta", { text: "¡Hola!" }));
    await finish(stream);

    await act(async () => jest.advanceTimersByTime(KEEP_AWAKE_IDLE_MS - 1));
    expect(mockKeepAwake.active).toBe(1);
    await act(async () => jest.advanceTimersByTime(1));
    expect(mockKeepAwake.active).toBe(0);

    await fireEvent.changeText(field, "Q");
    expect(mockKeepAwake.active).toBe(1);
  });

  it("counts scrolling through the conversation as activity that keeps the screen awake", async () => {
    serveConversation();
    await openCafe();
    const conversation = screen.getByTestId("conversation");

    await act(async () => jest.advanceTimersByTime(KEEP_AWAKE_IDLE_MS - 1));
    await fireEvent.scroll(conversation, {
      nativeEvent: {
        contentOffset: { x: 0, y: 0 },
        contentSize: { width: 300, height: 1000 },
        layoutMeasurement: { width: 300, height: 600 },
      },
    });
    await act(async () => jest.advanceTimersByTime(KEEP_AWAKE_IDLE_MS - 1));
    expect(mockKeepAwake.active).toBe(1);
    await act(async () => jest.advanceTimersByTime(1));
    expect(mockKeepAwake.active).toBe(0);
  });

  // Last: the phone signs out, and the session is read from the phone once per file.
  it("signs out when the server refuses the sign-in and it can't be renewed", async () => {
    serveConversation({ "POST /auth/mobile/refresh": () => ({ status: 401, data: { detail: "refresh_invalid" } }) });
    serveTurns(() => ({ status: 401, data: { detail: "Unauthorized" } }));
    await openCafe();

    await write("Hola");
    await waitFor(() => expect(screen).toHavePathname("/sign-in"));
  });
});
