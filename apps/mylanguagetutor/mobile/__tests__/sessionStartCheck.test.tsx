import { PRACTICE_COPY } from "@mylanguagetutor/api-client/constants/practiceCopy";
import { SESSION_CAPTCHA_FAILED } from "@mylanguagetutor/api-client/constants/turnFailureCodes";
import { turnErrorCopy } from "@mylanguagetutor/api-client/utils/turnErrorCopy";
import { baseApi } from "@platform/core/store/baseApi";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { storeSession } from "@platform/mobile/test-support/storedSession";
import { TURNSTILE_COPY } from "@platform/mobile/captcha";
import { passChallenge, postFromChallenge } from "@platform/mobile/test-support/turnstile";
import { fireEvent, screen } from "@testing-library/react-native";
import { store } from "../src/lib/store";
import { finish, openCafe, serveConversation, serverWrites, SESSION_TOKEN, write } from "../test-support/conversation";
import { serveTurns, turnStream } from "../test-support/fakeExpoFetch";
import { resetSpeech } from "../test-support/fakeSpeech";
import { TUTOR_SESSION } from "../test-support/tutorRecords";
import { renderApp } from "../test-support/renderApp";
import { practicePath } from "@mylanguagetutor/api-client/utils/practicePath";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo/fetch", () => jest.requireActual("../test-support/fakeExpoFetch"));
jest.mock("expo-speech", () => jest.requireActual("../test-support/fakeSpeech"));
jest.mock("expo-keep-awake", () => ({ useKeepAwake: () => {} }));

beforeEach(() => {
  storedItems.clear();
  storeSession();
  resetSpeech();
  store.dispatch(baseApi.util.resetApiState());
});

describe("the check that gates starting a conversation", () => {
  it("shows the check before the first answer, sends its token with the session request, then drops it", async () => {
    const sent = serveConversation();
    const stream = turnStream();
    serveTurns(() => ({ stream }));
    await renderApp(practicePath("cafe"));
    expect(await screen.findByRole("header", { name: "At the cafe" })).toBeTruthy();
    expect(screen.getByTestId("webview")).toBeTruthy();

    await passChallenge(SESSION_TOKEN);
    await write("Hola");
    await serverWrites(() => stream.emit("reply.delta", { text: "¡Hola!" }));
    await finish(stream);

    expect(sent.find(({ route }) => route === "POST /sessions")).toMatchObject({ turnstileToken: SESSION_TOKEN });
    expect(screen.queryByTestId("webview")).toBeNull();
  });

  it("keeps Send and the microphone off, and says why, until the check is passed", async () => {
    const sent = serveConversation();
    await renderApp(practicePath("cafe"));
    expect(await screen.findByRole("header", { name: "At the cafe" })).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText(PRACTICE_COPY.typingOnlyLabel), "Hola");
    expect(screen.getByText(PRACTICE_COPY.checkFirst)).toBeTruthy();
    expect(screen.getByRole("button", { name: PRACTICE_COPY.send })).toBeDisabled();
    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.send }));
    expect(sent.some(({ route }) => route === "POST /sessions")).toBe(false);

    await passChallenge(SESSION_TOKEN);
    expect(screen.queryByText(PRACTICE_COPY.checkFirst)).toBeNull();
    expect(screen.getByRole("button", { name: PRACTICE_COPY.send })).toBeEnabled();
  });

  it("says so when the server refuses the token, and sends a fresh one on trying again", async () => {
    let attempts = 0;
    const sent = serveConversation({
      "POST /sessions": () => {
        attempts += 1;
        return attempts === 1
          ? { status: 400, data: { detail: "captcha_expired_please_retry" } }
          : { status: 201, data: TUTOR_SESSION };
      },
    });
    const stream = turnStream();
    serveTurns(() => ({ stream }));
    await openCafe();

    await write("Hola");
    expect(await screen.findByText(turnErrorCopy(SESSION_CAPTCHA_FAILED))).toBeTruthy();
    // What was typed is still in the field, not lost with the refused turn.
    expect(screen.getByLabelText(PRACTICE_COPY.typingOnlyLabel).props.value).toBe("Hola");
    await passChallenge("second-token");
    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.tryAgain }));
    await serverWrites(() => stream.emit("reply.delta", { text: "¡Hola!" }));
    await finish(stream);

    // Try again sent it, so the field is empty for the next answer.
    expect(screen.getByLabelText(PRACTICE_COPY.typingOnlyLabel).props.value).toBe("");
    const created = sent.filter(({ route }) => route === "POST /sessions");
    expect(created.map(({ turnstileToken }) => turnstileToken)).toEqual([SESSION_TOKEN, "second-token"]);
  });

  it("folds the check into one line once it's passed, so the keyboard leaves room for the transcript", async () => {
    serveConversation();
    await renderApp(practicePath("cafe"));
    expect(await screen.findByRole("header", { name: "At the cafe" })).toBeTruthy();
    expect(screen.getByText(TURNSTILE_COPY.label)).toBeTruthy();

    await passChallenge(SESSION_TOKEN);
    expect(screen.getByText(TURNSTILE_COPY.done)).toBeTruthy();
    expect(screen.queryByText(TURNSTILE_COPY.label)).toBeNull();
    // Still mounted, so an expiring token opens it again.
    await postFromChallenge({ type: "expired" });
    expect(screen.getByText(TURNSTILE_COPY.label)).toBeTruthy();
    expect(screen.queryByText(TURNSTILE_COPY.done)).toBeNull();
  });

  it("keeps what was typed when the check is dismissed, rather than sending it", async () => {
    serveConversation({ "POST /sessions": () => ({ status: 400, data: { detail: "captcha_expired_please_retry" } }) });
    await openCafe();
    await write("Hola");
    await fireEvent.press(await screen.findByRole("button", { name: PRACTICE_COPY.dismiss }));
    expect(screen.getByLabelText(PRACTICE_COPY.typingOnlyLabel).props.value).toBe("Hola");
  });

  it.each([["offline", "offline"], ["a load timeout", "load_timeout"]])(
    "says the check couldn't load and offers a retry when the page reports %s, keeping Send off",
    async (_name, code) => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      serveConversation();
      await renderApp(practicePath("cafe"));
      expect(await screen.findByRole("header", { name: "At the cafe" })).toBeTruthy();
      await postFromChallenge({ type: "error", code });
      expect(screen.getByText(TURNSTILE_COPY.failed)).toBeTruthy();
      expect(screen.getByRole("button", { name: TURNSTILE_COPY.retry })).toBeTruthy();
      expect(screen.getByText(PRACTICE_COPY.checkFirst)).toBeTruthy();
      await fireEvent.changeText(screen.getByLabelText(PRACTICE_COPY.typingOnlyLabel), "Hola");
      expect(screen.getByRole("button", { name: PRACTICE_COPY.send })).toBeDisabled();
    },
  );
});
