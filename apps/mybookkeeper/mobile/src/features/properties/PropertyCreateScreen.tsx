import RequireWrite from "../workspace/RequireWrite";
import PropertyFormSkeleton from "./PropertyFormSkeleton";
import PropertyFormScreen from "./PropertyFormScreen";

export default function PropertyCreateScreen() {
  return (
    <RequireWrite loading={<PropertyFormSkeleton />}>
      <PropertyFormScreen original={null} />
    </RequireWrite>
  );
}
