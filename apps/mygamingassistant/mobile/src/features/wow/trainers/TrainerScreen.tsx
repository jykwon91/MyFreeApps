import { findTrainerSubject } from "@mygamingassistant/api-client/wow/data/trainers/trainerSubjects";
import { Stack, useLocalSearchParams } from "expo-router";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { TRAINER_TEST_ID, TRAINERS_MESSAGES, TRAINERS_TITLE } from "../../../constants/wowTrainers";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowScreenScroll from "../shared/WowScreenScroll";
import TrainerPage from "./TrainerPage";
import UnknownTrainerSubject from "./UnknownTrainerSubject";

/** The website's /wow-forever/trainers/:subject page: what a class or profession unlocks when, and who trains it. */
export default function TrainerScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { subject: slug } = useLocalSearchParams<{ subject: string }>();
  const subject = findTrainerSubject(slug);
  return (
    <>
      <Stack.Screen options={{ title: subject ? TRAINERS_MESSAGES.trainersFor(subject.label) : TRAINERS_TITLE }} />
      <WowScreenScroll testID={TRAINER_TEST_ID}>
        {subject ? <TrainerPage key={subject.id} subject={subject} /> : <UnknownTrainerSubject slug={slug} />}
      </WowScreenScroll>
    </>
  );
}
