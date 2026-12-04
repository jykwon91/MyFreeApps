import "@platform/mobile/test-support/reactNativeFormData";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { alertButton } from "@platform/mobile/test-support/alertButton";
import { fakeFiles, resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { pickedOnIos } from "@platform/mobile/test-support/pickedOnIos";
import { storeSession } from "@platform/mobile/test-support/storedSession";
import type { FakeReply } from "@platform/mobile/test-support/types/FakeReply";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import { Alert } from "react-native";
import { Provider } from "react-redux";
import { DOCUMENT_MESSAGES as DOCUMENTS } from "../src/constants/documents";
import { RESUME_MESSAGES as RESUME } from "../src/constants/resume";
import DocumentsScreen from "../src/features/documents/DocumentsScreen";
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
