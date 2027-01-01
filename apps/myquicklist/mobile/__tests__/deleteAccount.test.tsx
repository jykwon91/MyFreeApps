import { SessionProvider, type MobileSession } from "@platform/mobile";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { newEntryRow } from "@myquicklist/api-client/utils/entryOutbox";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import DeleteAccountRoute from "../app/(app)/delete-account";
import MoreScreen from "../src/features/more/MoreScreen";
import { TEST_IDS } from "../src/constants/testIds";
import { memoryOutboxRows, memoryOutboxStore } from "@platform/core/__tests__/support/memoryOutboxStore";
import { MOCK_ROUTER } from "./support/mockRouter";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("expo-router", () => ({ ...jest.requireActual("./support/mockRouter").MOCK_ROUTER, Stack: { Screen: () => null } }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);

const ALICE = "a@example.com";
const SIGNED_IN = { status: "signedIn", email: ALICE, sessionId: "s" };
const order: string[] = [];
const accountDeleted = jest.fn((certainty: string) => order.push(`signed out ${certainty}`));
let state: unknown = SIGNED_IN;
const SESSION = { start: async () => {}, accountDeleted, getState: () => state, subscribe: () => () => {} } as unknown as MobileSession;
const DELETE = { name: "Delete my account forever" };

function note(clientId: string) {
  return { ...newEntryRow(ALICE, clientId, clientId, "2026-01-01T00:00:00Z"), created_at: "2026-01-01T00:00:01Z" };
}

function seeded(count: number) {
  const data = memoryOutboxRows();
  for (let i = 1; i <= count; i++) data.rows.set(`c${i}`, { ...note(`c${i}`), id: i });
  return data;
}

function routes(deleteReply: () => { status: number; data?: unknown }) {
  return serve({
    "GET /auth/totp/status": () => ({ status: 200, data: { enabled: false } }),
    "DELETE /users/me": deleteReply,
  });
}

async function openScreen(store: OutboxStore, openStore?: () => Promise<OutboxStore>) {
  await renderScreen(
    <SessionProvider session={SESSION}>
      <DeleteAccountRoute />
    </SessionProvider>,
    store,
    openStore,
  );
  await waitFor(() => expect(screen.queryByTestId("two-factor-skeleton")).toBeNull());
}

async function submit(password = "pw") {
  await fireEvent.changeText(screen.getByTestId("delete-account-email"), ALICE);
  await fireEvent.changeText(screen.getByTestId("delete-account-password"), password);
  await fireEvent.press(screen.getByTestId("delete-account-submit"));
}

beforeEach(() => {
  order.length = 0;
  state = SIGNED_IN;
  jest.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
});

describe("More", () => {
  it("shows who is signed in and opens Delete account", async () => {
    await renderScreen(
      <SessionProvider session={SESSION}>
        <MoreScreen />
      </SessionProvider>,
    );
    expect(screen.getByText("Account")).toBeTruthy();
    expect(screen.getByTestId(TEST_IDS.exportData)).toBeTruthy();
    const row = screen.getByTestId(TEST_IDS.deleteAccount);
    expect(row.props.accessibilityHint).toBe("Opens a screen to permanently delete your account");
    await fireEvent.press(row);
    expect(MOCK_ROUTER.router.push).toHaveBeenCalledWith("/delete-account");
  });
});

describe("the development API host line", () => {
  const dev = globalThis as unknown as { __DEV__: boolean };
  const wasDev = dev.__DEV__;
  afterEach(() => {
    dev.__DEV__ = wasDev;
  });

  it("shows the host this build talks to in a development build", async () => {
    dev.__DEV__ = true;
    await renderScreen(
      <SessionProvider session={SESSION}>
        <MoreScreen />
      </SessionProvider>,
    );
    expect(screen.getByTestId(TEST_IDS.devApiHost).props.children).toBe("API host: myquicklist.myfreeapps.org");
  });

  it("is not rendered in a release build", async () => {
    dev.__DEV__ = false;
    await renderScreen(
      <SessionProvider session={SESSION}>
        <MoreScreen />
      </SessionProvider>,
    );
    expect(screen.queryByTestId(TEST_IDS.devApiHost)).toBeNull();
  });
});

describe("the Delete account screen", () => {
  it("says how many notes on the phone will be lost", async () => {
    await openScreen(memoryOutboxStore(seeded(2)));
    expect(await screen.findByText(/2 notes on this phone haven't synced and will be lost\./)).toBeTruthy();
  });

  it("says the notes couldn't be checked when the phone's store won't open", async () => {
    await openScreen(memoryOutboxStore(), () => Promise.reject(new Error("can't open")));
    expect(await screen.findByText(/Notes on this phone couldn't be checked/)).toBeTruthy();
  });

  it("clears the phone's notes before it signs out", async () => {
    const data = seeded(2);
    const store = memoryOutboxStore(data);
    routes(() => ({ status: 204 }));
    await openScreen({ ...store, clearAccount: async (id) => { order.push("clear"); await store.clearAccount(id); } });
    await submit();
    await waitFor(() => expect(accountDeleted).toHaveBeenCalledWith("confirmed"));
    expect(order).toEqual(["clear", "signed out confirmed"]);
    expect(data.rows.size).toBe(0);
  });

  it("signs out anyway when the notes can't be cleared", async () => {
    routes(() => ({ status: 204 }));
    await openScreen({ ...memoryOutboxStore(seeded(1)), clearAccount: () => Promise.reject(new Error("disk I/O")) });
    await submit();
    await waitFor(() => expect(accountDeleted).toHaveBeenCalledWith("confirmed"));
  });

  it.each([
    ["a wrong password", { status: 400, data: { detail: "Incorrect password" } }],
    ["too many attempts", { status: 429 }],
  ])("keeps the notes and the session after %s", async (_name, reply) => {
    const data = seeded(1);
    routes(() => reply);
    await openScreen(memoryOutboxStore(data));
    await submit("wrong");
    await waitFor(() => expect(screen.getByRole("button", DELETE)).toBeTruthy());
    expect(data.rows.size).toBe(1);
    expect(accountDeleted).not.toHaveBeenCalled();
  });

  it("keeps the notes when the answer was lost but the session still works", async () => {
    const data = seeded(1);
    routes(() => ({ status: 500 }));
    await openScreen(memoryOutboxStore(data));
    await submit();
    expect(await screen.findByText(/couldn't confirm whether your account was deleted/)).toBeTruthy();
    expect(data.rows.size).toBe(1);
    expect(accountDeleted).not.toHaveBeenCalled();
  });

  it("keeps the notes, and signs out unconfirmed, when the answer was lost and the session ended: the account may be alive", async () => {
    const data = seeded(1);
    routes(() => {
      state = { status: "signedOut", endedByServer: true, lastEmail: ALICE };
      return { status: 401 };
    });
    await openScreen(memoryOutboxStore(data));
    await submit();
    await waitFor(() => expect(accountDeleted).toHaveBeenCalledWith("unconfirmed"));
    expect(data.rows.size).toBe(1);
  });

  it("says it's offline and keeps Delete off", async () => {
    routes(() => ({ status: 204 }));
    jest.mocked(NetInfo.addEventListener).mockImplementation((listener) => {
      listener({ isConnected: false } as NetInfoState);
      return () => {};
    });
    await openScreen(memoryOutboxStore());
    await fireEvent.changeText(screen.getByTestId("delete-account-email"), ALICE);
    await fireEvent.changeText(screen.getByTestId("delete-account-password"), "pw");
    await waitFor(() => expect(screen.getByText(/You're offline\. Connect/)).toBeTruthy());
    expect(screen.getByTestId("delete-account-submit").props.accessibilityState.disabled).toBe(true);
  });
});
