import { PLAYER_SETTINGS_COPY } from "@mygamingassistant/api-client/wow/data/character/playerSettingsCopy";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import FactionPicker from "./FactionPicker";

/** Alliance or Horde, saved with the player's other settings the moment it is chosen. */
export default function FactionSwitch({ testID }: { testID?: string }) {
  const [{ faction }, update] = usePlayerSettings();
  return <FactionPicker label={PLAYER_SETTINGS_COPY.faction} onChange={(next) => update({ faction: next })} testID={testID} value={faction} />;
}
