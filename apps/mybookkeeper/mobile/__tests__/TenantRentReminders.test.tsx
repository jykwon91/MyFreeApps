import type { RentLedgerResponse } from "@mybookkeeper/api-client/types/rent/rent-ledger-response";
import type { RentReminderOverview } from "@mybookkeeper/api-client/types/rent/rent-reminder-overview";
import type { RentReminderPreview } from "@mybookkeeper/api-client/types/rent/rent-reminder-preview";
import type { RentReminderSend } from "@mybookkeeper/api-client/types/rent/rent-reminder-send";
import { possiblySentWarning } from "@mybookkeeper/api-client/utils/rentReminderPossiblySent";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { SHOWING_LAST_LOADED_MESSAGE, ToastProvider } from "@platform/mobile";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { AxiosAdapter, AxiosRequestConfig } from "axios";
import { Alert } from "react-native";
import { Provider } from "react-redux";
import {
  addEmailFirst,
  channelDidntGo,
  channelMayHaveGone,
  channelWent,
  emailOnlyWent,
  goesOut,
  LOST_SEND_HOLD_MS,
  neitherWent,
  neitherWentEach,
  noEmailWontGo,
  REMINDER_MESSAGES,
  sentEmail,
} from "../src/constants/rentReminders";
import { REMINDER_SETUP_MESSAGES } from "../src/constants/rentReminderSetup";
import { dueLine, sendMoment, sendOutcome, sendReadiness } from "../src/features/rent/rentReminderDisplay";
import TenantRentReminders from "../src/features/rent/TenantRentReminders";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { aRentLedger, aRentSchedule } from "../test-support/aRentLedger";
import { TEXT_SIGNUP_NEEDED_NOTE } from "@mybookkeeper/api-client/constants/rentReminderLabels";
import { textSignupLinkMessage } from "@mybookkeeper/api-client/utils/textSignupLinkMessage";
import { TEXT_SIGNUP_LINK_MESSAGES } from "@mybookkeeper/api-client/constants/textSignupLink";
import * as Clipboard from "expo-clipboard";
import { aReminderOverview, aReminderPlan, aReminderPreview, aReminderSend } from "../test-support/aRentReminder";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock("expo-local-authentication", () => ({ SecurityLevel: { NONE: 0 }, authenticateAsync: jest.fn(), getEnrolledLevelAsync: jest.fn() }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;
const SIGNUP_LINK_URL = "https://mbk.example/sms-signup/tok123";
const SEND_BUTTON = "Send now to Dana";
const TEXT_WITH_TWILIO = "The text is with Twilio, and I'll show in the history whether it went out.";
const SENT_EMAIL_TEXT_WITH_TWILIO = "I sent the email. The text is with Twilio, and I'll show in the history whether it went out.";

interface ServerState {
  role: string;
  overview: RentReminderOverview | "offline";
  preview: RentReminderPreview | null | "offline";
  sends: RentReminderSend[] | "offline";
  ledger: RentLedgerResponse;
  /** What send-now answers: rows, an HTTP error status (with its detail), or a lost connection. */
  sendAnswer: RentReminderSend[] | number | { status: number; detail: unknown } | "lost";
  afterSend?: () => void;
  sendBodies: unknown[];
  workspaceReads: number;
  /** What a new sign-up link answers: its address, or an HTTP error status. */
  linkAnswer: string | number;
  linkRequests: number;
}

function startServer(overrides: Partial<ServerState> = {}): ServerState {
  const server: ServerState = {
    role: "owner",
    overview: aReminderOverview(),
    preview: aReminderPreview(),
    sends: [],
    ledger: aRentLedger({ schedules: [aRentSchedule()] }),
    sendAnswer: [aReminderSend(), aReminderSend({ id: "send2", channel: "sms", status: "sent_to_provider" })],
    sendBodies: [],
    workspaceReads: 0,
    linkAnswer: SIGNUP_LINK_URL,
    linkRequests: 0,
    ...overrides,
  };
  const adapter: AxiosAdapter = async (config: AxiosRequestConfig) => {
    const respond = (data: unknown, status = 200, detail: unknown = "no") => {
      if (status >= 400) return Promise.reject(Object.assign(new Error("HTTP"), { config, response: { data: { detail }, status, statusText: "", headers: {}, config } }));
      return { data, status, statusText: "", headers: {}, config } as never;
    };
    const lost = () => Promise.reject(Object.assign(new Error("Network Error"), { config }));
    const answer = (value: unknown) => (value === "offline" ? lost() : respond(value));
    const url = config.url ?? "";
    if (url === "/organizations") {
      server.workspaceReads += 1;
      return respond([{ id: "w1", name: "Mine", org_role: server.role }]);
    }
    if (url.startsWith("/rent-ledger/")) return respond(server.ledger);
    if (url.endsWith("/signup-link")) {
      server.linkRequests += 1;
      const link = server.linkAnswer;
      return typeof link === "number" ? respond(null, link) : respond({ url: link, expires_at: "2031-01-01T00:00:00Z" }, 201);
    }
    if (url.endsWith("/send-now")) {
      server.sendBodies.push(JSON.parse(config.data as string));
      const sent = server.sendAnswer;
      server.afterSend?.();
      if (sent === "lost") return lost();
      if (typeof sent === "number") return respond(null, sent);
      return Array.isArray(sent) ? respond(sent) : respond(null, sent.status, sent.detail);
    }
    if (url.endsWith("/preview")) return answer(server.preview);
    if (url.endsWith("/sends")) return answer(server.sends);
    return answer(server.overview);
  };
  api.defaults.adapter = adapter;
  return server;
}

async function renderReminders(server: ServerState, { hasEnded = false, name = "Dana Reed" as string | null } = {}) {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <TenantRentReminders applicantId="a1" hasEnded={hasEnded} name={name} />
      </ToastProvider>
    </Provider>,
  );
  await waitFor(() => expect(server.workspaceReads).toBeGreaterThan(0));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
}

/** Presses Send now, then the alert's confirm button. */
async function sendAndConfirm(confirmText: string = REMINDER_MESSAGES.send) {
  const alert = jest.spyOn(Alert, "alert");
  await fireEvent.press(await screen.findByText(SEND_BUTTON));
  const buttons = alert.mock.calls[0][2] ?? [];
  await act(async () => {
    buttons.find((button) => button.text === confirmText)?.onPress?.();
  });
}

beforeEach(async () => {
  await session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.useRealTimers();
});

describe("what the section shows", () => {
  it("shows the plan, the next reminder, how it goes and the history", async () => {
    await renderReminders(startServer({ sends: [aReminderSend({ due_date: "2030-10-27" })] }));

    expect(await screen.findByText("$300.00 due Sun, Nov 3")).toBeTruthy();
    expect(screen.getByText(/^Weekly, due every Sunday · reminded the day before at 6:00 PM C[SD]T$/)).toBeTruthy();
    expect(screen.getByText("Goes out Sat, Nov 2 at 6:00 PM CDT")).toBeTruthy();
    expect(screen.getByText("Hi Dana, rent of $300 is due tomorrow (Sunday).")).toBeTruthy();
    expect(screen.getByText("Goes by email and text.")).toBeTruthy();
    expect(screen.getByText('Texts also end with "Reply STOP to opt out."')).toBeTruthy();
    expect(screen.getByText(REMINDER_MESSAGES.dontCheckPaid)).toBeTruthy();
    expect(await screen.findByText("Email · $300.00 due Sun, Oct 27")).toBeTruthy();
    expect(screen.getByText("Sent")).toBeTruthy();
  });

  it("asks for a rent schedule when there's no plan and no schedule", async () => {
    await renderReminders(startServer({ overview: aReminderOverview({ plan: null }), ledger: aRentLedger({ schedules: [] }) }));

    expect(await screen.findByText(REMINDER_MESSAGES.needsSchedule)).toBeTruthy();
    expect(screen.getByText(REMINDER_SETUP_MESSAGES.setUp)).toBeTruthy();
  });

  it("offers to set reminders up when there's no plan", async () => {
    await renderReminders(startServer({ overview: aReminderOverview({ plan: null }) }));

    await fireEvent.press(await screen.findByText(REMINDER_SETUP_MESSAGES.setUp));
    expect(await screen.findByRole("header", { name: REMINDER_SETUP_MESSAGES.titleNew })).toBeTruthy();
  });

  it("labels a new plan's send time in the device's zone, not Central", async () => {
    await renderReminders(startServer({ overview: aReminderOverview({ plan: null }) }));

    await fireEvent.press(await screen.findByText(REMINDER_SETUP_MESSAGES.setUp));
    expect(await screen.findByText(/^At \(P[SD]T\)$/)).toBeTruthy();
    expect(screen.queryByText(/Central/)).toBeNull();
  });

  it("keeps a saved plan's own zone in the edit label", async () => {
    await renderReminders(startServer());

    await fireEvent.press(await screen.findByText(REMINDER_SETUP_MESSAGES.edit));
    expect(await screen.findByText(/^At \(C[SD]T\)$/)).toBeTruthy();
  });

  it("says when a paused plan can't send, and offers no Send", async () => {
    await renderReminders(startServer({ overview: aReminderOverview({ plan: aReminderPlan({ is_active: false }) }) }));

    expect(await screen.findByText(REMINDER_MESSAGES.pausedCantSend)).toBeTruthy();
    expect(screen.getByText(REMINDER_MESSAGES.nextWhenBack)).toBeTruthy();
    expect(screen.getByText(REMINDER_MESSAGES.pausedNote)).toBeTruthy();
    expect(screen.queryByText(SEND_BUTTON)).toBeNull();
    expect(screen.queryByText("Goes out Sat, Nov 2 at 6:00 PM")).toBeNull();
  });

  it("says when nothing is due", async () => {
    await renderReminders(startServer({ preview: null }));

    expect(await screen.findByText(REMINDER_MESSAGES.nothingDue)).toBeTruthy();
    expect(screen.queryByText(SEND_BUTTON)).toBeNull();
  });

  it("says a reminder already went, and can't go again", async () => {
    await renderReminders(startServer({ preview: aReminderPreview({ sent_channels: ["email", "sms"] }) }));

    expect(await screen.findByText("Sent for Sun, Nov 3 · Email, Text")).toBeTruthy();
    expect(screen.getByText(REMINDER_MESSAGES.cantSendAgain)).toBeTruthy();
    expect(screen.queryByText(SEND_BUTTON)).toBeNull();
  });

  it("hides Send when the tenancy has ended", async () => {
    await renderReminders(startServer(), { hasEnded: true });

    expect(await screen.findByText(REMINDER_MESSAGES.tenancyEnded)).toBeTruthy();
    await screen.findByText("$300.00 due Sun, Nov 3");
    expect(screen.queryByText(SEND_BUTTON)).toBeNull();
  });

  it("gives viewers no buttons", async () => {
    await renderReminders(startServer({ role: "viewer" }));

    await screen.findByText("$300.00 due Sun, Nov 3");
    expect(screen.queryByText(SEND_BUTTON)).toBeNull();
    expect(screen.queryByText(REMINDER_SETUP_MESSAGES.edit)).toBeNull();
  });

  it("offers Try again when the section can't load", async () => {
    const server = startServer({ overview: "offline" });
    await renderReminders(server);

    expect(await screen.findByText(REMINDER_MESSAGES.couldntLoad)).toBeTruthy();
    server.overview = aReminderOverview();
    await fireEvent.press(screen.getByText(REMINDER_MESSAGES.tryAgain));
    expect(await screen.findByText("$300.00 due Sun, Nov 3")).toBeTruthy();
  });

  it("keeps the plan when only the next reminder or the history can't load", async () => {
    await renderReminders(startServer({ preview: "offline", sends: "offline" }));

    expect(await screen.findByText(REMINDER_MESSAGES.couldntLoadNext)).toBeTruthy();
    expect(await screen.findByText(REMINDER_MESSAGES.couldntLoadHistory)).toBeTruthy();
    expect(screen.getByText(/^Weekly, due every Sunday · reminded the day before at 6:00 PM C[SD]T$/)).toBeTruthy();
  });

  it("disables Send on what was last loaded once the server can't be reached", async () => {
    const server = startServer();
    await renderReminders(server);
    await screen.findByText(SEND_BUTTON);

    server.overview = "offline";
    await act(async () => {
      store.dispatch(baseApi.util.invalidateTags([{ type: "RentReminder" as never, id: "a1" }]));
    });

    expect(await screen.findByText(SHOWING_LAST_LOADED_MESSAGE)).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("button", { name: SEND_BUTTON, disabled: true })).toBeTruthy());
  });

  it("shortens the history until asked for all of it", async () => {
    const sends = ["1", "2", "3", "4"].map((id) => aReminderSend({ id, due_date: `2030-10-0${id}` }));
    await renderReminders(startServer({ sends }));

    await fireEvent.press(await screen.findByRole("button", { name: "Show all 4 reminders", expanded: false }));
    expect(await screen.findByText("Email · $300.00 due Fri, Oct 4")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: REMINDER_MESSAGES.showFewer, expanded: true }));
    expect(screen.queryByText("Email · $300.00 due Fri, Oct 4")).toBeNull();
  });

  it("gives a failed send its reason, not its code", async () => {
    await renderReminders(startServer({ sends: [aReminderSend({ status: "failed", error_code: "weird_code" })] }));

    expect(await screen.findByText("Something went wrong sending it")).toBeTruthy();
    expect(screen.queryByText(/weird_code/)).toBeNull();
  });

  it("shows a text Twilio has as With Twilio, and what a Twilio error means", async () => {
    const sends = [
      aReminderSend({ id: "s1", channel: "sms", status: "sent_to_provider" }),
      aReminderSend({ id: "s2", channel: "sms", status: "failed", error_code: "sms_failed: 30032" }),
    ];
    await renderReminders(startServer({ sends }));

    expect(await screen.findByText("With Twilio")).toBeTruthy();
    expect(
      screen.getByText(
        "Your toll-free number isn't verified yet, so carriers block its texts. Check its verification status in the Twilio console (Twilio error 30032)",
      ),
    ).toBeTruthy();
  });

  it("describes a text from before Twilio without blaming Twilio", async () => {
    await renderReminders(startServer({ sends: [aReminderSend({ channel: "sms", status: "failed", error_code: "sms_failed: expired" })] }));

    expect(await screen.findByText("The text expired before it went out")).toBeTruthy();
    expect(screen.queryByText(/Twilio/)).toBeNull();
  });
});

describe("Send now", () => {
  it("asks first, showing the exact words, and sends only after a yes", async () => {
    const server = startServer();
    const alert = jest.spyOn(Alert, "alert");
    await renderReminders(server);

    await fireEvent.press(await screen.findByText(SEND_BUTTON));

    expect(alert.mock.calls[0][0]).toBe("Send this reminder to Dana Reed?");
    expect(alert.mock.calls[0][1]).toContain("Hi Dana, rent of $300 is due on Sunday, Nov 3.");
    expect(alert.mock.calls[0][1]).toContain(REMINDER_MESSAGES.confirmWarning);
    expect(server.sendBodies).toHaveLength(0);
  });

  it("sends back exactly what it showed", async () => {
    const server = startServer();
    await renderReminders(server);

    await sendAndConfirm();

    await waitFor(() =>
      expect(server.sendBodies).toEqual([{ due_date: "2030-11-03", amount: "300.00", message: "Hi Dana, rent of $300 is due on Sunday, Nov 3.", channels: ["email", "sms"], confirmed_possibly_sent: [] }]),
    );
    expect(await screen.findByText(SENT_EMAIL_TEXT_WITH_TWILIO)).toBeTruthy();
  });

  it("says the email goes to both addresses, before and after sending", async () => {
    const note = "The email goes to both their email and their alternate email.";
    const server = startServer({
      preview: aReminderPreview({ email_to_both_addresses: true }),
      overview: aReminderOverview({ plan: aReminderPlan({ sms_enabled: false }) }),
      sendAnswer: [aReminderSend(), aReminderSend({ id: "send2", address_slot: "alternate" })],
    });
    const alert = jest.spyOn(Alert, "alert");
    await renderReminders(server);
    expect(await screen.findByText(note)).toBeTruthy();

    await sendAndConfirm();

    expect(alert.mock.calls[0][1]).toContain(note);
    expect(await screen.findByText("I sent the email to Dana Reed at both addresses.")).toBeTruthy();
  });

  it("sends only the email when the plan's texts are off", async () => {
    const server = startServer({
      overview: aReminderOverview({ plan: aReminderPlan({ sms_enabled: false }) }),
      sendAnswer: [aReminderSend()],
    });
    await renderReminders(server);
    expect(await screen.findByText("Goes by email.")).toBeTruthy();

    await sendAndConfirm();

    await waitFor(() => expect(server.sendBodies).toEqual([expect.objectContaining({ channels: ["email"] })]));
    expect(await screen.findByText(sentEmail("Dana Reed"))).toBeTruthy();
  });

  it("leaves a lasting note when one channel fails", async () => {
    const server = startServer({ sendAnswer: [aReminderSend(), aReminderSend({ id: "send2", channel: "sms", status: "failed", error_code: "invalid_phone" })] });
    await renderReminders(server);

    await sendAndConfirm();

    const message = emailOnlyWent("The tenant's phone number isn't valid. Fix it on their record", "Dana Reed");
    await waitFor(() => expect(screen.getAllByText(message)).toHaveLength(2));
  });

  it("keeps that note after the reminder reloads as already sent", async () => {
    const server = startServer({ sendAnswer: [aReminderSend(), aReminderSend({ id: "send2", channel: "sms", status: "failed", error_code: "invalid_phone" })] });
    server.afterSend = () => {
      server.preview = aReminderPreview({ sent_channels: ["email"] });
    };
    await renderReminders(server);

    await sendAndConfirm();

    expect(await screen.findByText(REMINDER_MESSAGES.cantSendAgain)).toBeTruthy();
    expect(screen.queryByText(SEND_BUTTON)).toBeNull();
    expect(screen.getAllByText(emailOnlyWent("The tenant's phone number isn't valid. Fix it on their record", "Dana Reed")).length).toBeGreaterThan(0);
  });

  it("won't offer Send again for a due date that went out, even if the reload says otherwise", async () => {
    await renderReminders(startServer());

    await sendAndConfirm();

    await screen.findByText(SENT_EMAIL_TEXT_WITH_TWILIO);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.getByRole("button", { name: SEND_BUTTON, disabled: true })).toBeTruthy();
  });

  it("lets a send that failed on every channel be tried again, and says why each failed", async () => {
    const email = aReminderSend({ status: "failed", error_code: "email_send_failed" });
    const text = aReminderSend({ id: "send2", channel: "sms", status: "failed", error_code: "sms_network_error" });
    await renderReminders(startServer({ sendAnswer: [email, text] }));

    await sendAndConfirm();

    const message = neitherWentEach("The mail server didn't take it", "The server couldn't reach the text service, so it wasn't sent");
    await waitFor(() => expect(screen.getAllByText(message)).toHaveLength(2));
    await waitFor(() => expect(screen.getByRole("button", { name: SEND_BUTTON, disabled: false })).toBeTruthy());
  });

  it("warns that the last try may have reached them, and says so when sending again", async () => {
    const server = startServer({ preview: aReminderPreview({ possibly_sent: [{ channel: "sms", address_slot: "primary", attempt: 2 }] }) });
    const alert = jest.spyOn(Alert, "alert");
    await renderReminders(server);

    const warning = possiblySentWarning([{ channel: "sms", address_slot: "primary" }], "Dana");
    expect(warning).toContain("Twilio console");
    expect(await screen.findByText(warning)).toBeTruthy();
    await fireEvent.press(await screen.findByText(SEND_BUTTON));
    expect(alert.mock.calls[0][1]).toContain(warning);
    const buttons = alert.mock.calls[0][2] ?? [];
    expect(buttons.map((button) => button.text)).toContain(REMINDER_MESSAGES.sendAgain);
    await act(async () => {
      buttons.find((button) => button.text === REMINDER_MESSAGES.sendAgain)?.onPress?.();
    });

    await waitFor(() =>
      expect(server.sendBodies).toEqual([expect.objectContaining({ confirmed_possibly_sent: [{ channel: "sms", address_slot: "primary", attempt: 2 }] })]),
    );
  });

  it("asks about an email that may have gone out without sending them to the Twilio console", async () => {
    const server = startServer({ preview: aReminderPreview({ possibly_sent: [{ channel: "email", address_slot: "primary", attempt: 1 }] }) });
    await renderReminders(server);

    const warning = possiblySentWarning([{ channel: "email", address_slot: "primary" }], "Dana");
    expect(await screen.findByText(warning)).toBeTruthy();
    expect(warning).toBe("The last email may already have reached Dana. Ask Dana whether the email arrived before sending it again.");
  });

  it("calls a tenant with no name on file them in the warning", async () => {
    await renderReminders(startServer({ preview: aReminderPreview({ possibly_sent: [{ channel: "email", address_slot: "primary", attempt: 1 }] }) }), { name: null });

    expect(
      await screen.findByText("The last email may already have reached them. Ask them whether the email arrived before sending it again."),
    ).toBeTruthy();
  });

  it("says when the reminder changed before sending again, and sends nothing more", async () => {
    await renderReminders(
      startServer({ preview: aReminderPreview({ possibly_sent: [{ channel: "sms", address_slot: "primary", attempt: 1 }] }), sendAnswer: { status: 412, detail: "changed" } }),
    );

    await sendAndConfirm(REMINDER_MESSAGES.sendAgain);

    expect(await screen.findByText(REMINDER_MESSAGES.changed)).toBeTruthy();
  });

  it("explains a refusal to resend one that may have gone out, and keeps Send", async () => {
    const detail = { code: "REMINDER_MAY_HAVE_BEEN_SENT", message: "check" };
    await renderReminders(startServer({ sendAnswer: { status: 409, detail } }));

    await sendAndConfirm();

    expect(await screen.findByText(REMINDER_MESSAGES.possiblySentRefused)).toBeTruthy();
    expect(screen.queryByText(REMINDER_MESSAGES.alreadySent)).toBeNull();
    await waitFor(() => expect(screen.getByRole("button", { name: SEND_BUTTON, disabled: false })).toBeTruthy());
  });

  it.each([
    [412, REMINDER_MESSAGES.changed],
    [409, REMINDER_MESSAGES.alreadySent],
    [429, REMINDER_MESSAGES.tooMany],
    [404, REMINDER_MESSAGES.gone],
    [422, REMINDER_MESSAGES.cantGoOut],
  ])("explains a %i refusal", async (status, message) => {
    await renderReminders(startServer({ sendAnswer: status }));

    await sendAndConfirm();

    expect(await screen.findByText(message)).toBeTruthy();
  });

  it("reloads the reminder when it changed", async () => {
    const server = startServer({ sendAnswer: 412 });
    server.afterSend = () => {
      server.preview = aReminderPreview({ amount: "350.00" });
    };
    await renderReminders(server);

    await sendAndConfirm();

    expect(await screen.findByText("$350.00 due Sun, Nov 3")).toBeTruthy();
  });

  it("finds a send that lost its answer in the history", async () => {
    const server = startServer({ sendAnswer: "lost" });
    server.afterSend = () => {
      server.sends = [aReminderSend()];
    };
    await renderReminders(server);

    await sendAndConfirm();

    expect(await screen.findByText(REMINDER_MESSAGES.lostButSent)).toBeTruthy();
  });

  it("treats a server error like a lost answer, since it may have sent", async () => {
    await renderReminders(startServer({ sendAnswer: 500 }));

    await sendAndConfirm();

    expect(await screen.findByText(REMINDER_MESSAGES.lostUnknown)).toBeTruthy();
  });

  it("holds Send for a while when it can't tell, then lets go", async () => {
    await renderReminders(startServer({ sendAnswer: "lost" }));
    await screen.findByText(SEND_BUTTON);
    // On the fake clock the hold can be timed exactly. Spying on setTimeout instead makes the
    // testing library think the clock is fake while it isn't, so its waits stop waiting.
    jest.useFakeTimers();

    await sendAndConfirm();

    expect(await screen.findByText(REMINDER_MESSAGES.lostUnknown)).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("button", { name: SEND_BUTTON, disabled: true })).toBeTruthy());
    await act(async () => jest.advanceTimersByTime(LOST_SEND_HOLD_MS / 2));
    expect(screen.getByRole("button", { name: SEND_BUTTON, disabled: true })).toBeTruthy();
    await act(async () => jest.advanceTimersByTime(LOST_SEND_HOLD_MS));
    await waitFor(() => expect(screen.getByRole("button", { name: SEND_BUTTON, disabled: false })).toBeTruthy());
  });

  it("says so when it can't reach the server to check", async () => {
    const server = startServer({ sendAnswer: "lost" });
    server.afterSend = () => {
      server.sends = "offline";
    };
    await renderReminders(server);

    await sendAndConfirm();

    expect(await screen.findByText(REMINDER_MESSAGES.unreachable)).toBeTruthy();
  });
});

describe("reminder wording", () => {
  const plan = aReminderPlan();

  it("reads the send time as the server wrote it, naming the plan's zone", () => {
    const now = new Date("2030-01-01T00:00:00Z");
    expect(sendMoment("2030-11-02T18:00:00-05:00", "America/Chicago", now)).toBe(goesOut("Sat, Nov 2 at 6:00 PM CDT"));
    expect(sendMoment("2030-11-02T18:00:00-08:00", "America/Los_Angeles", now)).toBe(goesOut("Sat, Nov 2 at 6:00 PM PDT"));
  });

  it("says sending soon once the time has passed", () => {
    expect(sendMoment("2030-11-02T18:00:00-05:00", "America/Chicago", new Date("2031-01-01T00:00:00Z"))).toBe(REMINDER_MESSAGES.sendingSoon);
  });

  it("formats the amount and due date", () => {
    expect(dueLine(aReminderPreview())).toBe("$300.00 due Sun, Nov 3");
  });

  it("warns when one of two channels has nobody to reach", () => {
    expect(sendReadiness(aReminderOverview({ tenant_has_email: false }), plan, "Dana")).toEqual({ canSend: true, notes: [noEmailWontGo("Dana")] });
  });

  it("refuses when no channel can reach them", () => {
    const emailOnly = aReminderPlan({ sms_enabled: false });
    expect(sendReadiness(aReminderOverview({ tenant_has_email: false }), emailOnly, "Dana")).toEqual({ canSend: false, notes: [addEmailFirst("Dana")] });
  });

  it("refuses when texts aren't set up, as the server would", () => {
    const overview = aReminderOverview({ sms: { available: false, allowed: true, from_number: null } });
    expect(sendReadiness(overview, plan, "Dana")).toEqual({ canSend: false, notes: [REMINDER_MESSAGES.noSms] });
  });

  it("refuses a plan with texts on when the account may not send them, as the server would", () => {
    const overview = aReminderOverview({ sms: { available: true, allowed: false, from_number: null } });
    expect(sendReadiness(overview, plan, "Dana")).toEqual({ canSend: false, notes: [REMINDER_MESSAGES.smsNotAllowed] });
    expect(sendReadiness(overview, aReminderPlan({ sms_enabled: false }), "Dana")).toEqual({ canSend: true, notes: [] });
  });

  it("warns that the text won't go while the tenant's number hasn't agreed to texts", () => {
    const overview = aReminderOverview({ tenant_signed_up_for_texts: false });
    expect(sendReadiness(overview, plan, "Dana")).toEqual({ canSend: true, notes: [TEXT_SIGNUP_NEEDED_NOTE] });
  });

  it("refuses a texts-only plan while the tenant's number hasn't agreed to texts", () => {
    const overview = aReminderOverview({ tenant_signed_up_for_texts: false });
    expect(sendReadiness(overview, aReminderPlan({ email_enabled: false }), "Dana")).toEqual({
      canSend: false,
      notes: [TEXT_SIGNUP_NEEDED_NOTE],
    });
    expect(sendReadiness(overview, aReminderPlan({ sms_enabled: false }), "Dana")).toEqual({ canSend: true, notes: [] });
  });

  it("describes each way a send can come out", () => {
    const email = aReminderSend();
    const text = aReminderSend({ id: "s2", channel: "sms", status: "sent_to_provider" });
    const failed = { status: "failed" as const, error_code: "email_send_failed" };
    const reason = "The mail server didn't take it";

    expect(sendOutcome([email], "Dana")).toEqual({ message: "I sent the email to Dana.", isProblem: false });
    expect(sendOutcome([text], "Dana")).toEqual({ message: TEXT_WITH_TWILIO, isProblem: false });
    expect(sendOutcome([email, text], "Dana")).toEqual({ message: SENT_EMAIL_TEXT_WITH_TWILIO, isProblem: false });
    expect(sendOutcome([{ ...email, ...failed }, text], "Dana")).toEqual({
      message: `The email didn't go out. ${reason}. ${TEXT_WITH_TWILIO} I can't resend just the email.`,
      isProblem: true,
    });
  });

  it("says a text Twilio has reported on went out, not that Twilio still has it", () => {
    const email = aReminderSend();
    const failedEmail = aReminderSend({ status: "failed", error_code: "email_send_failed" });
    for (const status of ["sent", "delivered"] as const) {
      const text = aReminderSend({ id: "s2", channel: "sms", status });

      expect(sendOutcome([text], "Dana")).toEqual({ message: "The text went out.", isProblem: false });
      expect(sendOutcome([email, text], "Dana")).toEqual({ message: "I sent the email. The text went out.", isProblem: false });
      expect(sendOutcome([failedEmail, text], "Dana")).toEqual({
        message: "The email didn't go out. The mail server didn't take it. The text went out. I can't resend just the email.",
        isProblem: true,
      });
    }
  });

  it("gives each channel's reason when both failed for different ones", () => {
    const email = aReminderSend({ status: "failed", error_code: "email_send_failed" });
    const text = aReminderSend({ id: "s2", channel: "sms", status: "failed", error_code: "sms_network_error" });

    expect(sendOutcome([email, text], "Dana")).toEqual({
      message:
        "Neither the email nor the text went out. Email: The mail server didn't take it. Text: The server couldn't reach the text service, so it wasn't sent. You can try again once those are fixed.",
      isProblem: true,
    });
  });

  it("says a reason both channels failed for only once", () => {
    const email = aReminderSend({ status: "failed", error_code: "no_recipient" });
    const text = aReminderSend({ id: "s2", channel: "sms", status: "failed", error_code: "no_recipient" });
    expect(sendOutcome([email, text], "Dana")).toEqual({
      message: "Neither the email nor the text went out. No contact details on file. You can try again once that's fixed.",
      isProblem: true,
    });

    // A code this app doesn't know yet reads the same as unexpected_error, so
    // the words match though the codes don't.
    const unexpected = { ...email, error_code: "unexpected_error" };
    const newer = { ...text, error_code: "a_code_from_a_newer_server" };
    expect(sendOutcome([unexpected, newer], "Dana").message).toBe(neitherWent("Something went wrong sending it"));
  });

  it("never says a text that may have gone out didn't, or to try again", () => {
    const email = aReminderSend();
    const unsure = aReminderSend({ id: "s2", channel: "sms", status: "failed", error_code: "sms_outcome_unknown" });
    const reason =
      "The text service never confirmed it, so it may already have been sent. Check the Twilio console's messaging logs, or ask the tenant, before sending again";

    for (const rows of [[unsure], [email, unsure]]) {
      const outcome = sendOutcome(rows, "Dana");
      expect(outcome.isProblem).toBe(true);
      expect(outcome.message).toContain(channelMayHaveGone("text", reason));
      expect(outcome.message).not.toContain("didn't go out");
      expect(outcome.message).not.toContain("try again");
    }
    expect(sendOutcome([email, unsure], "Dana").message).toBe(`${channelWent("email")} ${channelMayHaveGone("text", reason)}`);
  });

  it("says a text may have gone out even when the email failed too", () => {
    const email = aReminderSend({ status: "failed", error_code: "email_send_failed" });
    const unsure = aReminderSend({ id: "s2", channel: "sms", status: "failed", error_code: "sms_outcome_unknown" });
    const reason = "The text service never confirmed it, so it may already have been sent. Check the Twilio console's messaging logs, or ask the tenant, before sending again";

    const outcome = sendOutcome([email, unsure], "Dana");
    expect(outcome).toEqual({
      message: `${channelDidntGo("email", "The mail server didn't take it")} ${channelMayHaveGone("text", reason)}`,
      isProblem: true,
    });
    expect(outcome.message).not.toContain("try again");
  });

  it("never says an email the mail server never confirmed didn't go out, or to try again", () => {
    const text = aReminderSend({ id: "s2", channel: "sms" });
    const unsure = aReminderSend({ channel: "email", status: "failed", error_code: "email_outcome_unknown" });
    const reason = "The mail server never confirmed it, so it may already have been sent. Ask the tenant whether it arrived before sending again";

    const outcome = sendOutcome([unsure, text], "Dana");
    expect(outcome.isProblem).toBe(true);
    expect(outcome.message).toBe(`${channelMayHaveGone("email", reason)} ${channelWent("text")}`);
    expect(outcome.message).not.toContain("didn't go out");
    expect(outcome.message).not.toContain("try again");
  });

  it("says a text Twilio hasn't reported on is with Twilio, beside an email that may have gone out", () => {
    const text = aReminderSend({ id: "s2", channel: "sms", status: "sent_to_provider" });
    const unsure = aReminderSend({ channel: "email", status: "failed", error_code: "email_outcome_unknown" });
    const reason = "The mail server never confirmed it, so it may already have been sent. Ask the tenant whether it arrived before sending again";

    expect(sendOutcome([unsure, text], "Dana")).toEqual({
      message: `I can't tell if the email went out. ${reason}. ${TEXT_WITH_TWILIO}`,
      isProblem: true,
    });
  });
});

describe("the tenant's own text sign-up link", () => {
  it("shows whether the tenant agreed to texts", async () => {
    await renderReminders(startServer({ overview: aReminderOverview({ text_signup: "declined" }) }));
    expect(await screen.findByText(TEXT_SIGNUP_LINK_MESSAGES.heading)).toBeTruthy();
    expect(screen.getByText("Declined")).toBeTruthy();
  });

  it("makes a link and copies the ready-to-send message", async () => {
    const server = startServer({ overview: aReminderOverview({ text_signup: "not_yet" }) });
    await renderReminders(server);
    expect(await screen.findByText("Not yet")).toBeTruthy();

    await fireEvent.press(screen.getByText(TEXT_SIGNUP_LINK_MESSAGES.copy));

    await waitFor(() => expect(Clipboard.setStringAsync).toHaveBeenCalledWith(textSignupLinkMessage(SIGNUP_LINK_URL)));
    expect(server.linkRequests).toBe(1);
    expect(await screen.findByText(TEXT_SIGNUP_LINK_MESSAGES.copied)).toBeTruthy();
  });

  it("says so and copies nothing when the link couldn't be made", async () => {
    await renderReminders(startServer({ linkAnswer: 500 }));
    await fireEvent.press(await screen.findByText(TEXT_SIGNUP_LINK_MESSAGES.copy));

    expect(await screen.findByText(TEXT_SIGNUP_LINK_MESSAGES.failed)).toBeTruthy();
    expect(Clipboard.setStringAsync).not.toHaveBeenCalled();
  });

  it("isn't shown on a plan that doesn't text, and has no button for a viewer", async () => {
    await renderReminders(startServer({ overview: aReminderOverview({ plan: aReminderPlan({ sms_enabled: false }) }) }));
    expect(await screen.findByText(/^Weekly/)).toBeTruthy();
    expect(screen.queryByText(TEXT_SIGNUP_LINK_MESSAGES.heading)).toBeNull();
  });

  it("shows only the status to a viewer", async () => {
    await renderReminders(startServer({ role: "viewer" }));
    expect(await screen.findByText("Signed up")).toBeTruthy();
    expect(screen.queryByText(TEXT_SIGNUP_LINK_MESSAGES.copy)).toBeNull();
  });
});
