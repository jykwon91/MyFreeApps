import NumberField from "@/games/wow-forever/components/shared/NumberField";
import { ITEM_BROWSER_COPY } from "@mygamingassistant/api-client/wow/data/itemBrowser/itemBrowserCopy";
import { clampInt } from "@mygamingassistant/api-client/wow/lib/itemBrowser/itemBrowserParams";

interface LevelRangeFieldsProps {
  legend: string;
  min: number | null;
  max: number | null;
  lowest: number;
  highest: number;
  onChange: (min: number | null, max: number | null) => void;
  testId: string;
}

/** "From" and "to" boxes for one level; a box left empty is no limit, and a number past the ends is pulled in to them. */
export default function LevelRangeFields({ legend, min, max, lowest, highest, onChange, testId }: LevelRangeFieldsProps) {
  return (
    <fieldset className="min-w-0 space-y-1" data-testid={testId}>
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <span aria-hidden className="text-xs font-medium text-muted-foreground">
            {ITEM_BROWSER_COPY.rangeFrom}
          </span>
          <NumberField
            label={ITEM_BROWSER_COPY.rangeFromLabel(legend)}
            hideLabel
            value={min}
            onChange={(v) => onChange(clampInt(v, lowest, highest), max)}
            min={lowest}
            max={highest}
          />
        </div>
        <div className="flex flex-col gap-1">
          <span aria-hidden className="text-xs font-medium text-muted-foreground">
            {ITEM_BROWSER_COPY.rangeTo}
          </span>
          <NumberField
            label={ITEM_BROWSER_COPY.rangeToLabel(legend)}
            hideLabel
            value={max}
            onChange={(v) => onChange(min, clampInt(v, lowest, highest))}
            min={lowest}
            max={highest}
          />
        </div>
      </div>
    </fieldset>
  );
}
