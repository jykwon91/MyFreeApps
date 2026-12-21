import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";

interface ItemNoticesProps {
  warnings: string[];
  unparsedEffects: string[];
}

/** Reader warnings, plus the effects that couldn't be turned into stats (and so aren't scored). */
export default function ItemNotices({ warnings, unparsedEffects }: ItemNoticesProps) {
  if (warnings.length === 0 && unparsedEffects.length === 0) return null;
  return (
    <div className="space-y-2 text-sm">
      {warnings.length > 0 ? (
        <ul className="list-disc pl-5 text-orange-700 dark:text-orange-300 space-y-0.5">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}
      {unparsedEffects.length > 0 ? (
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            {COMPARE_COPY.unparsedHeading}
          </p>
          <ul className="list-disc pl-5 text-muted-foreground space-y-0.5">
            {unparsedEffects.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
