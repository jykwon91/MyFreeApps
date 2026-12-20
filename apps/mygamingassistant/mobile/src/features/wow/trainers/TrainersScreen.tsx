import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { TRAINERS_TEST_ID } from "../../../constants/wowTrainers";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowScreenScroll from "../shared/WowScreenScroll";
import TrainerSubjectList from "./TrainerSubjectList";

/** The website's /wow-forever/trainers page: pick a class or profession to see what it unlocks and where to train it. */
export default function TrainersScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  return (
    <WowScreenScroll testID={TRAINERS_TEST_ID}>
      <TrainerSubjectList />
    </WowScreenScroll>
  );
}
