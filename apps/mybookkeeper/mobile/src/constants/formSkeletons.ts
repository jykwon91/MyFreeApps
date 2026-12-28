import { UTILITY_PLAN_RATE_TYPE_HINTS } from "@mybookkeeper/api-client/constants/utilityPlanRateTypes";
import { EMPTY_UTILITY_PLAN_FORM } from "@mybookkeeper/api-client/utils/utilityPlanForm";
import { MULTILINE_FIELD_MIN_HEIGHT } from "@platform/mobile";
import type { FormSkeletonControl, FormSkeletonField } from "@platform/mobile";
import { POLICY_FORM_MESSAGES } from "./insuranceForm";
import { LEASE_TEMPLATE_DESCRIPTION_MIN_HEIGHT, LEASE_TEMPLATE_FORM_MESSAGES } from "./leaseTemplateForm";
import { LISTING_FORM_MESSAGES } from "./listingForm";
import { MARKET_RATE_MESSAGES } from "./marketRates";
import { MORTGAGE_FORM_MESSAGES, MORTGAGE_RATE_TYPE_OPTIONS } from "./mortgageForm";
import { PROPERTY_FORM_MESSAGES } from "./propertyForm";
import { UTILITY_PLAN_RATE_TYPE_OPTIONS } from "./utilityPlanRateTypeOptions";
import { WELCOME_MANUAL_INTRO_MIN_HEIGHT } from "./welcomeManualForms";

/**
 * The fields each create/edit form draws from the top, as its screen lays them out, for the skeleton shown while it
 * loads. A hint or paragraph carries the form's own words, so it wraps to the same lines. Where an existing record's
 * form differs from the add form (a read-only property up top), it is the edit form that is drawn: the add form's
 * loading state is only the write-access check, which is over before it shows. A field that shows only after another
 * is set, and the long tail of a form, are left off.
 */
const NOTE: FormSkeletonControl = { multiline: MULTILINE_FIELD_MIN_HEIGHT };

const MORTGAGE = MORTGAGE_FORM_MESSAGES;
const POLICY = POLICY_FORM_MESSAGES;
const MARKET_RATE = MARKET_RATE_MESSAGES;

export const VENDOR_FORM_SKELETON: readonly FormSkeletonField[] = ["input", "picker", "input", "input", "input", "input", NOTE, "switch", NOTE];

/** State and ZIP share one row. */
export const PROPERTY_FORM_SKELETON: readonly FormSkeletonField[] = [
  "input",
  "input",
  "input",
  "input",
  { control: "picker", hint: PROPERTY_FORM_MESSAGES.classificationWhy },
  "input",
];

export const MORTGAGE_FORM_SKELETON: readonly FormSkeletonField[] = [
  "fact",
  { control: "input", hint: MORTGAGE.lenderHint },
  { control: "input", hint: MORTGAGE.rateHint },
  { control: { choice: MORTGAGE_RATE_TYPE_OPTIONS.map((option) => option.label) }, hint: MORTGAGE.rateTypeHint, hintSize: "sm" },
  "input",
  "date",
  { paragraph: MORTGAGE.balanceHint },
  { paragraph: MORTGAGE.payoffIntro },
  "date",
  "input",
  "input",
  { control: "input", hint: MORTGAGE.escrowHint },
  "input",
  "input",
  { control: "input", hint: MORTGAGE.accountHint },
  NOTE,
];

export const POLICY_FORM_SKELETON: readonly FormSkeletonField[] = [
  "picker",
  "input",
  "input",
  "input",
  "date",
  "date",
  "input",
  {
    section: {
      heading: POLICY.costHeading,
      fields: [
        { paragraph: POLICY.costBlurb },
        "input",
        { control: "picker", hint: POLICY.billedHint },
        { control: "input", hint: POLICY.feesAndTaxesHint },
        "input",
        "input",
      ],
    },
  },
  NOTE,
];

export const UTILITY_PLAN_FORM_SKELETON: readonly FormSkeletonField[] = [
  "fact",
  "picker",
  {
    control: { choice: UTILITY_PLAN_RATE_TYPE_OPTIONS.map((option) => option.label) },
    hint: UTILITY_PLAN_RATE_TYPE_HINTS[EMPTY_UTILITY_PLAN_FORM.rateType],
    hintSize: "sm",
  },
  "input",
  "input",
  "input",
  "input",
  "input",
  "input",
  "input",
  "input",
  "date",
  "date",
  "input",
];

export const MARKET_RATE_FORM_SKELETON: readonly FormSkeletonField[] = [
  { control: "input", hint: MARKET_RATE.figureFlatHint },
  { control: "input", hint: MARKET_RATE.sourceHint },
  "date",
  NOTE,
];

export const NEW_WELCOME_MANUAL_FORM_SKELETON: readonly FormSkeletonField[] = ["input", "picker", "switch"];

export const EDIT_WELCOME_MANUAL_FORM_SKELETON: readonly FormSkeletonField[] = [
  "input",
  { multiline: WELCOME_MANUAL_INTRO_MIN_HEIGHT },
  "picker",
];

export const LEASE_TEMPLATE_FORM_SKELETON: readonly FormSkeletonField[] = [
  "input",
  { control: { multiline: LEASE_TEMPLATE_DESCRIPTION_MIN_HEIGHT }, hint: LEASE_TEMPLATE_FORM_MESSAGES.descriptionHint },
];

export const LISTING_FORM_SKELETON: readonly FormSkeletonField[] = [
  "input",
  "picker",
  { control: NOTE, hint: LISTING_FORM_MESSAGES.descriptionHint },
  "input",
  "input",
  "input",
  "input",
  "input",
  "picker",
  "picker",
  "switch",
  "switch",
  "switch",
  { control: "input", hint: LISTING_FORM_MESSAGES.amenitiesHint },
  "switch",
];

export const CHANNEL_LISTING_FORM_SKELETON: readonly FormSkeletonField[] = ["picker", "input", "input"];
