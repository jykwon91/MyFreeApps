import { ComingToAppScreen } from "@platform/mobile";
import { WEB_BASE_URL } from "../../constants/api";
import { GAMES_TAB } from "../../constants/tabs";

export default function GamesScreen() {
  return <ComingToAppScreen title={GAMES_TAB.title} webBaseUrl={WEB_BASE_URL} webPath={GAMES_TAB.webPath} />;
}
