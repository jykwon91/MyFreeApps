import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { configurePlatform } from "@platform/core/platform/configurePlatform";
import { configureStore } from "@reduxjs/toolkit";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { APPLICANT_ALTERNATE_EMAIL_MESSAGES } from "../constants/applicantAlternateEmail";
import { APPLICANT_CONTACT_EMAIL_MESSAGES } from "../constants/applicantContactEmail";
import { APPLICANT_CONTACT_PHONE_MESSAGES } from "../constants/applicantContactPhone";
import "../store/applicantsApi";
import "../store/rentRemindersApi";
import "../store/rentReceiptsApi";
import { applicantEventLabel } from "../utils/applicantEvents";
import { contactFieldError } from "../utils/contactFieldError";

const sent: InternalAxiosRequestConfig[] = [];

function makeStore() {
  return configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  });
}

type Initiate = { initiate: (arg?: unknown) => Parameters<ReturnType<typeof makeStore>["dispatch"]>[0] };
const endpoints = baseApi.endpoints as unknown as Record<string, Initiate>;
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeAll(() => {
  configurePlatform({
    baseURL: "/api",
    tokenStore: { get: () => "token", set: () => {}, clear: () => {} },
    orgStore: { get: () => "w1" },
    isOnLogin: () => false,
  });
  const adapter: AxiosAdapter = (config) => {
    sent.push(config);
    return Promise.resolve({ data: {}, status: 200, statusText: "", headers: {}, config });
  };
  api.defaults.adapter = adapter;
});

beforeEach(() => {
  sent.length = 0;
});

describe("updateApplicantAlternateEmail", () => {
  it("sends the second address and refreshes everything that says where mail goes", async () => {
    const store = makeStore();
    store.dispatch(endpoints.getApplicantById.initiate("a1"));
    store.dispatch(endpoints.getRentReminderOverview.initiate("a1"));
    store.dispatch(endpoints.getPendingReceipts.initiate());
    await tick();
    sent.length = 0;

    store.dispatch(
      endpoints.updateApplicantAlternateEmail.initiate({
        applicantId: "a1",
        data: { alternate_contact_email: "second@example.com" },
      }),
    );
    await tick();
    await tick();

    expect(sent[0]).toMatchObject({ method: "patch", url: "/applicants/a1/alternate-contact-email" });
    expect(JSON.parse(sent[0].data as string)).toEqual({ alternate_contact_email: "second@example.com" });
    expect(sent.slice(1).map((c) => c.url)).toHaveLength(3);
  });

  it("has a history line that names it", () => {
    expect(applicantEventLabel("alternate_contact_email_changed")).toBe("Alternate email updated");
  });
});

describe("contactFieldError", () => {
  it("puts a bad or repeated address on the field, and leaves the rest to the caller", () => {
    expect(contactFieldError(422, APPLICANT_ALTERNATE_EMAIL_MESSAGES)).toBe("That doesn't look like an email address.");
    expect(contactFieldError(409, APPLICANT_ALTERNATE_EMAIL_MESSAGES)).toBe(
      "That's already their email. Enter a different address.",
    );
    expect(contactFieldError(409, APPLICANT_CONTACT_EMAIL_MESSAGES)).toBe(
      "That's already their alternate email. Enter a different address.",
    );
    expect(contactFieldError(409, APPLICANT_CONTACT_PHONE_MESSAGES)).toBeNull();
    expect(contactFieldError(500, APPLICANT_ALTERNATE_EMAIL_MESSAGES)).toBeNull();
  });
});

describe("updateApplicantContactEmail", () => {
  it("sends the address and refreshes everything that says whether there's one", async () => {
    const store = makeStore();
    store.dispatch(endpoints.getApplicantById.initiate("a1"));
    store.dispatch(endpoints.getRentReminderOverview.initiate("a1"));
    store.dispatch(endpoints.getPendingReceipts.initiate());
    await tick();
    sent.length = 0;

    await store.dispatch(
      endpoints.updateApplicantContactEmail.initiate({ applicantId: "a1", data: { contact_email: "a@example.com" } }),
    );
    await tick();

    expect(sent[0]).toMatchObject({ method: "patch", url: "/applicants/a1/contact-email" });
    expect(JSON.parse(sent[0].data as string)).toEqual({ contact_email: "a@example.com" });
    expect(sent.slice(1).map((c) => c.url).sort()).toEqual(
      ["/applicants/a1", "/rent-receipts/pending", "/rent-reminders/tenants/a1"],
    );
  });

  it("labels the event on the applicant's history", () => {
    expect(applicantEventLabel("contact_email_changed")).toBe("Contact email updated");
  });
});
