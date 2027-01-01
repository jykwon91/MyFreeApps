/** The people section on an application's and a company's screen: list, add, edit and remove. */
import { baseApi } from "@platform/core/store/baseApi";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { PERSON_NOTES_MAX_LENGTH } from "@myjobhunter/api-client/constants/personFieldLimits";
import { PERSON_MESSAGES as PEOPLE } from "@myjobhunter/api-client/constants/personMessages";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { alertButton } from "@platform/mobile/test-support/alertButton";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { fieldLabel } from "@platform/mobile/test-support/fieldLabelPattern";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { SHOWN } from "@platform/mobile/test-support/shown";
import { storeSession } from "@platform/mobile/test-support/storedSession";
import type { FakeReply } from "@platform/mobile/test-support/types/FakeReply";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { Alert, Linking } from "react-native";
import { PHONE_PEOPLE_MESSAGES as PHONE } from "../src/constants/people";
import { store } from "../src/lib/store";
import { applicationDetailRecord } from "../test-support/applicationDetailRecord";
import { applicationDetailRoutes } from "../test-support/applicationDetailRoutes";
import { companyDetailRoutes } from "../test-support/companyDetailRoutes";
import { companyRecord } from "../test-support/companyRecord";
import { applyPersonPatch, nextPersonVersion, patchFields } from "@myjobhunter/api-client/__tests__/support/personPatch";
import { personRecord } from "../test-support/personRecord";
import { renderApplicationDetail } from "../test-support/renderApplicationDetail";
import { renderCompanyDetail } from "../test-support/renderCompanyDetail";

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

const APP = "app-stripe";
const COMPANY = companyRecord({ id: "c-1", name: "Acme" });
const APPLICATION = applicationDetailRecord({ id: APP, company_id: COMPANY.id });
const SAM = personRecord({
  id: "p-1",
  company_id: COMPANY.id,
  application_id: APP,
  name: "Sam Lee",
  title: "Staff Engineer",
  role: "alumni",
  notes: "Same university",
  email: "sam@acme.com",
  linkedin_url: "https://www.linkedin.com/in/sam/",
});
const ADA = personRecord({ id: "p-2", company_id: COMPANY.id, name: "Ada Byron", linkedin_url: "intent://evil" });

const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);

beforeEach(() => {
  storedItems.clear();
  storeSession();
  jest.clearAllMocks();
  store.dispatch(baseApi.util.resetApiState());
});

/** A company's screen with its people held in memory, so a write shows in the refetch. */
function servePeople(initial: Person[], writes: Record<string, FakeRoute> = {}) {
  let people = [...initial];
  return serve({
    ...companyDetailRoutes(COMPANY),
    "GET /people": () => ({ status: 200, data: { items: people, total: people.length } }),
    "POST /people": (body) => {
      const made = personRecord({ id: "p-new", company_id: COMPANY.id, ...body });
      people = [...people, made];
      return { status: 201, data: made };
    },
    "PATCH /people/p-1": (body) => {
      const { reply, saved } = applyPersonPatch(people[0], body);
      if (saved !== null) people = people.map((entry) => (entry.id === "p-1" ? saved : entry));
      return reply;
    },
    "GET /people/p-1": () => ({ status: 200, data: SAM }),
    "DELETE /people/p-1": () => {
      people = people.filter(({ id }) => id !== "p-1");
      return { status: 204 };
    },
    ...writes,
  });
}

const bodies = (sent: ReturnType<typeof serve>, route: string) => sent.filter((each) => each.route === route).map(({ body }) => patchFields(body));
const openAddSheet = async () => fireEvent.press(await screen.findByRole("button", { name: PEOPLE.add }));
const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(fieldLabel(label)), value);
const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));

describe("the people on an application", () => {
  it("shows every capped field's count against its backend limit from the start", async () => {
    serve(applicationDetailRoutes(APPLICATION, { people: [] }));
    await renderApplicationDetail(APP);
    await openAddSheet();
    const limit = PERSON_NOTES_MAX_LENGTH.toLocaleString("en-US");
    // The person's notes, and the application's own notes field behind the sheet, share a limit.
    expect(screen.getAllByText(`0 / ${limit}`, { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.getAllByText("0 / 200", { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.getByText("0 / 254", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText("0 / 2,048", { includeHiddenElements: true })).toBeTruthy();

    await type(PEOPLE.notesLabel, "Met at a meetup");
    expect(screen.getByText(`15 / ${limit}`, { includeHiddenElements: true })).toBeTruthy();
  });

  it("counts the link and the address as they will be sent, so the count and the too-long check on Save agree", async () => {
    serve(applicationDetailRoutes(APPLICATION, { people: [] }));
    await renderApplicationDetail(APP);
    await openAddSheet();

    await type(PEOPLE.linkedinLabel, `linkedin.com/in/${"a".repeat(2045 - 16)}`);
    expect(screen.getByText("2,053 / 2,048", { includeHiddenElements: true })).toBeTruthy();
    await type(PEOPLE.emailLabel, `Sam Lee <${"b".repeat(250)}>`);
    expect(screen.getByText("250 / 254", { includeHiddenElements: true })).toBeTruthy();
  });

  it("splits this application's people from the others, with title, relationship and note", async () => {
    const sent = serve(applicationDetailRoutes(APPLICATION, { people: [SAM, ADA] }));
    await renderApplicationDetail(APP);

    const sam = await screen.findByTestId("person-p-1");
    expect(within(sam).getByText("Staff Engineer")).toBeTruthy();
    expect(within(sam).getByText("Alumni")).toBeTruthy();
    expect(within(sam).getByText("Same university").props.numberOfLines).toBe(2);
    expect(screen.getByText(PEOPLE.forApplication)).toBeTruthy();
    expect(screen.getByText(PEOPLE.othersAt("Stripe"))).toBeTruthy();
    expect(sent.find(({ route }) => route === "GET /people")?.params).toEqual({ company_id: COMPANY.id });

    await fireEvent.press(within(sam).getByRole("link", { name: PEOPLE.openProfile }));
    expect(openURL).toHaveBeenLastCalledWith(SAM.linkedin_url);
    await fireEvent.press(within(sam).getByRole("link", { name: "sam@acme.com" }));
    expect(openURL).toHaveBeenLastCalledWith("mailto:sam@acme.com");
    // A stored link that isn't safe to open is shown, not opened.
    const ada = screen.getByTestId("person-p-2");
    expect(within(ada).queryAllByRole("link")).toHaveLength(0);
    expect(within(ada).getByText("intent://evil")).toBeTruthy();
  });

  it("adds a new person to the application", async () => {
    const sent = serve({
      ...applicationDetailRoutes(APPLICATION),
      "POST /people": () => ({ status: 201, data: SAM }),
    });
    await renderApplicationDetail(APP);
    await openAddSheet();
    await type(PEOPLE.nameLabel, "  Grace Hopper ");
    // The section's own Add button has the same name, so the sheet's is the last one.
    await fireEvent.press(screen.getAllByRole("button", { name: PEOPLE.add }).at(-1)!);
    await waitFor(() => expect(bodies(sent, "POST /people")).toEqual([{ company_id: COMPANY.id, application_id: APP, name: "Grace Hopper" }]));
  });

  it("says so and offers a retry when the list won't load", async () => {
    serve({ ...applicationDetailRoutes(APPLICATION), "GET /people": () => ({ status: 500 }) });
    await renderApplicationDetail(APP);
    expect(await screen.findByText(PEOPLE.loadFailed)).toBeTruthy();
    expect(screen.getByRole("button", { name: PEOPLE.retry })).toBeTruthy();
  });
});

describe("the people at a company", () => {
  const save = () => fireEvent.press(screen.getAllByRole("button", { name: PEOPLE.add }).at(-1)!);

  it("says when no one is saved", async () => {
    servePeople([]);
    await renderCompanyDetail(COMPANY.id);
    expect(await screen.findByText(PEOPLE.empty)).toBeTruthy();
  });

  it("refuses a blank form and a link that isn't a profile, then adds the person", async () => {
    const sent = servePeople([]);
    await renderCompanyDetail(COMPANY.id);
    await openAddSheet();

    await save();
    expect(await screen.findByText("Add a name, an email or a LinkedIn profile", SHOWN)).toBeTruthy();
    await type(PEOPLE.linkedinLabel, "linkedin.com/company/acme");
    await save();
    expect(await screen.findByText(/Enter a LinkedIn profile link/, SHOWN)).toBeTruthy();
    expect(bodies(sent, "POST /people")).toEqual([]);

    await type(PEOPLE.linkedinLabel, "linkedin.com/in/grace");
    await fireEvent.press(screen.getByRole("radio", { name: "Peer" }));
    await type(PEOPLE.notesLabel, "Met at a meetup");
    await save();

    expect(await screen.findByText(PHONE.added)).toBeTruthy();
    expect(bodies(sent, "POST /people")).toEqual([
      { company_id: COMPANY.id, linkedin_url: "https://linkedin.com/in/grace", role: "peer", notes: "Met at a meetup" },
    ]);
    expect(await screen.findByTestId("person-p-new")).toBeTruthy();
  });

  it("sends only what an edit changed", async () => {
    const sent = servePeople([SAM]);
    await renderCompanyDetail(COMPANY.id);
    await fireEvent.press(await screen.findByRole("button", { name: PEOPLE.editLabel("Sam Lee") }));
    await type(PEOPLE.titleLabel, "");
    await press(PEOPLE.save);

    expect(await screen.findByText(PHONE.updated)).toBeTruthy();
    expect(bodies(sent, "PATCH /people/p-1")).toEqual([{ title: null }]);
  });

  it("shows what changed elsewhere when an edit is refused for that, keeps the rest of the edit, and saves it on the new version", async () => {
    let stored: Person = SAM;
    const sent = servePeople([SAM], {
      "PATCH /people/p-1": (body) => {
        const { reply, saved } = applyPersonPatch(stored, body);
        if (saved !== null) stored = saved;
        return reply;
      },
    });
    await renderCompanyDetail(COMPANY.id);
    await fireEvent.press(await screen.findByRole("button", { name: PEOPLE.editLabel("Sam Lee") }));
    // Changed on another device while the sheet is open.
    stored = { ...SAM, title: "Head of Talent", updated_at: nextPersonVersion() };
    const elsewhere = stored.updated_at;
    await type(PEOPLE.notesLabel, "Met at a meetup");
    await press(PEOPLE.save);

    expect(await screen.findByText(PEOPLE.changedElsewhere)).toBeTruthy();
    expect(screen.getByLabelText(fieldLabel(PEOPLE.titleLabel)).props.value).toBe("Head of Talent");
    expect(screen.getByLabelText(fieldLabel(PEOPLE.notesLabel)).props.value).toBe("Met at a meetup");

    await press(PEOPLE.save);
    expect(await screen.findByText(PHONE.updated)).toBeTruthy();
    const sentOn = sent.filter((each) => each.route === "PATCH /people/p-1").map(({ body }) => body.expected_updated_at);
    expect(sentOn).toEqual([SAM.updated_at, elsewhere]);
    expect(stored).toMatchObject({ title: "Head of Talent", notes: "Met at a meetup" });
  });

  it("offers to open the person who already has that profile, in the same sheet", async () => {
    servePeople([SAM], {
      "POST /people": () => ({
        status: 409,
        data: { detail: { code: "PERSON_ALREADY_SAVED", message: "x", existing_id: "p-1" } },
      }),
    });
    await renderCompanyDetail(COMPANY.id);
    await openAddSheet();
    await type(PEOPLE.linkedinLabel, "linkedin.com/in/sam");
    await save();

    expect(await screen.findByText(PEOPLE.alreadySaved)).toBeTruthy();
    await press(PEOPLE.openExisting);

    expect(await screen.findByText(PEOPLE.editTitle)).toBeTruthy();
    expect(screen.getByLabelText(fieldLabel(PEOPLE.nameLabel)).props.value).toBe("Sam Lee");
  });

  it("shows the server's 422 reason under its field", async () => {
    servePeople([], {
      "POST /people": () => ({ status: 422, data: { detail: [{ loc: ["body", "email"], msg: "Bad domain" }] } }),
    });
    await renderCompanyDetail(COMPANY.id);
    await openAddSheet();
    await type(PEOPLE.emailLabel, "sam@acme.com");
    await save();

    expect(await screen.findByText("Bad domain", SHOWN)).toBeTruthy();
    expect(screen.getByText(PHONE.checkFields)).toBeTruthy();
  });

  it("shows the add in flight at once and holds Cancel until it lands", async () => {
    let answer: (reply: FakeReply) => void = () => undefined;
    servePeople([], { "POST /people": () => new Promise<FakeReply>((resolve) => (answer = resolve)) });
    await renderCompanyDetail(COMPANY.id);
    await openAddSheet();
    await type(PEOPLE.nameLabel, "Sam");
    await save();

    expect(await screen.findByText(PEOPLE.saving)).toBeTruthy();
    expect(screen.getByRole("button", { name: PEOPLE.cancel }).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    await act(async () => answer({ status: 201, data: SAM }));
    expect(await screen.findByText(PHONE.added)).toBeTruthy();
  });

  it("removes a person only after asking", async () => {
    const sent = servePeople([SAM]);
    await renderCompanyDetail(COMPANY.id);
    const remove = await screen.findByRole("button", { name: PEOPLE.removeLabel("Sam Lee") });

    await fireEvent.press(remove);
    expect(alert).toHaveBeenCalledWith(PEOPLE.removeTitle, PEOPLE.removeBody("Sam Lee"), expect.any(Array), expect.anything());
    await act(async () => alertButton(PHONE.keep).onPress?.());
    expect(sent.filter(({ route }) => route === "DELETE /people/p-1")).toHaveLength(0);

    await fireEvent.press(remove);
    await act(async () => alertButton(PEOPLE.remove).onPress?.());
    expect(await screen.findByText(PHONE.removed)).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("person-p-1")).toBeNull());
  });
});
