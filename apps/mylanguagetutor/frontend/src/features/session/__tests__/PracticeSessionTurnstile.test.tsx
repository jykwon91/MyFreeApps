import { MemoryRouter } from "react-router-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PRACTICE_COPY } from "@mylanguagetutor/api-client/constants/practiceCopy";
import PracticeSession from "@/features/session/PracticeSession";
import { fakePracticeSession } from "@/test/fakePracticeSession";
import type { PracticeSession as PracticeSessionState } from "@mylanguagetutor/api-client/types/session/practice-session";
import type { PracticeSessionConfig } from "@mylanguagetutor/api-client/types/session/practice-session-config";
import type { Language } from "@mylanguagetutor/api-client/types/catalog/language";
import type { Scenario } from "@mylanguagetutor/api-client/types/catalog/scenario";

vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "test-site-key");

const recognitionStart = vi.fn();
let sessionState: Omit<PracticeSessionState, "busy" | "replay" | "canStart"> & { canStart?: boolean };
let config: PracticeSessionConfig;

vi.mock("@mylanguagetutor/api-client/hooks/usePracticeSession", () => ({
  usePracticeSession: (given: PracticeSessionConfig) => {
    config = given;
    return fakePracticeSession({ ...sessionState, canStart: given.sessionCaptcha.isReady }, given);
  },
}));
vi.mock("@/features/speech/useSpeechRecognition", () => ({
  useSpeechRecognition: () => ({
    supported: true,
    listening: false,
    interim: "",
    failure: null,
    start: recognitionStart,
    stop: vi.fn(),
    abort: vi.fn(),
    clearFailure: vi.fn(),
  }),
}));
vi.mock("@/features/speech/useSpeechSynthesis", () => ({
  useSpeechSynthesis: () => ({ supported: true, speaking: false, enqueue: vi.fn(), speakAll: vi.fn(), cancel: vi.fn() }),
}));

const LANGUAGE: Language = { code: "es", display_name: "Spanish", dialect_label: "Latin American", stt_locale: "es-MX", tts_locale: "es-MX" };
const SCENARIO: Scenario = { slug: "cafe", title: "At the café", goal: "Order a drink", goals: ["Greet", "Order"], order: 4 };

const renderMock = vi.fn(() => "widget-1");

function renderScreen() {
  return render(
    <MemoryRouter>
      <PracticeSession language={LANGUAGE} scenario={SCENARIO} level="beginner" />
    </MemoryRouter>,
  );
}

describe("PracticeSession session-start Turnstile", () => {
  beforeEach(() => {
    localStorage.setItem("ltutor.voicePrivacyAck.v1", "1");
    renderMock.mockClear();
    recognitionStart.mockClear();
    window.turnstile = { render: renderMock, reset: vi.fn(), remove: vi.fn() };
    sessionState = {
      sessionId: null,
      entries: [],
      requestPhase: "idle",
      failure: null,
      block: null,
      scenarioState: { goals_met: [], complete: false },
      send: vi.fn(),
      retry: vi.fn(),
      interrupt: vi.fn(),
      resume: vi.fn(),
      dismissFailure: vi.fn(),
      dismissNotice: vi.fn(),
      notice: null,
      dismissRetryPrompt: vi.fn(),
    };
  });

  afterEach(() => {
    delete window.turnstile;
    localStorage.clear();
  });

  it("shows the check until the conversation exists, and hands its state to the session", () => {
    renderScreen();

    expect(renderMock).toHaveBeenCalledTimes(1);
    expect(config.sessionCaptcha).toMatchObject({ token: "", isReady: false });
  });

  it("shows no check once the conversation exists", () => {
    sessionState = { ...sessionState, sessionId: "conversation-1" };

    renderScreen();

    expect(renderMock).not.toHaveBeenCalled();
  });

  it("gives the session a token once the check is solved", () => {
    renderScreen();
    const options = (renderMock.mock.calls[0] as unknown as [HTMLElement, { callback: (token: string) => void }])[1];

    // The widget's callback, as Cloudflare calls it when the visitor passes.
    act(() => options.callback("solved-token"));

    expect(config.sessionCaptcha).toMatchObject({ token: "solved-token", isReady: true });
  });

  it("disables the microphone and says why until the check is solved, then lets the learner start", () => {
    renderScreen();

    expect(screen.getByRole("button", { name: "Tap to speak" })).toBeDisabled();
    expect(screen.getByText(PRACTICE_COPY.checkFirst)).toBeInTheDocument();

    const options = (renderMock.mock.calls[0] as unknown as [HTMLElement, { callback: (token: string) => void }])[1];
    act(() => options.callback("solved-token"));

    expect(screen.getByRole("button", { name: "Tap to speak" })).toBeEnabled();
    expect(screen.queryByText(PRACTICE_COPY.checkFirst)).not.toBeInTheDocument();
  });

  it("keeps the privacy notice from opening the microphone until the check is solved", () => {
    localStorage.removeItem("ltutor.voicePrivacyAck.v1");
    renderScreen();
    const proceed = screen.getByRole("button", { name: "Continue to microphone" });

    expect(proceed).toBeDisabled();
    fireEvent.click(proceed);
    expect(recognitionStart).not.toHaveBeenCalled();
    expect(localStorage.getItem("ltutor.voicePrivacyAck.v1")).toBeNull();

    const options = (renderMock.mock.calls[0] as unknown as [HTMLElement, { callback: (token: string) => void }])[1];
    act(() => options.callback("solved-token"));
    fireEvent.click(screen.getByRole("button", { name: "Continue to microphone" }));

    expect(recognitionStart).toHaveBeenCalledTimes(1);
  });

  it("disables typed Send until the check is solved", () => {
    localStorage.removeItem("ltutor.voicePrivacyAck.v1");
    renderScreen();
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(screen.getByLabelText(/Type your answer|Typing practice/), { target: { value: "Hola" } });

    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();

    const options = (renderMock.mock.calls[0] as unknown as [HTMLElement, { callback: (token: string) => void }])[1];
    act(() => options.callback("solved-token"));

    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
  });
});
