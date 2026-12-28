import api from "@platform/core/lib/api";
import type { FormSkeletonField } from "@platform/mobile";
import { screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import {
  CHANNEL_LISTING_FORM_SKELETON,
  EDIT_WELCOME_MANUAL_FORM_SKELETON,
  LEASE_TEMPLATE_FORM_SKELETON,
  LISTING_FORM_SKELETON,
  MARKET_RATE_FORM_SKELETON,
  MORTGAGE_FORM_SKELETON,
  NEW_WELCOME_MANUAL_FORM_SKELETON,
  POLICY_FORM_SKELETON,
  PROPERTY_FORM_SKELETON,
  UTILITY_PLAN_FORM_SKELETON,
  VENDOR_FORM_SKELETON,
} from "../src/constants/formSkeletons";
import PolicyForm from "../src/features/insurance/PolicyForm";
import LeaseTemplateFormScreen from "../src/features/leaseTemplates/LeaseTemplateFormScreen";
import ListingFormScreen from "../src/features/listings/ListingFormScreen";
import ChannelListingFormScreen from "../src/features/listings/ChannelListingFormScreen";
import MortgageForm from "../src/features/mortgages/MortgageForm";
import PropertyFormScreen from "../src/features/properties/PropertyFormScreen";
import MarketRateForm from "../src/features/utilityPlans/MarketRateForm";
import UtilityPlanForm from "../src/features/utilityPlans/UtilityPlanForm";
import VendorFormScreen from "../src/features/vendors/VendorFormScreen";
import WelcomeManualFormScreen from "../src/features/welcomeManuals/WelcomeManualFormScreen";
import { aBenchmark } from "../test-support/aMarketRateBenchmark";
import { aUtilityPlanDetail } from "../test-support/aUtilityPlanDetail";
import { aManual } from "../test-support/aWelcomeManual";
import { aListing, startListingsServer } from "../test-support/listingsServer";
import { aChannelListing, aMortgage, aPolicyDetail, aProperty, aVendor } from "../test-support/aFormRecords";
import { listedFormShape, renderedFormShape } from "../test-support/formSkeletonParity";
import { renderScreen, resetSignedInStore } from "../test-support/renderScreen";

jest.mock("expo-router", () => ({
  useIsFocused: () => false, useFocusEffect: () => undefined,
  usePreventRemove: () => undefined,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => true },
}));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn(), launchCameraAsync: jest.fn(), requestCameraPermissionsAsync: jest.fn() }));
jest.mock("expo-image-manipulator", () => ({ SaveFormat: { JPEG: "jpeg" }, ImageManipulator: { manipulate: jest.fn() } }));
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const originalAdapter = api.defaults.adapter;

beforeEach(() => {
  resetSignedInStore();
  api.defaults.adapter = (() => new Promise(() => undefined)) as never;
});
afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

/** Each case is a form as its screen draws it for an existing record, and the skeleton that stands in for it. */
const CASES: readonly (readonly [string, ReactElement, readonly FormSkeletonField[]])[] = [
  ["vendor", <VendorFormScreen key="vendor" original={aVendor()} />, VENDOR_FORM_SKELETON],
  ["property", <PropertyFormScreen key="property" original={aProperty()} />, PROPERTY_FORM_SKELETON],
  ["mortgage", <MortgageForm key="mortgage" original={aMortgage()} />, MORTGAGE_FORM_SKELETON],
  ["policy", <PolicyForm key="policy" policy={aPolicyDetail()} />, POLICY_FORM_SKELETON],
  [
    "utility plan",
    <UtilityPlanForm key="utility" original={aUtilityPlanDetail({ has_bill_credit: false, rate_type: "fixed", service_type: "electricity" })} />,
    UTILITY_PLAN_FORM_SKELETON,
  ],
  ["channel link", <ChannelListingFormScreen available={[]} key="channel" listingId="l1" original={aChannelListing()} />, CHANNEL_LISTING_FORM_SKELETON],
  ["new welcome manual", <WelcomeManualFormScreen key="new-manual" original={null} />, NEW_WELCOME_MANUAL_FORM_SKELETON],
  ["edit welcome manual", <WelcomeManualFormScreen key="edit-manual" original={aManual()} />, EDIT_WELCOME_MANUAL_FORM_SKELETON],
  ["new lease template", <LeaseTemplateFormScreen key="lease" />, LEASE_TEMPLATE_FORM_SKELETON],
  ["market rate", <MarketRateForm existing={aBenchmark({ service_type: "internet", rate_cents_per_kwh: null, monthly_cents: 6000 })} key="rate" serviceType="internet" />, MARKET_RATE_FORM_SKELETON],
];

describe("each form's skeleton draws what the form draws", () => {
  it.each(CASES)("%s: the same labels in order, text boxes, switches, buttons, facts and notes", async (_name, form, skeleton) => {
    await renderScreen(form);

    expect(listedFormShape(skeleton)).toEqual(renderedFormShape(screen.toJSON()));
  });

  it("listing: the same, once its property picker has loaded the properties", async () => {
    startListingsServer();
    await renderScreen(<ListingFormScreen original={aListing({ pets_on_premises: false })} />);
    await screen.findByLabelText(/^Property/);

    expect(listedFormShape(LISTING_FORM_SKELETON)).toEqual(renderedFormShape(screen.toJSON()));
  });
});
