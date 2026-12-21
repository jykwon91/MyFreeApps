import { useState } from "react";
import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { MAX_HIT_PCT } from "@mygamingassistant/api-client/wow/data/compare/compareConfig";
import { hitPctFromText } from "@mygamingassistant/api-client/wow/lib/compare/parseHitPct";

interface HitPctInputProps {
  value: number | null;
  onChange: (value: number | null) => void;
}

/** Optional "hit % from your other gear" — empty means unknown. */
export default function HitPctInput({ value, onChange }: HitPctInputProps) {
  const [text, setText] = useState(value === null ? "" : String(value));

  function handleChange(next: string) {
    setText(next);
    const hitPct = hitPctFromText(next);
    if (hitPct !== undefined) onChange(hitPct);
  }

  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground">{COMPARE_COPY.hitPctLabel}</span>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        max={MAX_HIT_PCT}
        step={0.1}
        value={text}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={COMPARE_COPY.hitPctPlaceholder}
        className="border rounded-md px-3 py-2 text-sm min-h-[44px] w-40 bg-card"
      />
    </label>
  );
}
