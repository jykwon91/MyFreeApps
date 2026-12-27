import { useUpdateSignedLeaseMutation } from "@mybookkeeper/api-client/store/signedLeasesApi";
import { isLeasePropertyNotFoundFailure } from "@mybookkeeper/api-client/utils/isLeasePropertyNotFoundFailure";
import type { Property } from "@mybookkeeper/api-client/types/property/property";
import { Banner, LoadingButton, useTheme, useToast } from "@platform/mobile";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { type ReactNode, useState } from "react";
import { Text } from "react-native";
import { LEASE_HOUSE_MESSAGES as MESSAGES } from "../../constants/leaseHouse";
import InquirySection from "../inquiries/InquirySection";
import LeaseHousePicker from "./LeaseHousePicker";
import LeaseHousesGate from "./LeaseHousesGate";

interface LeaseHouseCardProps {
  leaseId: string;
  /** The house the lease records; null when it has none, which shows a warning. */
  propertyId: string | null;
  canWrite: boolean;
}

/**
 * The house a lease's rent is filed under. An owner or admin can change it at any status; a lease with no house
 * says so, because its rent then isn't filed under any house. Keyed by the lease, so the picked house never carries to another.
 */
export default function LeaseHouseCard({ leaseId, propertyId, canWrite }: LeaseHouseCardProps) {
  const { colors, fontSize } = useTheme();
  const { showToast } = useToast();
  const [updateLease, { isLoading }] = useUpdateSignedLeaseMutation();
  // Until the owner picks, the card follows the lease, so a house changed elsewhere shows up instead of a stale pick.
  const [picked, setPicked] = useState<string | null>(null);
  const draft = picked ?? propertyId ?? "";
  const hasSomethingToShow = canWrite || propertyId !== null;
  const isChanged = draft !== "" && draft !== propertyId;

  async function save(): Promise<void> {
    if (!isChanged) return;
    try {
      await updateLease({ leaseId, data: { property_id: draft } }).unwrap();
      showToast(MESSAGES.saved);
    } catch (error) {
      if (isCancelledRequest(error)) return;
      showToast(isLeasePropertyNotFoundFailure(error) ? MESSAGES.propertyNotFound : MESSAGES.saveFailed, "error");
    }
  }

  function houseChoices(properties: readonly Property[]): ReactNode {
    if (!canWrite) return <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{properties.find((property) => property.id === propertyId)?.name ?? MESSAGES.unknownHouse}</Text>;
    return (
      <>
        <LeaseHousePicker disabled={isLoading} onChange={setPicked} properties={properties} value={draft} />
        <LoadingButton disabled={!isChanged} isLoading={isLoading} loadingText={MESSAGES.saving} onPress={save}>
          {MESSAGES.save}
        </LoadingButton>
      </>
    );
  }

  return (
    <InquirySection title={MESSAGES.cardTitle}>
      {propertyId === null ? <Banner message={canWrite ? MESSAGES.missingWarning : MESSAGES.missingWarningViewer} tone="warning" /> : null}
      {hasSomethingToShow ? <LeaseHousesGate>{houseChoices}</LeaseHousesGate> : null}
    </InquirySection>
  );
}
