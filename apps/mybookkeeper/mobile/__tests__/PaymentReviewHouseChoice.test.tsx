import { attributionApi } from "@mybookkeeper/api-client/store/attributionApi";
import type { AttributionReviewItem } from "@mybookkeeper/api-client/types/attribution/attribution-review-item";
import type { AttributionReviewQueueResponse } from "@mybookkeeper/api-client/types/attribution/attribution-review-queue-response";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { AxiosAdapter, AxiosRequestConfig } from "axios";
import type { ReactNode } from "react";
import { Provider } from "react-redux";
import { PAYMENT_REVIEW_MESSAGES as MESSAGES } from "../src/constants/paymentReview";
import { confirmHouseActionLabel, rowLabel, suggestionLine } from "../src/features/paymentReview/paymentReviewDisplay";
import PaymentReviewScreen from "../src/features/paymentReview/PaymentReviewScreen";
import { useCanWrite } from "../src/features/workspace/useCanWrite";
import { store } from "../src/lib/store";

jest.mock("expo-router", () => ({ useIsFocused: () => false, useFocusEffect: () => undefined, router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock("../src/features/workspace/useCanWrite", () => ({ useCanWrite: jest.fn() }));

const QUEUE_URL = "/transactions/attribution-review-queue";
const SERVER_REASON = "That house does not hold a lease on the payment date";
const originalAdapter = api.defaults.adapter;

function aRent(overrides: Partial<AttributionReviewItem> = {}): AttributionReviewItem {
  return {
    id: "r1",
    transaction_id: "tx1",
    proposed_applicant_id: "a1",
    proposed_property_id: null,
    confidence: "fuzzy",
    status: "pending",
    created_at: "2026-03-03T12:00:00Z",
    resolved_at: null,
    transaction: {
      id: "tx1",
      transaction_date: "2026-03-03",
      amount: "1200.00",
      vendor: "Zelle",
      payer_name: "Jane S.",
      description: "March rent",
      property_id: null,
      channel: null,
    },
    proposed_applicant: { id: "a1", legal_name: "Jane Smith" },
    proposed_property: null,
    house_choices: [],
    ...overrides,
  };
}

function aConflict(): AttributionReviewItem {
  return aRent({
    house_choices: [
      { id: "p1", name: "Oak Cottage" },
      { id: "p2", name: "Sunset Villa" },
    ],
  });
}

interface Server {
  queue: AttributionReviewQueueResponse;
  sent: { url: string; body: unknown }[];
  refusal?: { status: number; detail: string };
}

function serve(items: AttributionReviewItem[]): Server {
  const server: Server = { queue: { items, total: items.length, pending_count: items.length }, sent: [] };
  const adapter: AxiosAdapter = async (config: AxiosRequestConfig & { url?: string }) => {
    const url = config.url ?? "";
    const respond = (status: number, data: unknown) => {
      const response = { data, status, statusText: "", headers: {}, config } as never;
      if (status >= 400) throw Object.assign(new Error("refused"), { isAxiosError: true, response, config });
      return response;
    };
    if (url === QUEUE_URL) return respond(200, server.queue);
    if (url.startsWith(`${QUEUE_URL}/`)) {
      server.sent.push({ url, body: JSON.parse(String(config.data)) });
      if (server.refusal) return respond(server.refusal.status, { detail: server.refusal.detail });
      server.queue = { items: [], total: 0, pending_count: 0 };
      return respond(200, { ok: true, transaction_id: "tx1" });
    }
    if (url === "/personal-transfer-senders") return respond(200, []);
    return respond(200, {});
  };
  api.defaults.adapter = adapter;
  return server;
}

function Screen({ children }: { children: ReactNode }) {
  return (
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>{children}</ToastProvider>
    </Provider>
  );
}

async function showScreen() {
  await render(<PaymentReviewScreen />, { wrapper: Screen });
  await act(async () => {
    await store.dispatch(attributionApi.endpoints.getAttributionReviewQueue.initiate(undefined, { forceRefetch: true }));
  });
  await waitFor(() => expect(screen.queryByTestId("payment-review-skeleton")).toBeNull());
}

beforeEach(() => {
  store.dispatch(baseApi.util.resetApiState());
  jest.mocked(useCanWrite).mockReturnValue(true);
});

afterAll(() => {
  api.defaults.adapter = originalAdapter;
});

describe("the conflict line counts the houses", () => {
  it("says 3 for three houses", () => {
    const item = aRent({ house_choices: [...aConflict().house_choices, { id: "p3", name: "Pine Lodge" }] });
    expect(suggestionLine(item)).toBe("Jane Smith has leases at 3 houses on this date.");
  });
});

describe("a payment from a tenant whose lease ran out", () => {
  it("shows the row with the reason on screen", async () => {
    serve([aRent({ lapsed_tenancy_ended_on: "2025-06-30" })]);
    await showScreen();

    expect(
      screen.getByText("Jane Smith's lease ended June 30, 2025 and the tenancy is still open: confirm, or record a renewal or end the tenancy to stop these."),
    ).toBeTruthy();
  });

  it("starts the reason with a capital when the tenant has no name", async () => {
    serve([aRent({ lapsed_tenancy_ended_on: "2025-06-30", proposed_applicant: { id: "a1", legal_name: null } })]);
    await showScreen();

    expect(screen.getByText(/^This tenant's lease ended June 30, 2025/)).toBeTruthy();
  });
});

describe("a tenant with leases at two houses on the payment date", () => {
  it("names the conflict, offers each house with none chosen, and keeps the other actions", async () => {
    serve([aConflict()]);
    await showScreen();

    expect(screen.getByText("Jane Smith has leases at 2 houses on this date.")).toBeTruthy();
    expect(screen.getByLabelText("Oak Cottage").props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.getByLabelText("Sunset Villa").props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.queryByText("Yes, it's Jane Smith")).toBeNull();
    expect(screen.getByText(MESSAGES.someoneElse)).toBeTruthy();
    expect(screen.getByText(MESSAGES.skip)).toBeTruthy();
    expect(rowLabel(aConflict())).toContain("Choose between Oak Cottage and Sunset Villa.");
  });

  it("keeps confirm disabled until a house is chosen", async () => {
    const server = serve([aConflict()]);
    await showScreen();
    const confirm = () => screen.getByLabelText(confirmHouseActionLabel(aConflict()));

    expect(confirm().props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(confirm());
    expect(server.sent).toEqual([]);

    await fireEvent.press(screen.getByLabelText("Oak Cottage"));
    expect(confirm().props.accessibilityState).toMatchObject({ disabled: false });
  });

  it("sends the tenant and the chosen house together, then says where it went", async () => {
    const server = serve([aConflict()]);
    await showScreen();

    await fireEvent.press(screen.getByLabelText("Oak Cottage"));
    await fireEvent.press(screen.getByLabelText(confirmHouseActionLabel(aConflict())));

    expect(await screen.findByText(MESSAGES.noneHeading)).toBeTruthy();
    expect(server.sent).toEqual([{ url: `${QUEUE_URL}/r1/confirm`, body: { applicant_id: "a1", property_id: "p1" } }]);
    expect(screen.getByText("Linked to Jane Smith at Oak Cottage.")).toBeTruthy();
  });

  it("shows the server's own reason when the house holds no lease on that date", async () => {
    const server = serve([aConflict()]);
    server.refusal = { status: 422, detail: SERVER_REASON };
    await showScreen();

    await fireEvent.press(screen.getByLabelText("Sunset Villa"));
    await fireEvent.press(screen.getByLabelText(confirmHouseActionLabel(aConflict())));

    expect(await screen.findByText(SERVER_REASON)).toBeTruthy();
    expect(screen.getByText("Jane Smith has leases at 2 houses on this date.")).toBeTruthy();
  });
});

describe("a rent row without a conflict", () => {
  it("still offers the one-tap confirm and no house choice", async () => {
    const server = serve([aRent()]);
    await showScreen();

    expect(screen.getByText("Looks like Jane Smith.")).toBeTruthy();
    expect(screen.queryByText(MESSAGES.whichHouse)).toBeNull();
    await fireEvent.press(screen.getByText("Yes, it's Jane Smith"));

    expect(await screen.findByText(MESSAGES.noneHeading)).toBeTruthy();
    expect(server.sent).toEqual([{ url: `${QUEUE_URL}/r1/confirm`, body: { applicant_id: "a1", property_id: null } }]);
  });

  it("ignores one house in the list: a choice needs two", async () => {
    serve([aRent({ house_choices: [{ id: "p1", name: "Oak Cottage" }] })]);
    await showScreen();

    expect(screen.getByText("Yes, it's Jane Smith")).toBeTruthy();
    expect(screen.queryByText(MESSAGES.whichHouse)).toBeNull();
  });
});
