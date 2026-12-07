import { ITEM_BROWSER_COPY } from "@mygamingassistant/api-client/wow/data/itemBrowser/itemBrowserCopy";
import { ITEM_LEVEL_FIELDS_TEST_ID } from "../../../constants/wowItems";
import RangeFields from "../shared/RangeFields";

interface LevelRangeFieldsProps {
  legend: string;
  min: number | null;
  max: number | null;
  lowest: number;
  highest: number;
  onChange: (min: number | null, max: number | null) => void;
  /** Counted up when the filters are cleared, so text typed and not applied is dropped too. */
  clearToken: number;
}

/** "From" and "to" boxes for one level. */
export default function LevelRangeFields({ legend, ...rest }: LevelRangeFieldsProps) {
  return (
    <RangeFields
      fromLabel={ITEM_BROWSER_COPY.rangeFromLabel(legend)}
      legend={legend}
      testID={ITEM_LEVEL_FIELDS_TEST_ID}
      toLabel={ITEM_BROWSER_COPY.rangeToLabel(legend)}
      {...rest}
    />
  );
}
