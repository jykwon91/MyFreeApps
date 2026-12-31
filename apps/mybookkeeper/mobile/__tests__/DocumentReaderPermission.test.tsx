import "@platform/mobile/test-support/reactNativeFormData";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { POLICY_READER_MESSAGES } from "../src/constants/insuranceForm";
import { MORTGAGE_STATEMENT_MESSAGES } from "../src/constants/mortgageForm";
import { UTILITY_PLAN_READER_MESSAGES } from "../src/constants/utilityPlanForm";
import DocumentReader from "../src/features/documentReader/DocumentReader";
import type { DocumentReaders } from "../src/types/DocumentReaders";
import { File, resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import * as ImagePicker from "expo-image-picker";
import { permitAi } from "../test-support/permitAi";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn(), launchCameraAsync: jest.fn(), requestCameraPermissionsAsync: jest.fn() }));
jest.mock("expo-image-manipulator", () => ({ SaveFormat: { JPEG: "jpeg" }, ImageManipulator: { manipulate: jest.fn() } }));
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("react-native/Libraries/Modal/Modal", () => ({
  __esModule: true,
  default: ({ visible, children }: { visible: boolean; children: unknown }) => (visible ? children : null),
}));
jest.mock("../src/features/documentReader/DocumentLibrarySheet", () => ({
  __esModule: true,
  default: ({ isOpen }: { isOpen: boolean }) => {
    const { Text } = jest.requireActual("react-native");
    return isOpen ? <Text>The document list</Text> : null;
  },
}));

const CHOOSE_FILE = "Choose a file";
const READERS = [
  ["a mortgage statement", MORTGAGE_STATEMENT_MESSAGES],
  ["an insurance policy", POLICY_READER_MESSAGES],
  ["a utility bill", UTILITY_PLAN_READER_MESSAGES],
] as const;

function readers(fromFile: jest.Mock): DocumentReaders<string> {
  return { fromFile, fromLibrary: jest.fn() };
}

async function show(messages: (typeof READERS)[number][1], fromFile: jest.Mock) {
  await render(
    <ToastProvider bottomOffset={0}>
      <DocumentReader isDisabled={false} messages={messages} onRead={jest.fn()} photoName="photo.jpg" readers={readers(fromFile)} />
    </ToastProvider>,
  );
}

beforeEach(() => {
  resetFakeFiles();
  jest.clearAllMocks();
  permitAi();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe.each(READERS)("reading %s without Claude's permission", (_name, messages) => {
  it("opens the permission screen instead of the file picker and sends nothing", async () => {
    permitAi().mockReturnValue(false);
    const fromFile = jest.fn();
    await show(messages, fromFile);
    await fireEvent.press(screen.getByRole("button", { name: CHOOSE_FILE }));
    expect(router.push).toHaveBeenCalledWith("/ai-permission");
    expect(DocumentPicker.getDocumentAsync).not.toHaveBeenCalled();
    expect(fromFile).not.toHaveBeenCalled();
  });

  it("opens the permission screen instead of the camera and the photo library", async () => {
    permitAi().mockReturnValue(false);
    await show(messages, jest.fn());
    await fireEvent.press(screen.getByRole("button", { name: messages.takePhoto }));
    await fireEvent.press(screen.getByRole("button", { name: "Photo library" }));
    expect(router.push).toHaveBeenCalledTimes(2);
    expect(ImagePicker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
    expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
    expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
  });

  it("opens the permission screen instead of the document list", async () => {
    permitAi().mockReturnValue(false);
    await show(messages, jest.fn());
    await fireEvent.press(screen.getByRole("button", { name: messages.fromLibrary }));
    expect(router.push).toHaveBeenCalledWith("/ai-permission");
    expect(screen.queryByText("The document list")).toBeNull();
  });

  it("reads the picked file once it's allowed", async () => {
    const source = new File("cache:/DocumentPicker/bill.pdf");
    source.writeSync("pdf");
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({ canceled: false, assets: [{ uri: source.uri, name: "bill.pdf", mimeType: "application/pdf" }] } as DocumentPicker.DocumentPickerResult);
    const fromFile = jest.fn().mockResolvedValue("draft");
    await show(messages, fromFile);
    await fireEvent.press(screen.getByRole("button", { name: CHOOSE_FILE }));
    expect(await screen.findByText(messages.readDone("bill.pdf"))).toBeTruthy();
    expect(fromFile).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
  });
});
