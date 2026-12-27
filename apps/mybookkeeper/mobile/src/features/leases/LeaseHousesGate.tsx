import { useGetPropertiesQuery } from "@mybookkeeper/api-client/store/propertiesApi";
import type { Property } from "@mybookkeeper/api-client/types/property/property";
import { LoadingRegion, SectionError, Skeleton, useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text } from "react-native";
import { LEASE_HOUSE_MESSAGES as MESSAGES } from "../../constants/leaseHouse";
import { pickerLoadError } from "../../lib/pickerLoadError";

interface LeaseHousesGateProps {
  /** Still working out the house to start on, so the choices wait too. */
  isLoading?: boolean;
  children: (properties: readonly Property[]) => ReactNode;
}

/** Loads the owner's houses for a lease: a skeleton while they load, the way to try again if they can't, a note if there are none. */
export default function LeaseHousesGate({ isLoading = false, children }: LeaseHousesGateProps) {
  const { colors, fontSize } = useTheme();
  const { data, error, refetch } = useGetPropertiesQuery();

  const failure = pickerLoadError({ hasLoaded: data !== undefined, error, refetch }, MESSAGES.loadFailed);
  if (failure) return <SectionError {...failure} />;
  if (isLoading || data === undefined) {
    return (
      <LoadingRegion label={MESSAGES.loading}>
        <Skeleton height={56} />
      </LoadingRegion>
    );
  }
  if (data.length === 0) return <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{MESSAGES.noHouses}</Text>;
  return <>{children(data)}</>;
}
