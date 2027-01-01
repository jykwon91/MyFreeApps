import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { formatLongDate } from "@mybookkeeper/api-client/utils/inquiryDateFormat";
import { Provider } from "react-redux";
import { LEASE_START_MESSAGES as START } from "../src/constants/leaseStart";
import LeaseDetailScreen from "../src/features/leases/LeaseDetailScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { aLease } from "../test-support/aLease";
import { holdAndCountWrites } from "../test-support/holdAndCountWrites";
import { pressAlertButton } from "../test-support/pressAlertButton";
import { lastRequest, roleKnown, startLeaseWritesServer } from "../test-support/leaseWritesServer";

jest.mock("expo-router", () => ({ useIsFocused: () => false, useFocusEffect: () => undefined, router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn(), dismissTo: jest.fn() } }));
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("expo-sharing", () => ({ shareAsync: jest.fn() }));
jest.mock("expo-local-authentication", () => ({ SecurityLevel: { NONE: 0 }, authenticateAsync: jest.fn(), getEnrolledLevelAsync: jest.fn() }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@react-native-community/datetimepicker", () => {
  const { View } = jest.requireActual("react-native");
  return { __esModule: true, default: View, DateTimePickerAndroid: { open: jest.fn() } };
});
jest.mock("react-native/Libraries/Modal/Modal", () => ({
  __esModule: true,
  default: ({ visible, children }: { visible: boolean; children: unknown }) => (visible ? children : null),
}));

const originalAdapter = api.defaults.adapter;
const SAVE = { name: START.save };
const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);

/** Save asks to confirm first, naming the date; this answers yes. */
async function saveAndConfirm(): Promise<void> {
  await fireEvent.press(screen.getByRole("button", SAVE));
  await pressAlertButton(alert, START.confirmSet);
}

const renderScreen = () =>
  render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <LeaseDetailScreen id="l1" />
      </ToastProvider>
    </Provider>,
  );

async function chooseStart(): Promise<void> {
  await fireEvent.press(await screen.findByRole("button", { name: /^Choose lease starts/ }));
  await fireEvent.press(screen.getByRole("button", { name: /^Done choosing lease starts/ }));
}

beforeEach(() => {
  session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
});

afterEach(() => {
  alert.mockClear();
  api.defaults.adapter = originalAdapter;
});

describe("the start date of a lease that has none", () => {
  it("says nothing when the lease has a start", async () => {
    startLeaseWritesServer({ lease: aLease({ starts_on: "2026-03-01" }) });
    await renderScreen();
    await screen.findByText("Dana Reed");
    expect(screen.queryByText(START.missingWarning)).toBeNull();
    expect(screen.queryByRole("button", SAVE)).toBeNull();
  });

  it("warns, and one choice and Save fills it in, once", async () => {
    const server = startLeaseWritesServer({ lease: aLease({ starts_on: null }) });
    await renderScreen();
    expect(await screen.findByText(START.missingWarning)).toBeTruthy();
    expect((await screen.findByRole("button", SAVE)).props.accessibilityState?.disabled).toBe(true);

    await chooseStart();
    await fireEvent.press(screen.getByRole("button", SAVE));

    // Nothing is sent until the date, which can't be changed afterwards, is confirmed.
    expect(lastRequest(server, "patch", "/signed-leases/l1")).toBeUndefined();
    const [title, body] = alert.mock.calls.at(-1) ?? [];
    expect(title).toBe(START.confirmTitle);
    expect(body).toMatch(/can't be changed afterwards/);
    await pressAlertButton(alert, START.confirmCancel);
    expect(lastRequest(server, "patch", "/signed-leases/l1")).toBeUndefined();
    expect(screen.getByText(START.missingWarning)).toBeTruthy();

    await saveAndConfirm();

    expect(await screen.findByText(START.saved)).toBeTruthy();
    const sent = JSON.parse(String(lastRequest(server, "patch", "/signed-leases/l1")?.data)) as { starts_on: string };
    expect(sent).toEqual({ starts_on: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    expect(body).toBe(START.confirmBody(formatLongDate(sent.starts_on)));
    await waitFor(() => expect(screen.queryByText(START.missingWarning)).toBeNull());
  });

  it("shows it's saving and saves once however many times it's tapped", async () => {
    startLeaseWritesServer({ lease: aLease({ starts_on: null }) });
    await renderScreen();
    await chooseStart();
    const held = holdAndCountWrites();
    await saveAndConfirm();
    const saving = await screen.findByRole("button", { name: START.saving });
    await fireEvent.press(saving);
    await fireEvent.press(saving);

    expect(held.attempts).toHaveLength(1);
    held.release();
    expect(await screen.findByText(START.saved)).toBeTruthy();
  });

  it("keeps the choice and says so when the server refuses it, then saves on the next try", async () => {
    const server = startLeaseWritesServer({ lease: aLease({ starts_on: null }) });
    server.failures.patch = { status: 422 };
    await renderScreen();
    await chooseStart();
    await saveAndConfirm();

    expect(await screen.findByText(/That start date didn't go through/)).toBeTruthy();
    expect(screen.getByText(START.missingWarning)).toBeTruthy();

    delete server.failures.patch;
    await saveAndConfirm();
    expect(await screen.findByText(START.saved)).toBeTruthy();
  });

  it("offers no start date on a draft, whose dates come from its values", async () => {
    startLeaseWritesServer({ lease: aLease({ starts_on: null, status: "draft" }) });
    await renderScreen();
    await screen.findByText("Dana Reed");
    expect(screen.queryByText(START.missingWarning)).toBeNull();
    expect(screen.queryByRole("button", SAVE)).toBeNull();
  });

  it("tells someone who can only read, and offers no way to set it", async () => {
    const server = startLeaseWritesServer({ role: "viewer", lease: aLease({ starts_on: null }) });
    await renderScreen();
    await roleKnown(server);
    expect(await screen.findByText(START.missingWarningViewer)).toBeTruthy();
    expect(screen.queryByText(START.missingWarning)).toBeNull();
    expect(screen.queryByRole("button", SAVE)).toBeNull();
  });
});
