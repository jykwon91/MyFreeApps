import RequireWrite from "../workspace/RequireWrite";
import WelcomeManualFormSkeleton from "./WelcomeManualFormSkeleton";
import WelcomeManualFormScreen from "./WelcomeManualFormScreen";

export default function WelcomeManualCreateScreen() {
  return (
    <RequireWrite loading={<WelcomeManualFormSkeleton isNew />}>
      <WelcomeManualFormScreen original={null} />
    </RequireWrite>
  );
}
