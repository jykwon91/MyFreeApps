import RequireWrite from "../workspace/RequireWrite";
import LeaseTemplateFormSkeleton from "./LeaseTemplateFormSkeleton";
import LeaseTemplateFormScreen from "./LeaseTemplateFormScreen";

export default function LeaseTemplateCreateScreen() {
  return (
    <RequireWrite loading={<LeaseTemplateFormSkeleton />}>
      <LeaseTemplateFormScreen />
    </RequireWrite>
  );
}
