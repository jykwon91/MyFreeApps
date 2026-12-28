import RequireWrite from "../workspace/RequireWrite";
import VendorFormSkeleton from "./VendorFormSkeleton";
import VendorFormScreen from "./VendorFormScreen";

export default function VendorCreateScreen() {
  return (
    <RequireWrite loading={<VendorFormSkeleton />}>
      <VendorFormScreen original={null} />
    </RequireWrite>
  );
}
