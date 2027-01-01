import type { NetWorth } from "@mybookkeeper/api-client/types/net-worth/net-worth";
import EmptyState from "@/shared/components/ui/EmptyState";
import LoadErrorAlert from "@/shared/components/ui/LoadErrorAlert";
import { useCanWrite } from "@/shared/hooks/useOrgRole";
import { NET_WORTH_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/netWorthMessages";
import NetWorthGroupSection from "./NetWorthGroupSection";
import NetWorthHeadline from "./NetWorthHeadline";
import NetWorthHistoryCard from "./NetWorthHistoryCard";
import NetWorthSkeleton from "./NetWorthSkeleton";

export interface NetWorthBodyProps {
  data: NetWorth | undefined;
  isLoading: boolean;
  isError: boolean;
  isRetrying: boolean;
  onRetry: () => void;
  onAddAccount: () => void;
}

export default function NetWorthBody({ data, isLoading, isError, isRetrying, onRetry, onAddAccount }: NetWorthBodyProps) {
  const canWrite = useCanWrite();
  if (isLoading) return <NetWorthSkeleton />;
  if (isError || !data) return <LoadErrorAlert message={MSG.loadFailed} isRetrying={isRetrying} onRetry={onRetry} />;
  if (data.groups.length === 0) {
    return canWrite ? <EmptyState message={MSG.empty} action={{ label: MSG.emptyAction, onClick: onAddAccount }} /> : <EmptyState message={MSG.emptyViewer} />;
  }

  return (
    <div className="space-y-6">
      <NetWorthHeadline netWorth={data} />
      <NetWorthHistoryCard />
      {data.groups.map((group) => (
        <NetWorthGroupSection key={group.key} group={group} currency={data.currency} />
      ))}
    </div>
  );
}
