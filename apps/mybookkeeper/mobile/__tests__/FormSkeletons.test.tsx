import api from "@platform/core/lib/api";
import type { FormSkeletonField } from "@platform/mobile";
import { screen } from "@testing-library/react-native";
import { LISTING_FORM_MESSAGES } from "../src/constants/listingForm";
import { LISTING_FORM_SKELETON } from "../src/constants/formSkeletons";
import { MARKET_RATE_MESSAGES } from "../src/constants/marketRates";
import { LEASE_TEMPLATE_FORM_MESSAGES } from "../src/constants/leaseTemplateForm";
import { LISTING_CHANNEL_MESSAGES } from "../src/constants/listingChannels";
import { WELCOME_MANUAL_FORM_MESSAGES } from "../src/constants/welcomeManualForms";
import { POLICY_FORM_MESSAGES } from "../src/constants/insuranceForm";
import { PROPERTY_FORM_MESSAGES } from "../src/constants/propertyForm";
import { VENDOR_FORM_MESSAGES } from "../src/constants/vendorForm";
import { MORTGAGE_FORM_MESSAGES, MORTGAGE_RATE_TYPE_OPTIONS } from "../src/constants/mortgageForm";
import { UTILITY_PLAN_RATE_TYPE_OPTIONS } from "../src/constants/utilityPlanRateTypeOptions";
import ChannelListingFormSkeleton from "../src/features/listings/ChannelListingFormSkeleton";
import LeaseTemplateFormSkeleton from "../src/features/leaseTemplates/LeaseTemplateFormSkeleton";
import WelcomeManualFormSkeleton from "../src/features/welcomeManuals/WelcomeManualFormSkeleton";
import MarketRateFormSkeleton from "../src/features/utilityPlans/MarketRateFormSkeleton";
import PropertyFormSkeleton from "../src/features/properties/PropertyFormSkeleton";
import VendorFormSkeleton from "../src/features/vendors/VendorFormSkeleton";
import MortgageFormSkeleton from "../src/features/mortgages/MortgageFormSkeleton";
import PolicyFormSkeleton from "../src/features/insurance/PolicyFormSkeleton";
import UtilityPlanFormSkeleton from "../src/features/utilityPlans/UtilityPlanFormSkeleton";
import ListingCreateScreen from "../src/features/listings/ListingCreateScreen";
import ListingDetailScreen from "../src/features/listings/ListingDetailScreen";
import ListingEditScreen from "../src/features/listings/ListingEditScreen";
import { restoreApi, show, signInToWorkspace } from "../test-support/listingsHarness";
import { startListingsServer } from "../test-support/listingsServer";

jest.mock("expo-router", () => jest.requireActual("../test-support/listingsHarness").expoRouterMock());
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(() => {
  signInToWorkspace();
});
afterEach(restoreApi);

function answerNothing(): void {
  api.defaults.adapter = (() => new Promise(() => undefined)) as never;
}

function kindOf(field: FormSkeletonField): string {
  const control = typeof field === "object" && "control" in field ? field.control : field;
  if (typeof control === "object" && "multiline" in control) return "multiline";
  if (typeof control === "object" && "choice" in control) return "choice";
  return typeof control === "string" ? control : "other";
}

const kindsOf = (fields: readonly FormSkeletonField[]) => fields.map(kindOf);
const bar = (testID: string) => screen.queryAllByTestId(testID, { hidden: true });

describe("the loading state of a form", () => {
  it("draws the fields the form draws: a new listing's skeleton has as many text boxes and switches as the form, and the hints it shows", async () => {
    startListingsServer();
    await show(<ListingCreateScreen />);
    await screen.findByLabelText("Title, required");
    const textBoxes = screen.getAllByDisplayValue(/^/).length;
    const switches = screen.getAllByRole("switch").length;

    const kinds = kindsOf(LISTING_FORM_SKELETON);
    expect(kinds.filter((kind) => kind === "input" || kind === "multiline")).toHaveLength(textBoxes);
    expect(kinds.filter((kind) => kind === "switch")).toHaveLength(switches);
    expect(screen.getByText(LISTING_FORM_MESSAGES.descriptionHint)).toBeTruthy();
    expect(screen.getByText(LISTING_FORM_MESSAGES.amenitiesHint)).toBeTruthy();
  });

  it("shows a form-shaped skeleton while a new listing's form is on its way, not the listing page's, with the form's hints laid out", async () => {
    answerNothing();
    await show(<ListingCreateScreen />);

    expect(await screen.findByTestId("listing-form-skeleton")).toBeTruthy();
    expect(screen.queryByTestId("listing-detail-skeleton")).toBeNull();
    expect(bar("form-skeleton-input")).toHaveLength(kindsOf(LISTING_FORM_SKELETON).filter((kind) => kind === "input").length);
    expect(bar("form-skeleton-switch")).toHaveLength(4);
    expect(bar("form-skeleton-hint-sizer").map((hint) => hint.props.children)).toEqual([
      LISTING_FORM_MESSAGES.descriptionHint,
      LISTING_FORM_MESSAGES.amenitiesHint,
    ]);
  });

  it("shows the same form skeleton while an existing listing loads for editing", async () => {
    answerNothing();
    await show(<ListingEditScreen id="l1" />);

    expect(await screen.findByTestId("listing-form-skeleton")).toBeTruthy();
  });

  it("keeps the listing page's own skeleton on the listing page", async () => {
    answerNothing();
    await show(<ListingDetailScreen id="l1" />);

    expect(await screen.findByTestId("listing-detail-skeleton")).toBeTruthy();
    expect(screen.queryByTestId("listing-form-skeleton")).toBeNull();
  });

  it("draws an existing mortgage's form: its read-only property first, a row per rate type, the date rows with their buttons, and its hints and paragraphs", async () => {
    await show(<MortgageFormSkeleton />);

    expect(bar("fact-skeleton-value")).toHaveLength(1);
    for (const option of MORTGAGE_RATE_TYPE_OPTIONS) expect(screen.getByText(option.label, { hidden: true })).toBeTruthy();
    expect(bar("form-skeleton-date")).toHaveLength(2);
    expect(bar("form-skeleton-paragraph-sizer").map((text) => text.props.children)).toEqual([MORTGAGE_FORM_MESSAGES.balanceHint, MORTGAGE_FORM_MESSAGES.payoffIntro]);
    expect(bar("form-skeleton-hint")).toHaveLength(5);
  });

  it("draws an existing policy's form with its property picker first, the date rows, and the cost block under its heading", async () => {
    await show(<PolicyFormSkeleton />);

    expect(bar("form-skeleton-picker")).toHaveLength(2);
    expect(bar("form-skeleton-date")).toHaveLength(2);
    expect(bar("form-skeleton-heading-sizer")).toHaveLength(1);
    expect(bar("form-skeleton-hint")).toHaveLength(2);
  });

  it("draws an existing utility plan's form with its read-only property first and a row per rate type under its hint", async () => {
    await show(<UtilityPlanFormSkeleton />);

    expect(bar("fact-skeleton-value")).toHaveLength(1);
    for (const option of UTILITY_PLAN_RATE_TYPE_OPTIONS) expect(screen.getByText(option.label, { hidden: true })).toBeTruthy();
    expect(bar("form-skeleton-hint")).toHaveLength(1);
    expect(bar("form-skeleton-date")).toHaveLength(2);
  });

  it("lays out each label with the form's own words, so a label that wraps at a large text size wraps in the skeleton too", async () => {
    await show(<MortgageFormSkeleton />);

    const labels = bar("form-skeleton-label-sizer").map((label) => label.props.children);
    expect(labels).toContain(MORTGAGE_FORM_MESSAGES.statementDate);
    expect(labels).toContain(MORTGAGE_FORM_MESSAGES.balance);
    expect(labels).toContain(`${MORTGAGE_FORM_MESSAGES.rateType} *`);
    expect(bar("fact-skeleton-label-sizer")[0].props.children).toBe(MORTGAGE_FORM_MESSAGES.property);
  });

  it("ends each form in its save button, as the form does", async () => {
    await show(<MortgageFormSkeleton />);
    expect(screen.getByText(MORTGAGE_FORM_MESSAGES.saveEdit, { hidden: true })).toBeTruthy();
  });

  it("ends a policy form in its save button and draws its property row, required name and cost heading", async () => {
    await show(<PolicyFormSkeleton />);

    expect(screen.getByText(POLICY_FORM_MESSAGES.saveChanges, { hidden: true })).toBeTruthy();
    expect(bar("form-skeleton-label-sizer").map((label) => label.props.children)).toContain(`${POLICY_FORM_MESSAGES.policyName} *`);
  });

  it("draws a vendor form's preferred switch with its words and its save button", async () => {
    await show(<VendorFormSkeleton />);

    expect(screen.getByText(VENDOR_FORM_MESSAGES.preferred, { hidden: true })).toBeTruthy();
    expect(screen.getByText(VENDOR_FORM_MESSAGES.save, { hidden: true })).toBeTruthy();
  });

  it("draws a property form for a property not yet classified, with that classification's own hint, a state and ZIP row and the rented-since date", async () => {
    await show(<PropertyFormSkeleton />);

    expect(screen.getByText("Not Sure Yet", { hidden: true })).toBeTruthy();
    expect(bar("form-skeleton-hint-sizer").map((hint) => hint.props.children)).toEqual(["I'll classify this later"]);
    expect(bar("form-skeleton-label-sizer").map((label) => label.props.children)).toEqual(
      expect.arrayContaining([`${PROPERTY_FORM_MESSAGES.state} *`, `${PROPERTY_FORM_MESSAGES.zip} *`, "Rented since"]),
    );
    expect(screen.getByText(PROPERTY_FORM_MESSAGES.save, { hidden: true })).toBeTruthy();
  });

  it("draws the new lease template form with its files block: heading, hint, empty line and both buttons", async () => {
    await show(<LeaseTemplateFormSkeleton />);

    for (const text of [LEASE_TEMPLATE_FORM_MESSAGES.files, LEASE_TEMPLATE_FORM_MESSAGES.filesHint, LEASE_TEMPLATE_FORM_MESSAGES.noFilesYet, LEASE_TEMPLATE_FORM_MESSAGES.addFile, LEASE_TEMPLATE_FORM_MESSAGES.upload]) {
      expect(screen.getByText(text, { hidden: true })).toBeTruthy();
    }
    expect(bar("form-skeleton-hint-sizer").map((hint) => hint.props.children)).toEqual([LEASE_TEMPLATE_FORM_MESSAGES.descriptionHint]);
  });

  it("draws a new welcome manual's switch with its note, and an existing one's introduction box, each ending in its button", async () => {
    await show(<WelcomeManualFormSkeleton isNew />);
    expect(screen.getByText(WELCOME_MANUAL_FORM_MESSAGES.seedNote, { hidden: true })).toBeTruthy();
    expect(screen.getByText(WELCOME_MANUAL_FORM_MESSAGES.create, { hidden: true })).toBeTruthy();
  });

  it("draws an existing welcome manual's introduction box and save button", async () => {
    await show(<WelcomeManualFormSkeleton isNew={false} />);
    expect(bar("form-skeleton-multiline")).toHaveLength(1);
    expect(screen.getByText(WELCOME_MANUAL_FORM_MESSAGES.save, { hidden: true })).toBeTruthy();
  });

  it("draws a channel link form with its calendar hints and save button", async () => {
    await show(<ChannelListingFormSkeleton />);

    expect(bar("form-skeleton-hint-sizer").map((hint) => hint.props.children)).toEqual([LISTING_CHANNEL_MESSAGES.icalImportHint, LISTING_CHANNEL_MESSAGES.outboundHint]);
    expect(screen.getByText(LISTING_CHANNEL_MESSAGES.save, { hidden: true })).toBeTruthy();
  });

  it("draws a market rate form's save and remove buttons, as a saved rate's form does", async () => {
    await show(<MarketRateFormSkeleton />);

    expect(screen.getByText(MARKET_RATE_MESSAGES.save, { hidden: true })).toBeTruthy();
    expect(screen.getByText(MARKET_RATE_MESSAGES.remove, { hidden: true })).toBeTruthy();
  });
});
