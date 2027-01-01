import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import { SEARCH_STAT_OPTIONS } from "@mygamingassistant/api-client/wow/data/builds/searchStatOptions";
import type { SearchStat } from "@mygamingassistant/api-client/wow/lib/builds/statSearchWeights";
import OptionPickerField from "../shared/OptionPickerField";

/** Which stat "By stat" ranks. */
export default function BuildStatField({ value, onChange }: { value: SearchStat; onChange: (stat: SearchStat) => void }) {
  return <OptionPickerField label={BUILDS_COPY.statLabel} onChange={onChange} options={SEARCH_STAT_OPTIONS} value={value} />;
}
