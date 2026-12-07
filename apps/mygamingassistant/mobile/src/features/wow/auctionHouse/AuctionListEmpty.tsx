import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { RetryableLoad } from "@mygamingassistant/api-client/wow/types/shared/retryableLoad";
import { LoadingButton, LoadingRegion, SectionError, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { AUCTION_MESSAGES, AUCTION_SKELETON_ROWS } from "../../../constants/wowAuctionHouse";
import type { AuctionListStatus } from "../../../types/AuctionListStatus";
import AuctionRowSkeleton from "./AuctionRowSkeleton";

interface AuctionListEmptyProps {
  status: Exclude<AuctionListStatus, "ready"> | "empty";
  /** "No PvP · Alliance auction prices yet." or "No items match these filters.": what to say for `noPrices` and `empty`. */
  message: string;
  /** What clearing would drop; null when no search or filter is on. */
  clearLabel: string | null;
  onClear: () => void;
  onRetryPrices: () => Promise<void>;
  /** The icon map, which holds the qualities: `qualitiesError` retries it. */
  icons: RetryableLoad<WowIconFile>;
}

/** What the list shows in place of rows: the loading outline, a retry in place, a house with no prices yet, or "no items match" with the button that clears what's set. */
export default function AuctionListEmpty({ status, message, clearLabel, onClear, onRetryPrices, icons }: AuctionListEmptyProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (status === "loading") {
    return (
      <LoadingRegion label={AUCTION_MESSAGES.loading}>
        {Array.from({ length: AUCTION_SKELETON_ROWS }, (_, index) => (
          <AuctionRowSkeleton key={index} />
        ))}
      </LoadingRegion>
    );
  }
  if (status === "pricesError") {
    return <SectionError message={AUCTION_MESSAGES.pricesError} onRetry={onRetryPrices} retryLabel={AUCTION_MESSAGES.retry} retryingLabel={AUCTION_MESSAGES.retrying} />;
  }
  if (status === "qualitiesError" && icons.status === "error") {
    return (
      <SectionError
        isRetrying={icons.retrying}
        message={AUCTION_MESSAGES.qualitiesError}
        onRetry={icons.retry}
        retryLabel={AUCTION_MESSAGES.retry}
        retryingLabel={AUCTION_MESSAGES.retrying}
      />
    );
  }
  return (
    <View style={{ gap: spacing.sm, paddingVertical: spacing.lg }}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{message}</Text>
      {status === "empty" && clearLabel ? (
        <LoadingButton onPress={onClear} variant="secondary">
          {clearLabel}
        </LoadingButton>
      ) : null}
    </View>
  );
}
