import { findClass } from "@mygamingassistant/api-client/wow/data/classes";
import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";
import { Stack, useLocalSearchParams } from "expo-router";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowScreenScroll from "../shared/WowScreenScroll";
import ClassPage from "./ClassPage";
import UnknownClass from "./UnknownClass";

/** The website's /wow-forever/classes/:class page. */
export default function ClassScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { class: classParam } = useLocalSearchParams<{ class: string }>();
  const wowClass = findClass(classParam);
  return (
    <>
      <Stack.Screen options={{ title: wowClass?.name ?? CLASSES_COPY.title }} />
      <WowScreenScroll testID="wow-class">
        {wowClass ? <ClassPage key={wowClass.id} wowClass={wowClass} /> : <UnknownClass name={classParam} />}
      </WowScreenScroll>
    </>
  );
}
