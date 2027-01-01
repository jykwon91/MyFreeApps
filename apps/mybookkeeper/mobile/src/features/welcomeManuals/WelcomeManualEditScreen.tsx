import WelcomeManualFormScreen from "./WelcomeManualFormScreen";
import WelcomeManualFormSkeleton from "./WelcomeManualFormSkeleton";
import WelcomeManualLoader from "./WelcomeManualLoader";

export default function WelcomeManualEditScreen({ id }: { id: string }) {
  return <WelcomeManualLoader id={id} requireWrite skeleton={<WelcomeManualFormSkeleton isNew={false} />}>{({ manual }) => <WelcomeManualFormScreen key={manual.id} original={manual} />}</WelcomeManualLoader>;
}
