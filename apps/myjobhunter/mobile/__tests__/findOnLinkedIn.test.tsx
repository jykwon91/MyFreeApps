import { LINKEDIN_SEARCH_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInSearchMessages";
import { baseApi } from "@platform/core/store/baseApi";
import { LINK_MESSAGES } from "@platform/mobile";
import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { Linking } from "react-native";
import { PHONE_LINKEDIN_MESSAGES as PHONE } from "../src/constants/linkedIn";
import FindOnLinkedInScreenSkeleton from "../src/features/linkedin/FindOnLinkedInScreenSkeleton";
import { store } from "../src/lib/store";
import { applicationDetailRecord } from "../test-support/applicationDetailRecord";
import { applicationDetailRoutes } from "../test-support/applicationDetailRoutes";
import { companyDetailRoutes } from "../test-support/companyDetailRoutes";
import { companyRecord } from "../test-support/companyRecord";
import { educationRecord } from "../test-support/educationRecord";
import { heldReplies } from "../test-support/heldReplies";
import { renderApplicationDetail } from "../test-support/renderApplicationDetail";
import { renderCompanyDetail } from "../test-support/renderCompanyDetail";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { storeSession } from "@platform/mobile/test-support/storedSession";
import { SHOWN } from "@platform/mobile/test-support/shown";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-router", () => jest.requireActual("../test-support/mockExpoRouterWithLeaveGuard").mockExpoRouterWithLeaveGuard);

const COMPANY_ID = "c-1";
const COMPANY = companyRecord({ id: COMPANY_ID, name: "Test Company 1" });
const APPLICATION = applicationDetailRecord({ id: "app-1", company_id: COMPANY_ID, role_title: "Staff Engineer" });
const SCHOOL = educationRecord({ id: "ed-1", school: "Test University" });
const SEARCH_URL = "https://www.linkedin.com/search/results/people/?keywords=";

const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
const schools = (items = [SCHOOL]) => ({ "GET /education": () => ({ status: 200, data: { items, total: items.length } }) });
const searchButton = (label: string) => screen.getByRole("button", { name: MESSAGES.searchFor(label) });
const wordsFor = (label: string) => `"Test Company 1" ${label}`;

beforeEach(() => {
  storedItems.clear();
  storeSession();
  jest.clearAllMocks();
  openURL.mockResolvedValue(undefined);
  store.dispatch(baseApi.util.resetApiState());
});

describe("Find on LinkedIn on the company screen", () => {
  it("offers the website's searches, and a press opens that search on LinkedIn without any request to LinkedIn", async () => {
    const sent = serve({ ...companyDetailRoutes(COMPANY), [`GET /companies/${COMPANY_ID}`]: () => ({ status: 200, data: COMPANY }), ...schools() });
    await renderCompanyDetail(COMPANY_ID);

    expect(await screen.findByText(MESSAGES.heading)).toBeTruthy();
    expect(screen.getByText(MESSAGES.hint)).toBeTruthy();
    for (const label of [MESSAGES.recruiters, MESSAGES.engineeringManagers, MESSAGES.alumni("Test University"), MESSAGES.everyone]) {
      expect(screen.getByLabelText(label)).toBeTruthy();
    }
    // No role without an application.
    expect(screen.queryByLabelText(MESSAGES.sameRole)).toBeNull();
    expect(screen.getByLabelText(MESSAGES.recruiters).props.value).toBe(wordsFor("recruiter"));

    await fireEvent.press(searchButton(MESSAGES.recruiters));
    await waitFor(() => expect(openURL).toHaveBeenCalledTimes(1));
    expect(openURL).toHaveBeenCalledWith(`${SEARCH_URL}${encodeURIComponent(wordsFor("recruiter"))}`);
    expect(sent.filter(({ route }) => route.includes("linkedin.com"))).toHaveLength(0);
  });

  it("opens the words as edited, and cannot search once they are cleared", async () => {
    serve({ ...companyDetailRoutes(COMPANY), ...schools() });
    await renderCompanyDetail(COMPANY_ID);
    await screen.findByText(MESSAGES.heading);

    await fireEvent.changeText(screen.getByLabelText(MESSAGES.everyone), "Test Company 1 designer");
    await fireEvent.press(searchButton(MESSAGES.everyone));
    await waitFor(() => expect(openURL).toHaveBeenCalledWith(`${SEARCH_URL}${encodeURIComponent("Test Company 1 designer")}`));
    // Another search keeps its own words.
    expect(screen.getByLabelText(MESSAGES.recruiters).props.value).toBe(wordsFor("recruiter"));

    await fireEvent.changeText(screen.getByLabelText(MESSAGES.everyone), "   ");
    expect(searchButton(MESSAGES.everyone).props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(searchButton(MESSAGES.everyone));
    expect(openURL).toHaveBeenCalledTimes(1);
  });

  it("searches from the keyboard's search key, and keeps the Search button as wide while it opens as before", async () => {
    serve({ ...companyDetailRoutes(COMPANY), ...schools() });
    await renderCompanyDetail(COMPANY_ID);
    await screen.findByText(MESSAGES.heading);

    const words = screen.getByLabelText(MESSAGES.recruiters);
    expect(words.props.returnKeyType).toBe("search");
    expect(StyleSheet.flatten(searchButton(MESSAGES.recruiters).props.style).minWidth).toBe(PHONE.searchButtonMinWidth);
    await fireEvent(words, "submitEditing");
    await waitFor(() => expect(openURL).toHaveBeenCalledWith(`${SEARCH_URL}${encodeURIComponent(wordsFor("recruiter"))}`));
  });

  it("says so on the screen when the phone cannot open LinkedIn", async () => {
    openURL.mockRejectedValue(new Error("no handler"));
    serve({ ...companyDetailRoutes(COMPANY), ...schools() });
    await renderCompanyDetail(COMPANY_ID);
    await screen.findByText(MESSAGES.heading);

    await fireEvent.press(searchButton(MESSAGES.recruiters));
    expect(await screen.findByText(LINK_MESSAGES.couldntOpen)).toBeTruthy();
    // The press is over: Search can be pressed again.
    await waitFor(() => expect(searchButton(MESSAGES.recruiters).props.accessibilityState.disabled).toBe(false));
  });

  it("shows rows shaped like the searches while the schools load, in the screen's skeleton and in the section", async () => {
    const held = heldReplies();
    serve({ ...companyDetailRoutes(COMPANY), "GET /education": held.route });
    await renderCompanyDetail(COMPANY_ID);

    expect(await screen.findByTestId("linkedin-searches-skeleton", SHOWN)).toBeTruthy();
    expect(screen.getAllByTestId("linkedin-search-skeleton-row", SHOWN).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText(MESSAGES.recruiters)).toBeNull();

    await held.answer(0, { status: 200, data: { items: [SCHOOL], total: 1 } });
    expect(await screen.findByLabelText(MESSAGES.alumni("Test University"))).toBeTruthy();
    expect(screen.queryByTestId("linkedin-searches-skeleton", SHOWN)).toBeNull();
  });

  it("keeps the other searches when the schools fail, and brings the alumni searches in on retry", async () => {
    let fails = true;
    serve({
      ...companyDetailRoutes(COMPANY),
      "GET /education": () => (fails ? { status: 500 } : { status: 200, data: { items: [SCHOOL], total: 1 } }),
    });
    await renderCompanyDetail(COMPANY_ID);

    expect(await screen.findByText(MESSAGES.schoolsFailed)).toBeTruthy();
    expect(screen.getByLabelText(MESSAGES.recruiters)).toBeTruthy();
    expect(screen.queryByLabelText(MESSAGES.alumni("Test University"))).toBeNull();

    fails = false;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.retry }));
    expect(await screen.findByLabelText(MESSAGES.alumni("Test University"))).toBeTruthy();
    expect(screen.queryByText(MESSAGES.schoolsFailed)).toBeNull();
  });
});

describe("Find on LinkedIn in the screens' own skeletons", () => {
  it("is drawn in the company screen's skeleton while the company loads", async () => {
    const held = heldReplies();
    serve({ ...companyDetailRoutes(COMPANY), [`GET /companies/${COMPANY_ID}`]: held.route });
    await renderCompanyDetail(COMPANY_ID);

    expect(await screen.findByTestId("company-detail-skeleton", SHOWN)).toBeTruthy();
    expect(screen.getByTestId("skeleton-find-on-linkedin", SHOWN)).toBeTruthy();
    expect(screen.getAllByTestId("linkedin-search-skeleton-row", SHOWN).length).toBeGreaterThan(0);
    await held.answerAll({ status: 200, data: COMPANY });
  });

  it("is drawn in the application screen's skeleton while the application loads", async () => {
    const held = heldReplies();
    serve({ ...applicationDetailRoutes(APPLICATION), [`GET /applications/${APPLICATION.id}`]: held.route });
    await renderApplicationDetail(APPLICATION.id);

    expect(await screen.findByTestId("application-detail-skeleton", SHOWN)).toBeTruthy();
    expect(screen.getByTestId("skeleton-find-on-linkedin", SHOWN)).toBeTruthy();
    await held.answerAll({ status: 200, data: APPLICATION });
  });
});

describe("Find on LinkedIn on the application screen", () => {
  it("adds the search for the role, from the application's title", async () => {
    serve({ ...applicationDetailRoutes(APPLICATION), [`GET /companies/${COMPANY_ID}`]: () => ({ status: 200, data: COMPANY }), ...schools() });
    await renderApplicationDetail(APPLICATION.id);

    expect(await screen.findByText(MESSAGES.heading)).toBeTruthy();
    expect(screen.getByLabelText(MESSAGES.sameRole).props.value).toBe(`"Test Company 1" "Staff Engineer"`);
    await fireEvent.press(searchButton(MESSAGES.sameRole));
    await waitFor(() => expect(openURL).toHaveBeenCalledWith(`${SEARCH_URL}${encodeURIComponent(`"Test Company 1" "Staff Engineer"`)}`));
  });

  it("leaves the section out when the company's name cannot be loaded, as the website does", async () => {
    serve({ ...applicationDetailRoutes(APPLICATION), [`GET /companies/${COMPANY_ID}`]: () => ({ status: 500 }), ...schools() });
    await renderApplicationDetail(APPLICATION.id);

    expect(await screen.findByTestId("application-detail")).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("skeleton-find-on-linkedin", SHOWN)).toBeNull());
    expect(screen.queryByText(MESSAGES.heading)).toBeNull();
  });
});

describe("the Find on LinkedIn skeleton at a large text size", () => {
  afterEach(() => setFontScale(1));

  it("draws its label and hint placeholders taller as the text grows, so the section does not jump when it loads", async () => {
    const heights = async (scale: number) => {
      setFontScale(scale);
      const { unmount } = await render(<FindOnLinkedInScreenSkeleton />);
      const rows = screen.getAllByTestId("linkedin-search-skeleton-row", SHOWN);
      const label = StyleSheet.flatten(rows[0].children[0] && (rows[0].children[0] as { props: { style: object } }).props.style).height as number;
      const section = StyleSheet.flatten((screen.getByTestId("skeleton-find-on-linkedin", SHOWN).children[0] as { children: { props: { style: object } }[] }).children[1].props.style).height as number;
      unmount();
      return { label, hint: section };
    };
    const normal = await heights(1);
    const large = await heights(2);

    expect(large.label).toBeGreaterThan(normal.label);
    expect(large.hint).toBeGreaterThan(normal.hint);
  });
});
