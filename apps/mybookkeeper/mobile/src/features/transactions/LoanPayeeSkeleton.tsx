import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { LOAN_PAYEE_MESSAGES } from "../../constants/loanPayee";
import FactSkeleton from "../shell/FactSkeleton";

/** Mirrors the untagged section: the fact block (label, help text) and the two buttons. */
export default function LoanPayeeSkeleton() {
  const { spacing } = useTheme();
  return (
    <LoadingRegion label={LOAN_PAYEE_MESSAGES.checking} style={{ gap: spacing.md }} testID="loan-payee-skeleton">
      <Skeleton height={14} width="40%" />
      <FactSkeleton />
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={MIN_TOUCH_TARGET} />
    </LoadingRegion>
  );
}
