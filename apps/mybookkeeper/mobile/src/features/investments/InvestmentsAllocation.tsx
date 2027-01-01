import { HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import type { HoldingAllocation } from "@mybookkeeper/api-client/types/investments/holding-allocation";
import HomeCard from "../home/HomeCard";
import AllocationRow from "./AllocationRow";

interface InvestmentsAllocationProps {
  allocation: readonly HoldingAllocation[];
  currency: string;
}

/** How the value shown splits by type of holding, largest first as the server sorts it. */
export default function InvestmentsAllocation({ allocation, currency }: InvestmentsAllocationProps) {
  return (
    <HomeCard testID="investments-allocation" title={MSG.allocationTitle}>
      {allocation.map((slice) => (
        <AllocationRow currency={currency} key={slice.security_type} slice={slice} />
      ))}
    </HomeCard>
  );
}
