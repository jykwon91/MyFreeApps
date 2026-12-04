import "@platform/mobile/test-support/reactNativeFormData";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { alertButton } from "@platform/mobile/test-support/alertButton";
import { fakeFiles, resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { pickedOnIos } from "@platform/mobile/test-support/pickedOnIos";
import { pickerHeldOpen } from "../test-support/pickerHeldOpen";
import { storeSession } from "@platform/mobile/test-support/storedSession";
import type { FakeReply } from "@platform/mobile/test-support/types/FakeReply";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import type { ReactNode } from "react";
import { Alert } from "react-native";
import { Provider } from "react-redux";
import { DOCUMENT_MESSAGES as DOCUMENTS } from "../src/constants/documents";
import { RESUME_MESSAGES as RESUME } from "../src/constants/resume";
import DocumentsScreen from "../src/features/documents/DocumentsScreen";
import DocumentUploadSheet from "../src/features/documents/DocumentUploadSheet";
import { useResumeUpload } from "../src/features/resume/useResumeUpload";
import { store } from "../src/lib/store";
import { documentRecord } from "../test-support/documentRecord";
import { refinementSessionRecord, resumeJobRecord } from "../test-support/refinementSessionRecord";
import { renderApp } from "../test-support/renderApp";
import { resumeRoutes } from "../test-support/resumeRoutes";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("expo-sharing", () => ({ shareAsync: jest.fn() }));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));

const picker = jest.mocked(DocumentPicker.getDocumentAsync);
jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
const copyOf = (name: string) => `cache:/DocumentPicker/${name}`;

beforeEach(() => {
  storedItems.clear();
  storeSession();
  resetFakeFiles();
  jest.clearAllMocks();
  store.dispatch(baseApi.util.resetApiState());
});

function Providers({ children }: { children: ReactNode }) {
  return (
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>{children}</ToastProvider>
    </Provider>
  );
}

describe("a document picked for the Documents upload", () => {
  async function openSheet(upload: FakeRoute = () => ({ status: 201, data: documentRecord({ id: "d1" }) })) {
    serve({ "GET /documents": () => ({ status: 200, data: { items: [], total: 0 } }), "POST /documents/upload": upload });
    await render(
      <Provider store={store}>
        <ToastProvider bottomOffset={0}>
          <DocumentsScreen />
        </ToastProvider>
      </Provider>,
    );
    await fireEvent.press(await screen.findByRole("button", { name: DOCUMENTS.upload }));
  }

  async function choose(name: string, button: string = DOCUMENTS.chooseFile): Promise<void> {
    picker.mockImplementationOnce(pickedOnIos(name));
    await fireEvent.press(screen.getByRole("button", { name: `${button}, required` }));
  }

  async function send(): Promise<void> {
    await fireEvent.changeText(screen.getByLabelText(`${DOCUMENTS.titleLabel}, required`), "Resume");
    await fireEvent.press(screen.getByRole("button", { name: DOCUMENTS.uploadSubmit }));
  }

  it("is the only copy while it's chosen, and goes once it's uploaded", async () => {
    await openSheet();
    await choose("letter.pdf");
    expect(await screen.findByTestId("upload-file")).toBeTruthy();
    expect(fakeFiles()).toEqual([copyOf("letter.pdf")]);

    await send();

    expect(await screen.findByText(DOCUMENTS.uploaded)).toBeTruthy();
    await waitFor(() => expect(fakeFiles()).toEqual([]));
  });

  it("stays for another try when the upload fails, until another is chosen or the sheet is left", async () => {
    await openSheet(() => ({ status: 502 }));
    await choose("first.pdf");
    await send();
    await screen.findByRole("button", { name: DOCUMENTS.uploadSubmit });
    expect(fakeFiles()).toEqual([copyOf("first.pdf")]);

    await choose("second.pdf", DOCUMENTS.chooseAnother);
    await waitFor(() => expect(fakeFiles()).toEqual([copyOf("second.pdf")]));

    await fireEvent.press(screen.getByRole("button", { name: DOCUMENTS.cancel }));
    await act(async () => alertButton("Discard").onPress?.());
    await waitFor(() => expect(fakeFiles()).toEqual([]));
  });

  it("goes when the sheet has gone by the time the picker hands it over", async () => {
    const close = pickerHeldOpen(picker, pickedOnIos("late.pdf"));
    const sheet = await render(<DocumentUploadSheet onClose={jest.fn()} />, { wrapper: Providers });
    await fireEvent.press(screen.getByRole("button", { name: `${DOCUMENTS.chooseFile}, required` }));
    await sheet.unmount();

    await close();

    expect(fakeFiles()).toEqual([]);
  });

  it("goes at once when the phone turns it down", async () => {
    await openSheet();
    await choose("selfie.png");
    await waitFor(() => expect(picker).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(fakeFiles()).toEqual([]));
  });
});

describe("a resume picked for upload", () => {
  async function pickResume(name: string, reply: () => FakeReply): Promise<void> {
    serve(resumeRoutes([], { current: refinementSessionRecord() }, { "POST /resumes": reply }));
    picker.mockImplementationOnce(pickedOnIos(name));
    await renderApp("/more");
    await fireEvent.press(await screen.findByRole("button", { name: "Resume" }));
    await fireEvent.press(await screen.findByRole("button", { name: RESUME.uploadResume }));
  }

  it("goes once it's uploaded", async () => {
    await pickResume("ada.pdf", () => ({ status: 201, data: resumeJobRecord({ id: "job-new", status: "queued" }) }));
    expect(await screen.findByText(RESUME.uploaded("ada.pdf"))).toBeTruthy();
    expect(fakeFiles()).toEqual([]);
  });

  it("goes when the server refuses it", async () => {
    await pickResume("ada.pdf", () => ({ status: 415 }));
    expect(await screen.findByText(RESUME.badType)).toBeTruthy();
    expect(fakeFiles()).toEqual([]);
  });

  it("goes when the phone turns it down", async () => {
    await pickResume("selfie.png", () => ({ status: 201 }));
    expect(await screen.findByText(RESUME.badType)).toBeTruthy();
    expect(fakeFiles()).toEqual([]);
  });

  it("is kept for Retry when it may not have uploaded", async () => {
    await pickResume("ada.pdf", () => {
      throw new Error("Network Error");
    });
    expect(await screen.findByText(RESUME.mayNotHaveUploaded("ada.pdf"))).toBeTruthy();
    expect(fakeFiles()).toEqual([copyOf("ada.pdf")]);
  });
});

describe("a resume whose upload outlasts the screen", () => {
  /** Uploads that stay unanswered until the test loses their answer. */
  async function startUpload() {
    const unanswered: (() => void)[] = [];
    serve({ "POST /resumes": () => new Promise<FakeReply>((_, reject) => unanswered.push(() => reject(new Error("Network Error")))) });
    picker.mockImplementationOnce(pickedOnIos("ada.pdf"));
    const hook = await renderHook(() => useResumeUpload(), { wrapper: Providers });
    let upload = Promise.resolve();
    await act(async () => {
      upload = hook.result.current.upload();
    });
    await waitFor(() => expect(unanswered).toHaveLength(1));
    return { ...hook, unanswered, upload };
  }

  async function loseAnswer(answer: () => void, sending: Promise<void>): Promise<void> {
    await act(async () => {
      answer();
      await sending;
    });
  }

  it("is let go of when the answer is lost, as there's no screen left to retry from", async () => {
    const { unanswered, upload, unmount } = await startUpload();
    await unmount();
    expect(fakeFiles()).toEqual([copyOf("ada.pdf")]);

    await loseAnswer(unanswered[0]!, upload);

    expect(fakeFiles()).toEqual([]);
  });

  it("isn't taken from under a retry still sending it", async () => {
    const { result, unanswered, upload, unmount } = await startUpload();
    await loseAnswer(unanswered[0]!, upload);
    let retry = Promise.resolve();
    await act(async () => {
      retry = result.current.retry();
    });
    await waitFor(() => expect(unanswered).toHaveLength(2));

    await unmount();
    expect(fakeFiles()).toEqual([copyOf("ada.pdf")]);
    await loseAnswer(unanswered[1]!, retry);

    expect(fakeFiles()).toEqual([]);
  });

  it.each([
    ["is backed out of", async () => ({ canceled: true as const, assets: null })],
    ["fails", async () => Promise.reject(new Error("no picker"))],
    ["is turned down", pickedOnIos("selfie.png")],
  ])("is let go of when another pick, still open as the screen goes, %s", async (_, outcome) => {
    const { result, unanswered, upload, unmount } = await startUpload();
    await loseAnswer(unanswered[0]!, upload);
    const close = pickerHeldOpen(picker, outcome);
    let another = Promise.resolve();
    await act(async () => {
      another = result.current.upload();
    });
    await unmount();
    expect(fakeFiles()).toEqual([copyOf("ada.pdf")]);

    await close();
    await another;

    expect(fakeFiles()).toEqual([]);
  });
});
