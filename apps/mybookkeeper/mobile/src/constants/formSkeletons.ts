import { CLASSIFICATION_CHOICES } from "@mybookkeeper/api-client/constants/propertyClassificationChoices";
import { RENTED_SINCE_MESSAGES } from "@mybookkeeper/api-client/constants/rentedSince";
import { UTILITY_PLAN_RATE_TYPE_HINTS } from "@mybookkeeper/api-client/constants/utilityPlanRateTypes";
import { EMPTY_UTILITY_PLAN_FORM } from "@mybookkeeper/api-client/utils/utilityPlanForm";
import { MULTILINE_FIELD_MIN_HEIGHT } from "@platform/mobile";
import type { FormSkeletonControl, FormSkeletonField } from "@platform/mobile";
import { POLICY_FORM_MESSAGES } from "./insuranceForm";
import { LEASE_TEMPLATE_DESCRIPTION_MIN_HEIGHT, LEASE_TEMPLATE_FORM_MESSAGES } from "./leaseTemplateForm";
import { LISTING_CHANNEL_MESSAGES } from "./listingChannels";
import { LISTING_FORM_MESSAGES, LISTING_PROPERTY_CHOICE } from "./listingForm";
import { MARKET_RATE_MESSAGES } from "./marketRates";
import { MORTGAGE_FORM_MESSAGES, MORTGAGE_RATE_TYPE_OPTIONS } from "./mortgageForm";
import { PROPERTY_FORM_MESSAGES } from "./propertyForm";
import { UTILITY_PLAN_FORM_MESSAGES } from "./utilityPlanForm";
import { UTILITY_PLAN_RATE_TYPE_OPTIONS } from "./utilityPlanRateTypeOptions";
import { VENDOR_FORM_MESSAGES } from "./vendorForm";
import { WELCOME_MANUAL_FORM_MESSAGES, WELCOME_MANUAL_INTRO_MIN_HEIGHT } from "./welcomeManualForms";

/**
 * The fields each create/edit form draws from the top, as its screen lays them out, for the skeleton shown while it
 * loads. Labels, hints and paragraphs carry the form's own words, so they wrap to the same lines at any text size, and
 * each form ends in its save button. Where an existing record's form differs from the add form (a read-only property
 * up top), it is the edit form that is drawn: the add form's loading state is only the write-access check, which is
 * over before it shows. A field that shows only after another is set is left off, and so is what depends on the
 * record's own data (an investment property's rental type and depreciation, a saved purchase price's note): a record
 * that has them is taller than its skeleton.
 */
const NOTE: FormSkeletonControl = { multiline: MULTILINE_FIELD_MIN_HEIGHT };

const MORTGAGE = MORTGAGE_FORM_MESSAGES;
const POLICY = POLICY_FORM_MESSAGES;
const MARKET_RATE = MARKET_RATE_MESSAGES;
const VENDOR = VENDOR_FORM_MESSAGES;
const PROPERTY = PROPERTY_FORM_MESSAGES;
const UTILITY = UTILITY_PLAN_FORM_MESSAGES;
const LISTING = LISTING_FORM_MESSAGES;
const WELCOME_MANUAL = WELCOME_MANUAL_FORM_MESSAGES;
const LEASE_TEMPLATE = LEASE_TEMPLATE_FORM_MESSAGES;
const CHANNEL = LISTING_CHANNEL_MESSAGES;
const UNCLASSIFIED = CLASSIFICATION_CHOICES.find((choice) => choice.value === "unclassified");

export const VENDOR_FORM_SKELETON: readonly FormSkeletonField[] = [
  { control: "input", label: VENDOR.name, required: true },
  { control: "picker", label: VENDOR.category },
  { control: "input", label: VENDOR.phone },
  { control: "input", label: VENDOR.email },
  { control: "input", label: VENDOR.address },
  { control: "input", label: VENDOR.hourlyRate },
  { control: NOTE, label: VENDOR.flatRates },
  { control: "switch", label: VENDOR.preferred },
  { control: NOTE, label: VENDOR.notes },
  { control: "button", label: VENDOR.save },
];

/** An unclassified property: its hint is the one a property with no classification shows. */
export const PROPERTY_FORM_SKELETON: readonly FormSkeletonField[] = [
  { control: "input", label: PROPERTY.name, required: true },
  { control: "input", label: PROPERTY.street, required: true },
  { control: "input", label: PROPERTY.city, required: true },
  {
    row: [
      { flex: 1, field: { control: "input", label: PROPERTY.state, required: true } },
      { flex: 2, field: { control: "input", label: PROPERTY.zip, required: true } },
    ],
  },
  { control: "picker", label: PROPERTY.classification, value: UNCLASSIFIED?.label, hint: UNCLASSIFIED?.description },
  { control: "input", label: PROPERTY.purchasePrice },
  { control: "date", label: RENTED_SINCE_MESSAGES.label },
  { paragraph: RENTED_SINCE_MESSAGES.hint, tight: true },
  { control: "button", label: PROPERTY.save },
];

export const MORTGAGE_FORM_SKELETON: readonly FormSkeletonField[] = [
  { control: "fact", label: MORTGAGE.property },
  { control: "input", label: MORTGAGE.lender, hint: MORTGAGE.lenderHint },
  { control: "input", label: MORTGAGE.rate, hint: MORTGAGE.rateHint },
  {
    control: { choice: MORTGAGE_RATE_TYPE_OPTIONS.map((option) => option.label) },
    label: MORTGAGE.rateType,
    required: true,
    hint: MORTGAGE.rateTypeHint,
    hintSize: "sm",
  },
  { control: "input", label: MORTGAGE.balance },
  { control: "date", label: MORTGAGE.statementDate },
  { paragraph: MORTGAGE.balanceHint },
  { paragraph: MORTGAGE.payoffIntro },
  { control: "date", label: MORTGAGE.maturityDate },
  { control: "input", label: MORTGAGE.monthlyPrincipal },
  { control: "input", label: MORTGAGE.monthlyInterest },
  { control: "input", label: MORTGAGE.monthlyEscrow, hint: MORTGAGE.escrowHint },
  { control: "input", label: MORTGAGE.originalLoan },
  { control: "input", label: MORTGAGE.term },
  { control: "input", label: MORTGAGE.accountNumber, hint: MORTGAGE.accountHint },
  { control: NOTE, label: MORTGAGE.notes },
  { control: "button", label: MORTGAGE.saveEdit },
];

export const POLICY_FORM_SKELETON: readonly FormSkeletonField[] = [
  { control: "picker", label: POLICY.property },
  { control: "input", label: POLICY.policyName, required: true },
  { control: "input", label: POLICY.carrier },
  { control: "input", label: POLICY.policyNumber },
  { control: "date", label: POLICY.effectiveDate },
  { control: "date", label: POLICY.expirationDate },
  { control: "input", label: POLICY.coverage },
  {
    section: {
      heading: POLICY.costHeading,
      fields: [
        { paragraph: POLICY.costBlurb },
        { control: "input", label: POLICY.premium },
        { control: "picker", label: POLICY.billed, value: POLICY.billedNone, hint: POLICY.billedHint },
        { control: "input", label: POLICY.feesAndTaxes, hint: POLICY.feesAndTaxesHint },
        { control: "input", label: POLICY.deductible },
        { control: "input", label: POLICY.windHail },
      ],
    },
  },
  { control: NOTE, label: POLICY.notes },
  { control: "button", label: POLICY.saveChanges },
];

export const UTILITY_PLAN_FORM_SKELETON: readonly FormSkeletonField[] = [
  { control: "fact", label: UTILITY.property },
  { control: "picker", label: UTILITY.service },
  {
    control: { choice: UTILITY_PLAN_RATE_TYPE_OPTIONS.map((option) => option.label) },
    label: UTILITY.rateType,
    required: true,
    hint: UTILITY_PLAN_RATE_TYPE_HINTS[EMPTY_UTILITY_PLAN_FORM.rateType],
    hintSize: "sm",
  },
  { control: "input", label: UTILITY.provider, required: true },
  { control: "input", label: UTILITY.planName },
  { control: "input", label: UTILITY.accountNumber },
  { control: "input", label: UTILITY.energyCharge },
  { control: "input", label: UTILITY.tduCharge },
  { control: "input", label: UTILITY.avgPrice },
  { control: "input", label: UTILITY.monthlyBase },
  { control: "input", label: UTILITY.termMonths },
  { control: "date", label: UTILITY.serviceStart },
  { control: "date", label: UTILITY.termEnds },
  { control: "input", label: UTILITY.earlyTerminationFee },
  { control: "switch", label: UTILITY.hasBillCredit },
  { control: "input", label: UTILITY.minUsageFee },
  { control: "input", label: UTILITY.minUsageThreshold },
  { control: "button", label: UTILITY.saveEdit },
];

export const MARKET_RATE_FORM_SKELETON: readonly FormSkeletonField[] = [
  { control: "input", label: MARKET_RATE.figureFlat, required: true, hint: MARKET_RATE.figureFlatHint },
  { control: "input", label: MARKET_RATE.source, hint: MARKET_RATE.sourceHint },
  { control: "date", label: MARKET_RATE.observedOn, required: true },
  { control: NOTE, label: MARKET_RATE.notes },
  { control: "button", label: MARKET_RATE.save },
  { control: "button", label: MARKET_RATE.remove },
];

export const NEW_WELCOME_MANUAL_FORM_SKELETON: readonly FormSkeletonField[] = [
  { control: "input", label: WELCOME_MANUAL.titleLabel, required: true },
  { control: "picker", label: WELCOME_MANUAL.propertyLabel, value: WELCOME_MANUAL.noProperty },
  { control: "switch", label: WELCOME_MANUAL.seedLabel, hint: WELCOME_MANUAL.seedNote },
  { control: "button", label: WELCOME_MANUAL.create },
];

export const EDIT_WELCOME_MANUAL_FORM_SKELETON: readonly FormSkeletonField[] = [
  { control: "input", label: WELCOME_MANUAL.titleLabel, required: true },
  { control: { multiline: WELCOME_MANUAL_INTRO_MIN_HEIGHT }, label: WELCOME_MANUAL.introLabel },
  { control: "picker", label: WELCOME_MANUAL.propertyLabel },
  { control: "button", label: WELCOME_MANUAL.save },
];

/** The new template's form: no files chosen yet, so the files block is its heading, hint, empty line and two buttons. */
export const LEASE_TEMPLATE_FORM_SKELETON: readonly FormSkeletonField[] = [
  { control: "input", label: LEASE_TEMPLATE.name, required: true },
  { control: { multiline: LEASE_TEMPLATE_DESCRIPTION_MIN_HEIGHT }, label: LEASE_TEMPLATE.description, hint: LEASE_TEMPLATE.descriptionHint },
  { paragraph: LEASE_TEMPLATE.files, size: "lg", weight: "600" },
  { paragraph: LEASE_TEMPLATE.filesHint },
  { paragraph: LEASE_TEMPLATE.noFilesYet, size: "md" },
  { control: "button", label: LEASE_TEMPLATE.addFile },
  { control: "button", label: LEASE_TEMPLATE.upload },
];

export const LISTING_FORM_SKELETON: readonly FormSkeletonField[] = [
  { control: "input", label: LISTING.title, required: true },
  { control: "picker", label: LISTING_PROPERTY_CHOICE.property, required: true },
  { control: NOTE, label: LISTING.description, hint: LISTING.descriptionHint },
  { control: "input", label: LISTING.monthlyRate, required: true },
  { control: "input", label: LISTING.weeklyRate },
  { control: "input", label: LISTING.nightlyRate },
  { control: "input", label: LISTING.minStay },
  { control: "input", label: LISTING.maxStay },
  { control: "picker", label: LISTING.roomType },
  { control: "picker", label: LISTING.status },
  { control: "switch", label: LISTING.privateBath },
  { control: "switch", label: LISTING.parking },
  { control: "switch", label: LISTING.furnished },
  { control: "input", label: LISTING.amenities, hint: LISTING.amenitiesHint },
  { control: "switch", label: LISTING.pets },
  { control: "button", label: LISTING.save },
];

/** An existing channel link's form: the channel is read-only and the outbound calendar URL is shown. */
export const CHANNEL_LISTING_FORM_SKELETON: readonly FormSkeletonField[] = [
  { control: "picker", label: CHANNEL.channel },
  { control: "input", label: CHANNEL.externalUrl, required: true },
  { control: "input", label: CHANNEL.externalId },
  { control: "input", label: CHANNEL.icalImportUrl, hint: CHANNEL.icalImportHint },
  { control: "input", label: CHANNEL.outboundUrl, hint: CHANNEL.outboundHint },
  { control: "button", label: CHANNEL.save },
];
