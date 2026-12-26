import { NET_WORTH_DEFAULT_RANGE } from "@mybookkeeper/api-client/constants/netWorth";
import { useGetNetWorthHistoryQuery, useGetNetWorthQuery } from "@mybookkeeper/api-client/store/netWorthApi";
import type { NetWorthLine } from "@mybookkeeper/api-client/types/net-worth/net-worth-line";
import type { NetWorthRange } from "@mybookkeeper/api-client/types/net-worth/net-worth-range";
import { EmptyState, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { NET_WORTH_SCREEN_MESSAGES as MESSAGES } from "../../constants/netWorth";
import type { WriteAccess } from "../../types/WriteAccess";
import { useWriteAccess } from "../workspace/useWriteAccess";
import NetWorthGroupSection from "./NetWorthGroupSection";
import NetWorthHeadline from "./NetWorthHeadline";
import NetWorthHistoryCard from "./NetWorthHistoryCard";
import NetWorthSkeleton from "./NetWorthSkeleton";
import PropertyValueSheet from "./PropertyValueSheet";

/** Until the role is known the empty state gives no instruction: an owner would be misled by the viewer's words and a viewer by the owner's. */
const EMPTY_BODY: Record<WriteAccess, string> = {
  allowed: MESSAGES.emptyBody,
  denied: MESSAGES.emptyBodyViewer,
  loading: MESSAGES.emptyWhileRoleLoads,
};

/** What the person has minus what they owe: the total first, how it has moved, then every account, loan and property behind it. */
export default function NetWorthScreen() {
  const { spacing } = useTheme();
  const access = useWriteAccess();
  const [range, setRange] = useState<NetWorthRange>(NET_WORTH_DEFAULT_RANGE);
  const [editing, setEditing] = useState<NetWorthLine | null>(null);
  const netWorth = useGetNetWorthQuery();
  const history = useGetNetWorthHistoryQuery(range);
  const { refresh, refreshControl } = useRefresh(async () => {
    await Promise.all([netWorth.refetch(), history.refetch()]);
  }, [netWorth.error, history.error]);

  const data = netWorth.currentData;
  const hasFailed = Boolean(netWorth.error) && !data;
  const isLoading = !data && !hasFailed && (netWorth.isFetching || !netWorth.error);
  // currentData, never data: data keeps the last range's answer, which would sit under the new range's name.
  const shownHistory = history.currentData;

  return (
    <>
      <ScrollView
        contentContainerStyle={{ gap: spacing.md, padding: spacing.lg, paddingBottom: spacing.xl }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl}
        testID="net-worth-screen"
      >
        <StaleDataBanner isShown={Boolean(netWorth.error && data)} />
        {isLoading ? <NetWorthSkeleton /> : null}
        {hasFailed ? (
          <EmptyState
            action={{ label: MESSAGES.tryAgain, loadingText: MESSAGES.retrying, isLoading: netWorth.isFetching, onPress: refresh }}
            body={MESSAGES.loadFailedBody}
            heading={MESSAGES.loadFailedHeading}
          />
        ) : null}
        {data && data.groups.length === 0 ? (
          <EmptyState
            action={access === "allowed" ? { label: MESSAGES.emptyAction, onPress: () => router.push("/mortgages/new") } : undefined}
            body={EMPTY_BODY[access]}
            heading={MESSAGES.emptyHeading}
          />
        ) : null}
        {data && data.groups.length > 0 ? (
          <View style={{ gap: spacing.lg }}>
            <NetWorthHeadline netWorth={data} />
            <NetWorthHistoryCard
              history={shownHistory}
              isError={history.isError}
              isLoading={!shownHistory && history.isFetching && !history.isError}
              onRangeChange={setRange}
              onRetry={() => void history.refetch()}
              range={range}
            />
            {data.groups.map((group) => (
              <NetWorthGroupSection
                currency={data.currency}
                group={group}
                key={group.key}
                onEditValue={setEditing}
                onUpdateLoan={(line) => router.push(`/mortgages/${line.id}/edit`)}
              />
            ))}
          </View>
        ) : null}
      </ScrollView>
      {editing ? <PropertyValueSheet line={editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}
