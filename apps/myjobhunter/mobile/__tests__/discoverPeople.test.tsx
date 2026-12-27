import { DISCOVER_PEOPLE_MESSAGES as PEOPLE } from "@myjobhunter/api-client/constants/discoverPeopleMessages";
import { LINKEDIN_CONNECTION_MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { LINKEDIN_SEARCH_MESSAGES as SEARCH } from "@myjobhunter/api-client/constants/linkedInSearchMessages";
import { PERSON_MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import { baseApi } from "@platform/core/store/baseApi";
import { unsureRepeatableMessage } from "@platform/core/utils/unsureRepeatableMessage";
import { fireEvent, waitFor } from "@testing-library/react-native";
import { screen } from "expo-router/testing-library";
import { COMPANY_DETAIL_MESSAGES } from "../src/constants/companyDetail";
import { PHONE_DISCOVER_PEOPLE_MESSAGES as PHONE } from "../src/constants/discoverPeople";
import { INVALID_LINK_MESSAGES } from "../src/constants/invalidLink";
import { DISCOVERED_JOB_MESSAGES as JOB } from "../src/constants/discoveredJob";
import { store } from "../src/lib/store";
import { companyRecord } from "../test-support/companyRecord";
import { discoveredJobRecord } from "../test-support/discoveredJobRecord";
import { discoverRoutes } from "../test-support/discoverRoutes";
import { discoverySourceRecord } from "../test-support/discoverySourceRecord";
import { heldReplies } from "../test-support/heldReplies";
import { personRecord } from "../test-support/personRecord";
import { renderApp } from "../test-support/renderApp";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { storeSession } from "@platform/mobile/test-support/storedSession";
import { SHOWN } from "@platform/mobile/test-support/shown";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const COMPANY_ID = "11111111-1111-4111-8111-111111111111";
const COMPANY = companyRecord({ id: COMPANY_ID, name: "Test Company 1" });
const POSTING = discoveredJobRecord({ id: "j1", title: "Staff Engineer", company_name: "Test Company 1" });
const SOURCE = discoverySourceRecord({ id: "src-1", name: "Backend roles" });
const peopleButton = () => screen.getByRole("button", { name: JOB.actionFor(PEOPLE.button, "Staff Engineer", "Test Company 1") });

function serveDiscover(jobs = [POSTING], overrides: Record<string, FakeRoute> = {}) {
  return serve({
    ...discoverRoutes([SOURCE], jobs),
    "POST /discover/jobs/j1/company": () => ({ status: 200, data: COMPANY }),
    [`GET /companies/${COMPANY_ID}`]: () => ({ status: 200, data: COMPANY }),
    "GET /people": () => ({ status: 200, data: { items: [personRecord({ id: "p1", company_id: COMPANY_ID, name: "Test Person 1" })], total: 1 } }),
    "GET /education": () => ({ status: 200, data: { items: [], total: 0 } }),
    "GET /linkedin-connections/summary": () => ({ status: 200, data: { count: 0, imported_at: null } }),
    ...overrides,
  });
}

afterAll(() => store.dispatch(baseApi.util.resetApiState()));

beforeEach(() => {
  storedItems.clear();
  storeSession();
  jest.clearAllMocks();
  store.dispatch(baseApi.util.resetApiState());
});

describe("a posting's People button", () => {
  it("links the company, then opens the people there with the searches, including the one for the role", async () => {
    const sent = serveDiscover();
    await renderApp("/discover");
    await screen.findByTestId("discovered-job-j1");

    await fireEvent.press(peopleButton());

    expect(await screen.findByTestId("discover-people")).toBeTruthy();
    expect(screen).toHavePathname(`/discover-people/${COMPANY_ID}`);
    expect(screen).toHaveSearchParams({ companyId: COMPANY_ID, roleTitle: "Staff Engineer" });
    expect(sent.filter(({ route }) => route === "POST /discover/jobs/j1/company")).toHaveLength(1);
    expect(await screen.findByText("Test Person 1")).toBeTruthy();
    expect(screen.getByText(PERSON_MESSAGES.heading)).toBeTruthy();
    expect(await screen.findByLabelText(SEARCH.sameRole)).toBeTruthy();
    expect(screen.getByLabelText(SEARCH.sameRole).props.value).toBe(`"Test Company 1" "Staff Engineer"`);
  });

  it("shows Opening… from the press until the company is linked, and does not link twice", async () => {
    const held = heldReplies();
    const sent = serveDiscover([POSTING], { "POST /discover/jobs/j1/company": held.route });
    await renderApp("/discover");
    await screen.findByTestId("discovered-job-j1");

    await fireEvent.press(peopleButton());
    const busy = await screen.findByRole("button", { name: `${JOB.actionFor(PEOPLE.button, "Staff Engineer", "Test Company 1")}, ${PEOPLE.opening}` });
    expect(busy.props.accessibilityState.busy).toBe(true);
    await fireEvent.press(busy);
    expect(sent.filter(({ route }) => route === "POST /discover/jobs/j1/company")).toHaveLength(1);

    await held.answer(0, { status: 200, data: COMPANY });
    expect(await screen.findByTestId("discover-people")).toBeTruthy();
  });

  it("says why it could not open the people, stays on Discover, and works on the next press", async () => {
    let fails = true;
    serveDiscover([POSTING], {
      "POST /discover/jobs/j1/company": () => (fails ? { status: 500 } : { status: 200, data: COMPANY }),
    });
    await renderApp("/discover");
    await screen.findByTestId("discovered-job-j1");

    await fireEvent.press(peopleButton());
    expect(await screen.findByText(unsureRepeatableMessage("that went through"))).toBeTruthy();
    expect(screen).toHavePathname("/discover");

    fails = false;
    await waitFor(() => expect(peopleButton().props.accessibilityState.busy).toBe(false));
    await fireEvent.press(peopleButton());
    expect(await screen.findByTestId("discover-people")).toBeTruthy();
  });

  it("is not offered in the Dismissed view, where Restore replaces the actions", async () => {
    serveDiscover([discoveredJobRecord({ id: "j2", title: "Staff Engineer", company_name: "Test Company 1", dismissed_at: "2026-11-11T00:00:00Z" })]);
    await renderApp("/discover");
    await fireEvent.press(await screen.findByRole("tab", { name: "Dismissed" }));
    await screen.findByTestId("discovered-job-j2");

    expect(screen.queryByRole("button", { name: JOB.actionFor(PEOPLE.button, "Staff Engineer", "Test Company 1") })).toBeNull();
  });

  it("is drawn in the posting skeleton while the postings load", async () => {
    const held = heldReplies();
    serveDiscover([POSTING], { "GET /discover": held.route });
    await renderApp("/discover");

    // One under each skeleton card, below its two rows of triage buttons.
    const cards = await screen.findAllByTestId("discovered-job-skeleton-card", SHOWN);
    expect(screen.getAllByTestId("people-button-skeleton", SHOWN)).toHaveLength(cards.length);
    await held.answerAll({ status: 200, data: { items: [], total: 0, has_more: false, state: "inbox", scored_count: 0, total_count: 0 } });
  });
});

describe("the You know badge", () => {
  it("names how many first-degree connections work at the posting's company", async () => {
    serveDiscover([discoveredJobRecord({ id: "j1", title: "Staff Engineer", company_name: "Test Company 1", known_connections_count: 3 })]);
    await renderApp("/discover");

    expect(await screen.findByText(LINKEDIN_CONNECTION_MESSAGES.youKnow(3))).toBeTruthy();
  });

  it("is not shown when none work there", async () => {
    serveDiscover();
    await renderApp("/discover");
    await screen.findByTestId("discovered-job-j1");

    expect(screen.queryByText(/You know/)).toBeNull();
  });
});

describe("the people screen's link", () => {
  it("says it can't find the company for an id that isn't a company id, without asking the API", async () => {
    const sent = serveDiscover();
    await renderApp("/discover-people/abc");

    expect(await screen.findByRole("header", { name: INVALID_LINK_MESSAGES.heading })).toBeTruthy();
    expect(sent.filter(({ route }) => route.startsWith("GET /people"))).toEqual([]);
  });
});

describe("the people screen's company", () => {
  it("names the company from the company itself, not from the link", async () => {
    serveDiscover();
    await renderApp(`/discover-people/${COMPANY_ID}?roleTitle=Staff%20Engineer&companyName=Crafted%20Name`);

    expect(await screen.findByTestId("discover-people")).toBeTruthy();
    expect(screen.getByLabelText(SEARCH.everyone).props.value).toContain("Test Company 1");
    expect(screen.queryByDisplayValue(/Crafted Name/)).toBeNull();
  });

  it("says it can't find a company the user does not have, with no People list and no searches", async () => {
    const sent = serveDiscover([POSTING], { [`GET /companies/${COMPANY_ID}`]: () => ({ status: 404, data: { detail: "Company not found" } }) });
    await renderApp(`/discover-people/${COMPANY_ID}`);

    expect(await screen.findByText(PHONE.cantFind)).toBeTruthy();
    expect(screen.queryByTestId("discover-people")).toBeNull();
    expect(screen.queryByLabelText(SEARCH.everyone)).toBeNull();
    expect(screen.queryByRole("button", { name: PERSON_MESSAGES.add })).toBeNull();
    expect(sent.filter(({ route }) => route === "POST /people")).toEqual([]);
  });

  it("draws the screen's skeleton while the company loads", async () => {
    const held = heldReplies();
    serveDiscover([POSTING], { [`GET /companies/${COMPANY_ID}`]: held.route });
    await renderApp(`/discover-people/${COMPANY_ID}`);

    expect(await screen.findByTestId("discover-people-skeleton", SHOWN)).toBeTruthy();
    expect(screen.getByTestId("skeleton-find-on-linkedin", SHOWN)).toBeTruthy();
    await held.answer(0, { status: 200, data: COMPANY });
    expect(await screen.findByTestId("discover-people")).toBeTruthy();
  });

  it("offers a retry when the company cannot be read, and opens the people once it can", async () => {
    let fails = true;
    serveDiscover([POSTING], { [`GET /companies/${COMPANY_ID}`]: () => (fails ? { status: 500 } : { status: 200, data: COMPANY }) });
    await renderApp(`/discover-people/${COMPANY_ID}`);

    const retry = await screen.findByRole("button", { name: COMPANY_DETAIL_MESSAGES.tryAgain });
    fails = false;
    await fireEvent.press(retry);
    expect(await screen.findByTestId("discover-people")).toBeTruthy();
  });
});
