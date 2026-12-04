import { WOW_ICON_API_PATH, WOW_ICON_BUILD } from "@mygamingassistant/api-client/wow/data/icons/wowIconConfig";
import { iconUrl } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { API_BASE_URL } from "../constants/api";

/** An in-game icon's full address: the API serves them. */
export function wowIconUri(fileDataId: number): string {
  return iconUrl(fileDataId, WOW_ICON_BUILD, `${API_BASE_URL}${WOW_ICON_API_PATH}`);
}
