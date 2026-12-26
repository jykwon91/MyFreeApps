import { HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import type { Holding } from "@mybookkeeper/api-client/types/investments/holding";
import type { HoldingList } from "@mybookkeeper/api-client/types/investments/holding-list";
import { EmptyState, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { INVESTMENTS_SCREEN_MESSAGES as MESSAGES } from "../../constants/investments";
import type { WriteAccess } from "../../types/WriteAccess";
import HomeCard from "../home/HomeCard";
import HoldingRow from "./HoldingRow";
import InvestmentsAllocation from "./InvestmentsAllocation";
import { hasNoKnownValue, hasPartialValue } from "./valueCoverage";
import InvestmentsTotals from "./InvestmentsTotals";
import StalePriceNote from "./StalePriceNote";
import { emptyHoldingsBody } from "./emptyHoldingsBody";

interface InvestmentsBodyProps {
  holdings: HoldingList;
  /** Only "allowed" offers adding and editing. Until the role is known ("loading") an empty list says nothing either way, since an owner would be misled by the viewer's words and a viewer by the owner's. */
  access: WriteAccess;
  /** A hand-kept account is in view, so a holding can be added. */
  canAddManually: boolean;
  onAdd: () => void;
  onEdit: (holding: Holding) => void;
}

/** The totals, the split by type, then every holding; with none, the empty state says what fits the person and the account. */
export default function InvestmentsBody({ holdings, access, canAddManually, onAdd, onEdit }: InvestmentsBodyProps) {
  const { spacing } = useTheme();
  const canWrite = access === "allowed";
  if (holdings.holdings.length === 0) {
    return (
      <EmptyState
        action={canWrite && canAddManually ? { label: MSG.addFirst, onPress: onAdd } : undefined}
        body={emptyHoldingsBody(access, canAddManually)}
        heading={MESSAGES.noHoldingsHeading}
      />
    );
  }
  const showAccount = holdings.financial_account_id === null;
  return (
    <View style={{ gap: spacing.lg }} testID="investments-body">
      <InvestmentsTotals currency={holdings.currency} isValuePartial={hasPartialValue(holdings.holdings)} isValueUnknown={hasNoKnownValue(holdings.holdings)} totals={holdings.totals} />
      {holdings.holdings.some((holding) => holding.is_price_stale) ? <StalePriceNote /> : null}
      {holdings.allocation.length > 0 ? <InvestmentsAllocation allocation={holdings.allocation} currency={holdings.currency} /> : null}
      <HomeCard testID="investments-holdings" title={MSG.holdingsTitle}>
        {holdings.holdings.map((holding) => (
          <HoldingRow canEdit={canWrite} holding={holding} key={holding.id} onEdit={onEdit} showAccount={showAccount} />
        ))}
      </HomeCard>
    </View>
  );
}
