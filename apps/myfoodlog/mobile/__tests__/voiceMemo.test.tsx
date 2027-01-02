import { act, fireEvent, screen } from "@testing-library/react-native";
import { TEST_IDS } from "../src/constants/testIds";
import VoiceMemo from "../src/features/finishVisit/VoiceMemo";
import { hearEvent, speechModule } from "./support/speechRecognitionMock";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("expo-speech-recognition", () => jest.requireActual("./support/speechRecognitionMock").speechRecognitionMock);
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);

const onTranscript = jest.fn();

beforeEach(() => {
  speechModule.isRecognitionAvailable.mockReturnValue(true);
  speechModule.supportsOnDeviceRecognition.mockReturnValue(true);
  speechModule.getPermissionsAsync.mockResolvedValue({ granted: true });
});

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
});

describe("the voice memo button", () => {
  it("shows the live words with their count and the time, Done and Cancel while it listens", async () => {
    await renderScreen(<VoiceMemo disabled={false} isFinding={false} onTranscript={onTranscript} />);

    await fireEvent.press(screen.getByTestId(TEST_IDS.voiceStart));
    await hearEvent("start");
    expect(screen.getByText("Start talking. Your words show here as you speak.")).toBeTruthy();
    expect(screen.getByText("0:00 of 1:00")).toBeTruthy();
    await hearEvent("result", { isFinal: false, results: [{ transcript: "the noodles were great" }] });

    expect(screen.getByTestId(TEST_IDS.voiceTranscript).props.children).toBe("the noodles were great");
    expect(screen.getByText("22 / 4,000", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId(TEST_IDS.voiceStop)).toBeTruthy();
    expect(screen.getByTestId(TEST_IDS.voiceCancel)).toBeTruthy();
  });

  it("hands the words on after Done, and shows Finishing while the phone finishes", async () => {
    await renderScreen(<VoiceMemo disabled={false} isFinding={false} onTranscript={onTranscript} />);
    await fireEvent.press(screen.getByTestId(TEST_IDS.voiceStart));
    await hearEvent("start");
    await hearEvent("result", { isFinal: false, results: [{ transcript: "great soup" }] });

    await fireEvent.press(screen.getByTestId(TEST_IDS.voiceStop));
    expect(speechModule.stop).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId(TEST_IDS.voiceStop).props.accessibilityState.busy).toBe(true);
    await hearEvent("result", { isFinal: true, results: [{ transcript: "great soup" }] });
    await hearEvent("end");

    expect(onTranscript).toHaveBeenCalledWith("great soup");
    expect(screen.getByTestId(TEST_IDS.voiceStart)).toBeTruthy();
  });

  it("drops the words on Cancel and goes back to the button", async () => {
    await renderScreen(<VoiceMemo disabled={false} isFinding={false} onTranscript={onTranscript} />);
    await fireEvent.press(screen.getByTestId(TEST_IDS.voiceStart));
    await hearEvent("start");

    await fireEvent.press(screen.getByTestId(TEST_IDS.voiceCancel));
    await hearEvent("end");

    expect(onTranscript).not.toHaveBeenCalled();
    expect(screen.getByTestId(TEST_IDS.voiceStart)).toBeTruthy();
  });

  it("shows the button busy, and says it is finding the dishes, while the words are being turned into suggestions", async () => {
    await renderScreen(<VoiceMemo disabled={false} isFinding onTranscript={onTranscript} />);

    expect(screen.getByTestId(TEST_IDS.voiceStart).props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(screen.getByText("Finding the dishes…")).toBeTruthy();
  });

  it("explains instead of offering a button when the phone can't recognize speech on itself", async () => {
    speechModule.supportsOnDeviceRecognition.mockReturnValue(false);

    await renderScreen(<VoiceMemo disabled={false} isFinding={false} onTranscript={onTranscript} />);

    expect(screen.queryByTestId(TEST_IDS.voiceStart)).toBeNull();
    expect(screen.getByText(/can't turn speech into text on the phone itself/)).toBeTruthy();
  });

  it("says what went wrong when the microphone is refused", async () => {
    speechModule.getPermissionsAsync.mockResolvedValue({ granted: true });
    await renderScreen(<VoiceMemo disabled={false} isFinding={false} onTranscript={onTranscript} />);
    await fireEvent.press(screen.getByTestId(TEST_IDS.voiceStart));
    await hearEvent("start");

    await act(async () => {
      await hearEvent("error", { error: "not-allowed" });
    });

    expect(await screen.findByText(/Microphone or speech recognition is off/)).toBeTruthy();
  });
});
