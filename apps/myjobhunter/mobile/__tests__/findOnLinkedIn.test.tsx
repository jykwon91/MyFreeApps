/** "Find on LinkedIn": on a company, an application, and behind a Discovery posting's People button. */
import { baseApi } from "@platform/core/store/baseApi";
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { DISCOVER_PEOPLE_MESSAGES as DISCOVER_PEOPLE } from "@myjobhunter/api-client/constants/discoverPeopleMessages";
import { LINKEDIN_SEARCH_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInSearchMessages";
import { PERSON_MESSAGES as PEOPLE } from "@myjobhunter/api-client/constants/personMessages";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { fieldLabel } from "@platform/mobile/test-support/fieldLabelPattern";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { storeSession } from "@platform/mobile/test-support/storedSession";
import { Linking } from "react-native";
import { DISCOVERED_JOB_MESSAGES as CARD } from "../src/constants/discoveredJob";
import { store } from "../src/lib/store";
import { applicationDetailRecord } from "../test-support/applicationDetailRecord";
import { applicationDetailRoutes } from "../test-support/applicationDetailRoutes";
import { companyDetailRoutes } from "../test-support/companyDetailRoutes";
import { companyRecord } from "../test-support/companyRecord";
import { discoveredJobRecord } from "../test-support/discoveredJobRecord";
import { discoverRoutes } from "../test-support/discoverRoutes";
import { educationRecord } from "../test-support/educationRecord";
import { renderApplicationDetail } from "../test-support/renderApplicationDetail";
import { renderCompanyDetail } from "../test-support/renderCompanyDetail";
import { renderDiscover } from "../test-support/renderDiscover";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("@react-native-community/datetimepicker", () => {
  const { View } = jest.requireActual("react-native");
  return { __esModule: true, default: View, DateTimePickerAndroid: { open: jest.fn() } };
});
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("expo-router", () => ({ router: { back: jest.fn(), canGoBack: () => true, push: jest.fn() }, usePreventRemove: jest.fn() }));

const SEARCH = "https://www.linkedin.com/search/results/people/?keywords=";
const COMPANY = companyRecord({ id: "c-1", name: "Acme" });
const APPLICATION = applicationDetailRecord({ id: "app-1", company_id: COMPANY.id, role_title: "Staff Engineer" });
const SCHOOL = educationRecord({ id: "edu-1", school: "State University" });
const EDUCATION = { "GET /education": () => ({ status: 200, data: { items: [SCHOOL], total: 1 } }) };

const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);

beforeEach(() => {
  storedItems.clear();
  storeSession();
  jest.clearAllMocks();
  store.dispatch(baseApi.util.resetApiState());
});

const searchButton = (label: string) => screen.getByRole("button", { name: MESSAGES.searchFor(label) });
const words = (label: string) => screen.getByLabelText(fieldLabel(label));

it("opens a company's searches only on a press, with the words as edited", async () => {
  serve({ ...companyDetailRoutes(COMPANY), ...EDUCATION });
  await renderCompanyDetail(COMPANY.id);

  expect(await screen.findByDisplayValue('"Acme" "State University"')).toBeOnTheScreen();
  expect(screen.queryByLabelText(fieldLabel(MESSAGES.sameRole))).toBeNull();
  expect(openURL).not.toHaveBeenCalled();

  await fireEvent.changeText(words(MESSAGES.recruiters), "talent partner");
  await fireEvent.press(searchButton(MESSAGES.recruiters));

  await waitFor(() => expect(openURL).toHaveBeenCalledWith(`${SEARCH}talent%20partner`));
});

it("can't open a search with no words", async () => {
  serve(companyDetailRoutes(COMPANY));
  await renderCompanyDetail(COMPANY.id);

  await fireEvent.changeText(await screen.findByLabelText(fieldLabel(MESSAGES.recruiters)), "");

  expect(searchButton(MESSAGES.recruiters)).toBeDisabled();
});

it("searches the role applied for on an application", async () => {
  serve({ ...applicationDetailRoutes(APPLICATION), ...EDUCATION });
  await renderApplicationDetail(APPLICATION.id);

  expect(await screen.findByDisplayValue('"Stripe" "Staff Engineer"')).toBeOnTheScreen();
});

it("opens a posting's company people and searches from its People button", async () => {
  const job = discoveredJobRecord({ id: "job-1", title: "Backend Engineer", company_name: "Acme" });
  const sent = serve({
    ...discoverRoutes([], [{ ...job, saved_at: "2026-11-01T00:00:00Z" }]),
    ...EDUCATION,
    "POST /discover/jobs/job-1/company": () => ({ status: 200, data: COMPANY }),
    "GET /people": () => ({ status: 200, data: { items: [], total: 0 } }),
  });
  await renderDiscover();
  await fireEvent.press(await screen.findByRole("tab", { name: "Saved" }));

  await fireEvent.press(await screen.findByRole("button", { name: CARD.actionFor(DISCOVER_PEOPLE.button, job.title, job.company_name) }));

  const sheet = within(await screen.findByTestId("discover-people-sheet"));
  expect(sheet.getByRole("header", { name: DISCOVER_PEOPLE.title("Acme") })).toBeOnTheScreen();
  expect(await sheet.findByDisplayValue('"Acme" "Backend Engineer"')).toBeOnTheScreen();
  expect(await sheet.findByText(PEOPLE.empty)).toBeOnTheScreen();
  expect(sent.filter(({ route }) => route === "POST /discover/jobs/job-1/company")).toHaveLength(1);

  await fireEvent.press(sheet.getByRole("button", { name: DISCOVER_PEOPLE.close }));
  await waitFor(() => expect(screen.queryByTestId("discover-people-sheet")).toBeNull());
  expect(openURL).not.toHaveBeenCalled();
});

it("says so, and opens nothing, when the company can't be linked", async () => {
  const job = discoveredJobRecord({ id: "job-1", title: "Backend Engineer", company_name: "Acme" });
  serve({
    ...discoverRoutes([], [{ ...job, saved_at: "2026-11-01T00:00:00Z" }]),
    "POST /discover/jobs/job-1/company": () => ({ status: 422, data: { detail: "No company name" } }),
  });
  await renderDiscover();
  await fireEvent.press(await screen.findByRole("tab", { name: "Saved" }));

  await fireEvent.press(await screen.findByRole("button", { name: CARD.actionFor(DISCOVER_PEOPLE.button, job.title, job.company_name) }));

  expect(await screen.findByText("No company name")).toBeOnTheScreen();
  expect(screen.queryByTestId("discover-people-sheet")).toBeNull();
});
