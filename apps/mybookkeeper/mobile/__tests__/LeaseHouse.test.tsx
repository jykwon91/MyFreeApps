import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { signedLeasesApi } from "@mybookkeeper/api-client/store/signedLeasesApi";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Provider } from "react-redux";
import { LEASE_HOUSE_MESSAGES as HOUSE } from "../src/constants/leaseHouse";
import LeaseDetailScreen from "../src/features/leases/LeaseDetailScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { aLease } from "../test-support/aLease";
import { holdAndCountWrites } from "../test-support/holdAndCountWrites";
import { holdReads } from "../test-support/holdReads";
import { lastRequest, roleKnown, startLeaseWritesServer } from "../test-support/leaseWritesServer";
import { aProperty } from "../test-support/propertiesVendorsServer";

jest.mock("expo-router", () => ({ useIsFocused: () => false, useFocusEffect: () => undefined, router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn(), dismissTo: jest.fn() } }));
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("expo-sharing", () => ({ shareAsync: jest.fn() }));
jest.mock("expo-local-authentication", () => ({ SecurityLevel: { NONE: 0 }, authenticateAsync: jest.fn(), getEnrolledLevelAsync: jest.fn() }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("react-native/Libraries/Modal/Modal", () => ({
  __esModule: true,
  default: ({ visible, children }: { visible: boolean; children: unknown }) => (visible ? children : null),
}));

const originalAdapter = api.defaults.adapter;
const SAVE = { name: HOUSE.save };
const PICKER = { name: /^House,/ };

function Screen({ id }: { id: string }) {
  return (
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <LeaseDetailScreen id={id} />
      </ToastProvider>
    </Provider>
  );
}

const renderScreen = (id = "l1") => render(<Screen id={id} />);

async function chooseHouse(name: string): Promise<void> {
  await fireEvent.press(await screen.findByRole("button", PICKER));
  await fireEvent.press(await screen.findByText(name));
}

beforeEach(() => {
  session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

describe("the house on a lease", () => {
  it("shows the house the lease is under, with no warning", async () => {
    startLeaseWritesServer({ lease: aLease({ property_id: "h1" }) });
    await renderScreen();
    expect(await screen.findByRole("button", { name: /^House, Test House 1/ })).toBeTruthy();
    expect(screen.queryByText(HOUSE.missingWarning)).toBeNull();
    expect(screen.getByRole("button", SAVE).props.accessibilityState?.disabled).toBe(true);
  });

  it("says the new house covers rent from now on, not rent already filed", () => {
    expect(HOUSE.saved).toContain("from now on");
  });

  it("warns when the lease has no house, and one tap on a house and Save files its rent", async () => {
    const server = startLeaseWritesServer({ lease: aLease({ property_id: null }) });
    await renderScreen();
    expect(await screen.findByText(HOUSE.missingWarning)).toBeTruthy();
    expect((await screen.findByRole("button", SAVE)).props.accessibilityState?.disabled).toBe(true);

    await chooseHouse("Test House 2");
    await fireEvent.press(screen.getByRole("button", SAVE));

    expect(await screen.findByText(HOUSE.saved)).toBeTruthy();
    expect(JSON.parse(String(lastRequest(server, "patch", "/signed-leases/l1")?.data))).toEqual({ property_id: "h2" });
    await waitFor(() => expect(screen.queryByText(HOUSE.missingWarning)).toBeNull());
  });

  it("shows it's saving and saves once however many times it's tapped", async () => {
    startLeaseWritesServer({ lease: aLease({ property_id: "h1" }) });
    await renderScreen();
    await chooseHouse("Test House 2");
    const held = holdAndCountWrites();
    await fireEvent.press(screen.getByRole("button", SAVE));
    const saving = await screen.findByRole("button", { name: HOUSE.saving });
    await fireEvent.press(saving);
    await fireEvent.press(saving);

    expect(held.attempts).toHaveLength(1);
    expect(screen.getByRole("button", PICKER).props.accessibilityState?.disabled).toBe(true);
    held.release();
    expect(await screen.findByText(HOUSE.saved)).toBeTruthy();
  });

  it.each([
    [{ status: 404, detail: "Property not found" }, HOUSE.propertyNotFound],
    [{ status: 500 }, HOUSE.saveFailed],
    ["offline" as const, HOUSE.saveFailed],
  ])("says so when saving fails (%j), keeps the pick, and saves on the next try", async (failure, message) => {
    const server = startLeaseWritesServer({ lease: aLease({ property_id: null }) });
    server.failures.patch = failure;
    await renderScreen();
    await chooseHouse("Test House 1");
    await fireEvent.press(screen.getByRole("button", SAVE));

    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByRole("button", { name: /^House, Test House 1/ })).toBeTruthy();
    expect(screen.getByText(HOUSE.missingWarning)).toBeTruthy();

    delete server.failures.patch;
    await fireEvent.press(screen.getByRole("button", SAVE));
    expect(await screen.findByText(HOUSE.saved)).toBeTruthy();
  });

  it("lists a house no longer in use only while it is the lease's own", async () => {
    startLeaseWritesServer({
      lease: aLease({ property_id: "h1" }),
      houses: [aProperty({ id: "h1", name: "Test House 1", is_active: false }), aProperty({ id: "h2", name: "Test House 2" }), aProperty({ id: "h3", name: "Test House 3", is_active: false })],
    });
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", PICKER));

    expect(await screen.findByText("Test House 2")).toBeTruthy();
    expect(screen.getAllByText("Test House 1").length).toBeGreaterThan(0);
    expect(screen.queryByText("Test House 3")).toBeNull();
  });

  it("tells someone who can only read the house, and the warning, but offers no way to change it", async () => {
    const server = startLeaseWritesServer({ role: "viewer", lease: aLease({ property_id: null }) });
    await renderScreen();
    await roleKnown(server);
    expect(await screen.findByText(HOUSE.missingWarningViewer)).toBeTruthy();
    expect(screen.queryByText(HOUSE.missingWarning)).toBeNull();
    expect(screen.queryByRole("button", PICKER)).toBeNull();
    expect(screen.queryByRole("button", SAVE)).toBeNull();
  });

  it("shows a viewer the house's name", async () => {
    const server = startLeaseWritesServer({ role: "viewer", lease: aLease({ property_id: "h2" }) });
    await renderScreen();
    await roleKnown(server);
    expect(await screen.findByText("Test House 2")).toBeTruthy();
    expect(screen.queryByRole("button", SAVE)).toBeNull();
  });

  it("says so to someone who can only read when the lease's house isn't in their list", async () => {
    const server = startLeaseWritesServer({ role: "viewer", lease: aLease({ property_id: "gone" }) });
    await renderScreen();
    await roleKnown(server);
    expect(await screen.findByText(HOUSE.unknownHouse)).toBeTruthy();
  });

  it("follows the lease when its house changes elsewhere, until I pick one myself", async () => {
    const server = startLeaseWritesServer({ lease: aLease({ property_id: "h1" }) });
    await renderScreen();
    await screen.findByRole("button", { name: /^House, Test House 1/ });

    server.lease = aLease({ property_id: "h2" });
    await act(async () => {
      store.dispatch(signedLeasesApi.util.invalidateTags([{ type: "SignedLease", id: "l1" }]));
    });

    expect(await screen.findByRole("button", { name: /^House, Test House 2/ })).toBeTruthy();
    expect(screen.getByRole("button", SAVE).props.accessibilityState?.disabled).toBe(true);
  });

  it("doesn't pass off a failed houses load as having none, and tries again", async () => {
    const server = startLeaseWritesServer({ lease: aLease({ property_id: "h1" }) });
    server.failures.properties = { status: 500 };
    await renderScreen();
    expect(await screen.findByText(HOUSE.loadFailed)).toBeTruthy();
    expect(screen.queryByText(HOUSE.noHouses)).toBeNull();

    delete server.failures.properties;
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: /^House, Test House 1/ })).toBeTruthy();
  });

  it("says so when there are no houses to pick", async () => {
    startLeaseWritesServer({ lease: aLease({ property_id: null }), houses: [] });
    await renderScreen();
    expect(await screen.findByText(HOUSE.noHouses)).toBeTruthy();
  });

  it("keeps a place for the house while the lease loads", async () => {
    startLeaseWritesServer();
    holdReads();
    await renderScreen();
    expect(await screen.findByTestId("lease-skeleton-house")).toBeTruthy();
  });

  it("starts the next lease's house from that lease, not from what I picked on the last", async () => {
    const server = startLeaseWritesServer({ lease: aLease({ id: "l1", property_id: null }) });
    const view = await renderScreen();
    await screen.findByRole("button", PICKER);
    // Both leases are loaded once, so moving between them shows the saved copy at once and never passes through a skeleton.
    server.lease = aLease({ id: "l2", property_id: null });
    await view.rerender(<Screen id="l2" />);
    await screen.findByRole("button", PICKER);
    server.lease = aLease({ id: "l1", property_id: null });
    await view.rerender(<Screen id="l1" />);
    await chooseHouse("Test House 2");
    expect(screen.getByRole("button", SAVE).props.accessibilityState?.disabled).toBe(false);

    server.lease = aLease({ id: "l2", property_id: null });
    await view.rerender(<Screen id="l2" />);

    expect(screen.getByRole("button", PICKER).props.accessibilityLabel).toContain(HOUSE.choose);
    expect(screen.getByRole("button", SAVE).props.accessibilityState?.disabled).toBe(true);
  });
});
