import RequireWrite from "../workspace/RequireWrite";
import ListingFormSkeleton from "./ListingFormSkeleton";
import ListingFormScreen from "./ListingFormScreen";

export default function ListingCreateScreen() {
  return (
    <RequireWrite loading={<ListingFormSkeleton />}>
      <ListingFormScreen original={null} />
    </RequireWrite>
  );
}
