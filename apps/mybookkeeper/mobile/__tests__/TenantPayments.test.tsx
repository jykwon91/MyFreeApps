import { transactionsApi } from "@mybookkeeper/api-client/store/transactionsApi";
import type { RentLedgerResponse } from "@mybookkeeper/api-client/types/rent/rent-ledger-response";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { SHOWING_LAST_LOADED_MESSAGE, ToastProvider } from "@platform/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { AxiosAdapter, AxiosRequestConfig } from "axios";
import { router } from "expo-router";
import { Provider } from "react-redux";
import { RENT_MESSAGES } from "../src/constants/rent";
import { keepOverpayment, RENT_MANAGE_MESSAGES } from "../src/constants/rentManage";
import TenantPayments from "../src/features/applicants/TenantPayments";
import { tenantPaymentTotals } from "@mybookkeeper/api-client/utils/tenantPaymentTotals";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { aRentLedger, aRentPayment, aRentSchedule } from "../test-support/aRentLedger";
import { aTransaction } from "../test-support/transactionsServer";
import { withTransactionListQuery } from "../test-support/withTransactionListQuery";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("expo-local-authentication", () => ({ SecurityLevel: { NONE: 0 }, authenticateAsync: jest.fn(), getEnrolledLevelAsync: jest.fn() }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;

function aPayment(overrides: Partial<Transaction> = {}): Transaction {
  return aTransaction({ id: "t1", transaction_type: "income", category: "rental_revenue", amount: "1200.00", status: "approved", payer_name: "Dana Reed", vendor: null, transaction_date: "2026-03-01", ...overrides });
}

function startServer(payments: Transaction[] | "offline", ledger: RentLedgerResponse | "offline" = aRentLedger()) {
  const server = { payments, ledger, requests: [] as AxiosRequestConfig[], writes: [] as { method: string; url: string }[], bodies: [] as unknown[], writeAnswer: 204 };
  const adapter: AxiosAdapter = async (config) => {
    const method = (config.method ?? "get").toUpperCase();
    if (method !== "GET") {
      server.writes.push({ method, url: config.url ?? "" });
      server.bodies.push(typeof config.data === "string" ? JSON.parse(config.data) : config.data);
      if (server.writeAnswer >= 400) {
        return Promise.reject(Object.assign(new Error("HTTP"), { config, response: { data: { detail: "no" }, status: server.writeAnswer, statusText: "", headers: {}, config } }));
      }
      return { data: null, status: server.writeAnswer, statusText: "", headers: {}, config } as never;
    }
    if (config.url?.startsWith("/rent-ledger/")) {
      if (server.ledger === "offline") return Promise.reject(Object.assign(new Error("Network Error"), { config }));
      return { data: server.ledger, status: 200, statusText: "", headers: {}, config } as never;
    }
    server.requests.push(withTransactionListQuery(config));
    if (server.payments === "offline") return Promise.reject(Object.assign(new Error("Network Error"), { config }));
    return { data: server.payments, status: 200, statusText: "", headers: {}, config } as never;
  };
  api.defaults.adapter = adapter;
  return server;
}

async function renderSection(canWrite = true) {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <TenantPayments applicantId="a1" canWrite={canWrite} name="Dana Reed" />
      </ToastProvider>
    </Provider>,
  );
}

beforeEach(async () => {
  jest.clearAllMocks();
  await session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

describe("a tenant's payments", () => {
  it("asks for this tenant's money in", async () => {
    const server = startServer([aPayment()]);
    await renderSection();
    await screen.findByText("Dana Reed");

    expect(server.requests[0].url).toBe("/transactions");
    expect(server.requests[0].params).toMatchObject({ applicant_id: "a1", transaction_type: "income" });
  });

  it("shows who paid, how much and when, and opens the transaction", async () => {
    startServer([aPayment()]);
    await renderSection();

    expect(await screen.findByText("+$1,200.00")).toBeTruthy();
    expect(screen.getByText(/^Mar 1/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: /^Dana Reed, Rental Revenue/ }));
    expect(router.push).toHaveBeenCalledWith("/transactions/t1");
  });

  it("names the payment when the payer's unknown", async () => {
    startServer([aPayment({ payer_name: null, vendor: "Zelle" }), aPayment({ id: "t2", payer_name: null, vendor: null })]);
    await renderSection();

    expect(await screen.findByText("Zelle")).toBeTruthy();
    expect(screen.getByText("Payment")).toBeTruthy();
  });

  it("calls out deposits inside the total", async () => {
    startServer([aPayment(), aPayment({ id: "t2", category: "security_deposit", amount: "500.00" })]);
    await renderSection();

    expect(await screen.findByText("Total received: $1,700.00")).toBeTruthy();
    expect(screen.getByText("Includes $500.00 in deposits.")).toBeTruthy();
  });

  it("doesn't mention deposits when there are none", async () => {
    startServer([aPayment()]);
    await renderSection();
    await screen.findByText("Total received: $1,200.00");

    expect(screen.queryByText(/in deposits/)).toBeNull();
  });

  it("marks a payment still in review and leaves it out of the total", async () => {
    startServer([aPayment(), aPayment({ id: "t2", status: "needs_review", amount: "99.00" })]);
    await renderSection();

    expect(await screen.findByText("Total received: $1,200.00")).toBeTruthy();
    expect(screen.getByText("Needs review")).toBeTruthy();
  });

  it("shows the newest six, then all of them on request, then fewer again", async () => {
    startServer(Array.from({ length: 8 }, (_, index) => aPayment({ id: `t${index}`, payer_name: `Payer ${index}` })));
    await renderSection();
    await screen.findByText("Payer 5");

    expect(screen.queryByText("Payer 6")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Show all 8 payments", expanded: false }));
    expect(screen.getByText("Payer 7")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Show fewer", expanded: true }));
    expect(screen.queryByText("Payer 6")).toBeNull();
  });

  it("offers no control when everything already shows", async () => {
    startServer(Array.from({ length: 6 }, (_, index) => aPayment({ id: `t${index}` })));
    await renderSection();
    await screen.findByText("Total received: $7,200.00");

    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
  });

  it("says so when there aren't any", async () => {
    startServer([]);
    await renderSection();

    expect(await screen.findByText("No payments from Dana Reed yet.")).toBeTruthy();
  });

  it("keeps what it had when a reload fails, and says so", async () => {
    const server = startServer([aPayment()]);
    await renderSection();
    await screen.findByText("Total received: $1,200.00");

    server.payments = "offline";
    await act(async () => {
      store.dispatch(transactionsApi.util.invalidateTags([{ type: "Transaction", id: "LIST" }]));
    });

    expect(await screen.findByText(SHOWING_LAST_LOADED_MESSAGE)).toBeTruthy();
    expect(screen.getByText("Total received: $1,200.00")).toBeTruthy();
  });

  it("doesn't read a failed load as no payments, and can try again", async () => {
    const server = startServer("offline");
    await renderSection();

    expect(await screen.findByText("I couldn't load their payments.")).toBeTruthy();
    expect(screen.queryByText(/No payments/)).toBeNull();

    server.payments = [aPayment()];
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Total received: $1,200.00")).toBeTruthy();
  });
});

/** The $680 that paid a prorated October and spilled $21.94 into November. */
/** The $680 payment that spills $21.94 past a prorated October: not kept, kept, or kept and since edited to
 *  $700 (so $41.94 is offered again). */
function spillingLedger(state: "none" | "applied" | "outdated"): RentLedgerResponse {
  const kept = state === "applied";
  return aRentLedger({
    schedules: [aRentSchedule()],
    payments: [
      aRentPayment({
        transaction_id: "t1",
        amount: state === "outdated" ? "700.00" : "680.00",
        applied_to: kept ? ["Oct 15 – Oct 31, 2026"] : ["Oct 15 – Oct 31, 2026", "November 2026"],
        keeps_overpayment: state !== "none",
        overpaid: kept ? "21.94" : "0.00",
        keep_choice_outdated: state === "outdated",
        keepable_overpayment: { none: "21.94", applied: "0.00", outdated: "41.94" }[state],
      }),
    ],
  });
}

const KEEP_BUTTON = /^Keep \$[\d.,]+ (as overpayment|again), the/;
const COUNT_BUTTON = new RegExp(`^${RENT_MANAGE_MESSAGES.countTowardLaterRent}, the`);

describe("keeping a payment's extra", () => {
  it("keeps the amount offered on the period it landed on, and says so", async () => {
    const server = startServer([aPayment({ amount: "680.00" })], spillingLedger("none"));
    await renderSection();

    await fireEvent.press(await screen.findByRole("button", { name: `${keepOverpayment("$21.94")}, the $680.00 payment on March 4, 2026` }));

    expect(server.writes).toEqual([{ method: "POST", url: "/rent-ledger/payments/t1/keep-overpayment" }]);
    expect(server.bodies).toEqual([{ as_of: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), kept_amount: "21.94" }]);
    expect(await screen.findByText(RENT_MANAGE_MESSAGES.overpaymentKept)).toBeTruthy();
  });

  it("names a kept overpayment and counts it toward later rent on request", async () => {
    const server = startServer([aPayment({ amount: "680.00" })], spillingLedger("applied"));
    await renderSection();

    expect(await screen.findByText("Applied to Oct 15 – Oct 31, 2026 · $21.94 kept as overpayment")).toBeTruthy();
    expect(screen.queryByRole("button", { name: KEEP_BUTTON })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: COUNT_BUTTON }));

    expect(server.writes).toEqual([{ method: "DELETE", url: "/rent-ledger/payments/t1/keep-overpayment" }]);
    expect(await screen.findByText(RENT_MANAGE_MESSAGES.overpaymentCounted)).toBeTruthy();
  });

  it("shows a choice on hold after the payment changed, with keep again and undo", async () => {
    const server = startServer([aPayment({ amount: "700.00" })], spillingLedger("outdated"));
    await renderSection();

    expect(await screen.findByText("Applied to Oct 15 – Oct 31, 2026 and November 2026 · Kept overpayment on hold: this payment's amount changed")).toBeTruthy();
    expect(screen.getByRole("button", { name: COUNT_BUTTON })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Keep $41.94 again, the $700.00 payment on March 4, 2026" }));

    expect(server.bodies).toEqual([{ as_of: expect.any(String), kept_amount: "41.94" }]);
  });

  it("still offers undo for a choice on hold with nothing left to keep", async () => {
    const ledger = spillingLedger("outdated");
    ledger.payments[0] = { ...ledger.payments[0], keepable_overpayment: "0.00" };
    startServer([aPayment({ amount: "700.00" })], ledger);
    await renderSection();

    expect(await screen.findByRole("button", { name: COUNT_BUTTON })).toBeTruthy();
    expect(screen.queryByRole("button", { name: KEEP_BUTTON })).toBeNull();
  });

  it("says the extra changed when the server refuses the amount", async () => {
    const server = startServer([aPayment({ amount: "680.00" })], spillingLedger("none"));
    server.writeAnswer = 409;
    await renderSection();

    await fireEvent.press(await screen.findByRole("button", { name: KEEP_BUTTON }));

    expect(await screen.findByText(RENT_MANAGE_MESSAGES.overpaymentChanged)).toBeTruthy();
  });

  it("shows the payment's new amount and total after a refusal, without a pull to refresh", async () => {
    const server = startServer([aPayment({ amount: "680.00" })], spillingLedger("none"));
    server.writeAnswer = 409;
    await renderSection();
    await screen.findByText("Total received: $680.00");
    // Edited to $700 elsewhere since this screen loaded: the server refuses the stale $21.94.
    server.payments = [aPayment({ amount: "700.00" })];
    const ledger = spillingLedger("none");
    ledger.payments[0] = { ...ledger.payments[0], amount: "700.00", keepable_overpayment: "41.94" };
    server.ledger = ledger;

    await fireEvent.press(screen.getByRole("button", { name: KEEP_BUTTON }));

    expect(await screen.findByText("Total received: $700.00")).toBeTruthy();
    expect(screen.getByRole("button", { name: `${keepOverpayment("$41.94")}, the $700.00 payment on March 4, 2026` })).toBeTruthy();
  });

  it("says so when the change fails", async () => {
    const server = startServer([aPayment({ amount: "680.00" })], spillingLedger("none"));
    server.writeAnswer = 500;
    await renderSection();

    await fireEvent.press(await screen.findByRole("button", { name: KEEP_BUTTON }));

    expect(await screen.findByText(RENT_MANAGE_MESSAGES.retry)).toBeTruthy();
  });

  it("offers nothing where keeping would change nothing", async () => {
    startServer([aPayment()], aRentLedger({ schedules: [aRentSchedule()], payments: [aRentPayment({ transaction_id: "t1" })] }));
    await renderSection();
    await screen.findByText("Applied to March 2026");

    expect(screen.queryByRole("button", { name: KEEP_BUTTON })).toBeNull();
    expect(screen.queryByRole("button", { name: COUNT_BUTTON })).toBeNull();
  });

  it("offers nothing to a view-only person", async () => {
    startServer([aPayment({ amount: "680.00" })], spillingLedger("none"));
    await renderSection(false);
    await screen.findByText(/Applied to Oct 15/);

    expect(screen.queryByRole("button", { name: KEEP_BUTTON })).toBeNull();
  });
});

describe("the total", () => {
  it("takes a negative payment back off", () => {
    expect(tenantPaymentTotals([aPayment(), aPayment({ amount: "-200.00" })]).received).toBe(1000);
  });


  it("adds in whole cents, so it can't pick up a rounding residue", () => {
    const payments = [aPayment({ amount: "0.10" }), aPayment({ amount: "0.20" })];

    expect(tenantPaymentTotals(payments).received).toBe(0.3);
  });
});

describe("how payments applied to rent", () => {
  it("says on each row where the money went", async () => {
    startServer([aPayment()], aRentLedger({ schedules: [aRentSchedule()], payments: [aRentPayment({ transaction_id: "t1", unapplied: "50.00" })] }));
    await renderSection();

    expect(await screen.findByText("Applied to March 2026 · $50.00 held as credit")).toBeTruthy();
  });

  it("leaves a payment the ledger doesn't know about alone", async () => {
    startServer([aPayment({ id: "deposit", category: "security_deposit" })], aRentLedger({ schedules: [aRentSchedule()], payments: [aRentPayment({ transaction_id: "t1" })] }));
    await renderSection();

    await screen.findByText("Dana Reed");
    expect(screen.queryByText(/Applied to/)).toBeNull();
    expect(screen.queryByText(RENT_MESSAGES.heldAsCredit)).toBeNull();
  });

  it("still lists payments when the ledger can't load, and says what's missing once", async () => {
    startServer([aPayment(), aPayment({ id: "t2" })], "offline");
    await renderSection();

    expect(await screen.findByText(RENT_MESSAGES.couldntLoadApplied)).toBeTruthy();
    expect(screen.getAllByText("Dana Reed")).toHaveLength(2);
    expect(screen.queryByText(/Applied to/)).toBeNull();
  });
});
