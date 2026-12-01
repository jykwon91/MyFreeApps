import { ComingToAppScreen } from "@platform/mobile";
import { WEB_BASE_URL } from "../../constants/api";
import { PACKAGES_TAB } from "../../constants/tabs";

export default function PackagesScreen() {
  return <ComingToAppScreen title={PACKAGES_TAB.title} webBaseUrl={WEB_BASE_URL} webPath={PACKAGES_TAB.webPath} />;
}
