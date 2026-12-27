import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { PERSON_MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import type { LinkedInConnection } from "@myjobhunter/api-client/types/linkedin-connection/linkedin-connection";
import { baseApi } from "@platform/core/store/baseApi";
import { unsureRepeatableMessage } from "@platform/core/utils/unsureRepeatableMessage";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";
import { PHONE_LINKEDIN_MESSAGES as PHONE } from "../src/constants/linkedIn";
import { store } from "../src/lib/store";
import { applicationDetailRecord } from "../test-support/applicationDetailRecord";
import { applicationDetailRoutes } from "../test-support/applicationDetailRoutes";
import { companyDetailRoutes } from "../test-support/companyDetailRoutes";
import { companyRecord } from "../test-support/companyRecord";
import { heldReplies } from "../test-support/heldReplies";
import { linkedInConnectionRecord } from "../test-support/linkedInConnectionRecord";
import { personRecord } from "../test-support/personRecord";
import { renderApplicationDetail } from "../test-support/renderApplicationDetail";
import { renderCompanyDetail } from "../test-support/renderCompanyDetail";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { storeSession } from "@platform/mobile/test-support/storedSession";
import { SHOWN } from "@platform/mobile/test-support/shown";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-router", () => jest.requireActual("../test-support/mockExpoRouterWithLeaveGuard").mockExpoRouterWithLeaveGuard);

const COMPANY_ID = "c-1";
const COMPANY = companyRecord({ id: COMPANY_ID, name: "Test Company 1" });
const APPLICATION = applicationDetailRecord({ id: "app-1", company_id: COMPANY_ID });
const ADA = linkedInConnectionRecord({ id: "k-1", first_name: "Test", last_name: "Person 1", position: "Recruiter", profile_url: "https://www.linkedin.com/in/test-person-1" });
const BEN = linkedInConnectionRecord({ id: "k-2", first_name: "Test", last_name: "Person 2", position: "Designer", person_id: "p-2" });
const UNSAFE = linkedInConnectionRecord({ id: "k-3", last_name: "Person 3", profile_url: "javascript:void(0)" });
const TITLE = MESSAGES.atCompany("Test Company 1");

const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
const summary = (count: number): Record<string, FakeRoute> => ({
  "GET /linkedin-connections/summary": () => ({ status: 200, data: { count, imported_at: count > 0 ? "2026-10-01T00:00:00Z" : null } }),
});
const connectionsAt = (items: readonly LinkedInConnection[]): Record<string, FakeRoute> => ({
  [`GET /companies/${COMPANY_ID}/connections`]: () => ({ status: 200, data: { items, total: items.length } }),
});
const trackButton = (name: string) => screen.getByRole("button", { name: MESSAGES.trackLabel(name) });

beforeEach(() => {
  storedItems.clear();
  storeSession();
  jest.clearAllMocks();
  openURL.mockResolvedValue(undefined);
  store.dispatch(baseApi.util.resetApiState());
});

describe("connections at the company, on the company screen", () => {
  it("shows nothing, and asks for nothing, until connections are imported", async () => {
    const sent = serve({ ...companyDetailRoutes(COMPANY), ...summary(0) });
    await renderCompanyDetail(COMPANY_ID);
    await screen.findByText(PERSON_MESSAGES.heading);
    await waitFor(() => expect(sent.some(({ route }) => route === "GET /linkedin-connections/summary")).toBe(true));

    expect(screen.queryByText(TITLE)).toBeNull();
    expect(sent.some(({ route }) => route.endsWith("/connections"))).toBe(false);
  });

  it("shows nothing when none of the imported connections work there", async () => {
    serve({ ...companyDetailRoutes(COMPANY), ...summary(40), ...connectionsAt([]) });
    await renderCompanyDetail(COMPANY_ID);
    await screen.findByText(PERSON_MESSAGES.heading);

    await waitFor(() => expect(screen.queryByTestId("connections-at-company-skeleton", SHOWN)).toBeNull());
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it("lists who you know there, with their profile link, and a placeholder of cards while the list loads", async () => {
    const held = heldReplies();
    serve({ ...companyDetailRoutes(COMPANY), ...summary(40), [`GET /companies/${COMPANY_ID}/connections`]: held.route });
    await renderCompanyDetail(COMPANY_ID);

    expect(await screen.findByTestId("connections-at-company-skeleton", SHOWN)).toBeTruthy();
    expect(screen.getByText(TITLE)).toBeTruthy();
    await held.answer(0, { status: 200, data: { items: [ADA, BEN, UNSAFE], total: 3 } });

    expect(await screen.findByText("Test Person 1")).toBeTruthy();
    expect(screen.getByText("Recruiter")).toBeTruthy();
    expect(screen.queryByTestId("connections-at-company-skeleton", SHOWN)).toBeNull();

    await fireEvent.press(screen.getByRole("link", { name: MESSAGES.openProfileLabel("Test Person 1") }));
    await waitFor(() => expect(openURL).toHaveBeenCalledWith("https://www.linkedin.com/in/test-person-1"));
    // No profile address, or one that is not http(s), gives no link.
    expect(screen.queryByRole("link", { name: MESSAGES.openProfileLabel("Test Person 2") })).toBeNull();
    expect(screen.queryByRole("link", { name: MESSAGES.openProfileLabel("Test Person 3") })).toBeNull();
  });

  it("marks the connections already saved as Tracked, with no Track button", async () => {
    serve({ ...companyDetailRoutes(COMPANY), ...summary(40), ...connectionsAt([ADA, BEN]) });
    await renderCompanyDetail(COMPANY_ID);

    await screen.findByText("Test Person 2");
    expect(screen.getByText(MESSAGES.tracked)).toBeTruthy();
    expect(screen.queryByRole("button", { name: MESSAGES.trackLabel("Test Person 2") })).toBeNull();
    expect(trackButton("Test Person 1")).toBeTruthy();
  });

  it("saves them to the company with Track: busy while it sends, a toast, then Tracked and the person under People", async () => {
    const held = heldReplies();
    let tracked = false;
    const saved = personRecord({ id: "p-1", company_id: COMPANY_ID, name: "Test Person 1" });
    const sent = serve({
      ...companyDetailRoutes(COMPANY),
      ...summary(40),
      [`GET /companies/${COMPANY_ID}/connections`]: () => ({ status: 200, data: { items: [tracked ? { ...ADA, person_id: "p-1" } : ADA], total: 1 } }),
      "GET /people": () => ({ status: 200, data: { items: tracked ? [saved] : [], total: tracked ? 1 : 0 } }),
      "POST /linkedin-connections/k-1/track": held.route,
    });
    await renderCompanyDetail(COMPANY_ID);
    await screen.findByText("Test Person 1");

    await fireEvent.press(trackButton("Test Person 1"));
    const busy = await screen.findByRole("button", { name: `${MESSAGES.trackLabel("Test Person 1")}, ${MESSAGES.tracking}` });
    expect(busy.props.accessibilityState.busy).toBe(true);
    // A second press while it is in flight sends nothing more.
    await fireEvent.press(busy);
    tracked = true;
    await held.answer(0, { status: 201, data: saved });

    expect(await screen.findByText(MESSAGES.trackedToast)).toBeTruthy();
    expect(await screen.findByText(MESSAGES.tracked)).toBeTruthy();
    expect(sent.filter(({ route }) => route === "POST /linkedin-connections/k-1/track")).toEqual([
      expect.objectContaining({ body: { company_id: COMPANY_ID, application_id: null } }),
    ]);
    expect(screen.queryByRole("button", { name: MESSAGES.trackLabel("Test Person 1") })).toBeNull();
    // The connection's row, and the person it saved under People.
    await waitFor(() => expect(screen.getAllByText("Test Person 1")).toHaveLength(2));
  });

  it("says why Track failed where it was pressed, keeps the button, and tries again", async () => {
    let fails = true;
    serve({
      ...companyDetailRoutes(COMPANY),
      ...summary(40),
      ...connectionsAt([ADA]),
      "POST /linkedin-connections/k-1/track": () => (fails ? { status: 422, data: { detail: "Name is too long" } } : { status: 201, data: personRecord({ id: "p-1", company_id: COMPANY_ID }) }),
    });
    await renderCompanyDetail(COMPANY_ID);
    await screen.findByText("Test Person 1");

    await fireEvent.press(trackButton("Test Person 1"));
    expect(await screen.findByText("Name is too long")).toBeTruthy();
    await waitFor(() => expect(trackButton("Test Person 1").props.accessibilityState.busy).toBe(false));

    fails = false;
    await fireEvent.press(trackButton("Test Person 1"));
    expect(await screen.findByText(MESSAGES.trackedToast)).toBeTruthy();
  });

  it("falls back to a plain failure message when the server gives no reason, and to 'no longer there' on a 404", async () => {
    let reply: { status: number } = { status: 500 };
    serve({ ...companyDetailRoutes(COMPANY), ...summary(40), ...connectionsAt([ADA]), "POST /linkedin-connections/k-1/track": () => reply });
    await renderCompanyDetail(COMPANY_ID);
    await screen.findByText("Test Person 1");

    await fireEvent.press(trackButton("Test Person 1"));
    expect(await screen.findByText(unsureRepeatableMessage("that went through"))).toBeTruthy();

    reply = { status: 404 };
    await fireEvent.press(trackButton("Test Person 1"));
    expect(await screen.findByText(PHONE.goneConnection)).toBeTruthy();
  });

  it("shows the first ten of a long list, and the rest behind Show all", async () => {
    const many = Array.from({ length: 12 }, (_, index) => linkedInConnectionRecord({ id: `k-${index}`, last_name: `Person ${index + 1}` }));
    serve({ ...companyDetailRoutes(COMPANY), ...summary(400), ...connectionsAt(many) });
    await renderCompanyDetail(COMPANY_ID);

    await screen.findByText("Test Person 1");
    expect(screen.getByText("Test Person 10")).toBeTruthy();
    expect(screen.queryByText("Test Person 11")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.showAll(12) }));
    expect(await screen.findByText("Test Person 12")).toBeTruthy();
    expect(screen.queryByRole("button", { name: MESSAGES.showAll(12) })).toBeNull();
  });

  it("says it could not check when the summary fails, and checks again on Try again", async () => {
    let fails = true;
    serve({
      ...companyDetailRoutes(COMPANY),
      "GET /linkedin-connections/summary": () => (fails ? { status: 500 } : { status: 200, data: { count: 40, imported_at: "2026-10-01T00:00:00Z" } }),
      ...connectionsAt([ADA]),
    });
    await renderCompanyDetail(COMPANY_ID);

    expect(await screen.findByText(MESSAGES.atCompanyFailed)).toBeTruthy();
    fails = false;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.retry, ...SHOWN }));
    expect(await screen.findByText("Test Person 1")).toBeTruthy();
    expect(screen.queryByText(MESSAGES.atCompanyFailed)).toBeNull();
  });

  it("says it could not load the list under its heading, and loads it again on Try again", async () => {
    let fails = true;
    serve({
      ...companyDetailRoutes(COMPANY),
      ...summary(40),
      [`GET /companies/${COMPANY_ID}/connections`]: () => (fails ? { status: 500 } : { status: 200, data: { items: [ADA], total: 1 } }),
    });
    await renderCompanyDetail(COMPANY_ID);

    expect(await screen.findByText(MESSAGES.atCompanyFailed)).toBeTruthy();
    expect(screen.getByText(TITLE)).toBeTruthy();
    fails = false;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.retry }));
    expect(await screen.findByText("Test Person 1")).toBeTruthy();
  });
});

describe("connections at the company, on the application screen", () => {
  it("saves a tracked connection to that application", async () => {
    const sent = serve({
      ...applicationDetailRoutes(APPLICATION),
      [`GET /companies/${COMPANY_ID}`]: () => ({ status: 200, data: COMPANY }),
      ...summary(40),
      ...connectionsAt([ADA]),
      "POST /linkedin-connections/k-1/track": () => ({ status: 201, data: personRecord({ id: "p-1", company_id: COMPANY_ID, application_id: APPLICATION.id }) }),
    });
    await renderApplicationDetail(APPLICATION.id);
    await screen.findByText("Test Person 1");

    await fireEvent.press(trackButton("Test Person 1"));
    expect(await screen.findByText(MESSAGES.trackedToast)).toBeTruthy();
    expect(sent.find(({ route }) => route === "POST /linkedin-connections/k-1/track")?.body).toEqual({ company_id: COMPANY_ID, application_id: APPLICATION.id });
  });

  it("names the company in the heading, or 'this company' while its name is not known", async () => {
    serve({
      ...applicationDetailRoutes(APPLICATION),
      [`GET /companies/${COMPANY_ID}`]: () => ({ status: 500 }),
      ...summary(40),
      ...connectionsAt([ADA]),
    });
    await renderApplicationDetail(APPLICATION.id);

    expect(await screen.findByText(MESSAGES.atCompany(PERSON_MESSAGES.thisCompany))).toBeTruthy();
  });
});
