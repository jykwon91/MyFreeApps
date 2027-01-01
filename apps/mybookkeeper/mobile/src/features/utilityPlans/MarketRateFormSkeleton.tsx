import { FormSkeleton } from "@platform/mobile";
import { MARKET_RATE_FORM_SKELETON } from "../../constants/formSkeletons";
import { MARKET_RATE_MESSAGES } from "../../constants/marketRates";

export default function MarketRateFormSkeleton() {
  return <FormSkeleton fields={MARKET_RATE_FORM_SKELETON} label={MARKET_RATE_MESSAGES.loading} testID="market-rate-form-skeleton" />;
}
