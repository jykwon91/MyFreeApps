import type { ListingGateProps } from "../../types/ListingGateProps";
import RequireWrite from "../workspace/RequireWrite";
import ListingDetailSkeleton from "./ListingDetailSkeleton";
import ListingLoader from "./ListingLoader";

/** Opens a listing for a screen that hangs off it. With requireWrite, a viewer is told they can't and the listing isn't fetched. */
export default function ListingGate({ requireWrite = false, skeleton = <ListingDetailSkeleton />, ...loader }: ListingGateProps) {
  return (
    <RequireWrite loading={skeleton} required={requireWrite}>
      <ListingLoader skeleton={skeleton} {...loader} />
    </RequireWrite>
  );
}
