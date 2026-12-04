import { raceClassNames } from "@mygamingassistant/api-client/wow/lib/races/raceClassNames";
import type { RacialVariant } from "@mygamingassistant/api-client/wow/types/races/racialVariant";
import { RACES_COPY } from "@mygamingassistant/api-client/wow/data/races/racesCopy";

/** A racial's text: one paragraph, or one indented "Warrior: …" line per class version. */
export default function RacialVariantLines({ variants }: { variants: readonly RacialVariant[] }) {
  if (variants.length === 1 && variants[0].classes === null) {
    return <p className="whitespace-pre-line">{variants[0].text}</p>;
  }
  return (
    <ul className="space-y-1">
      {variants.map((v) => (
        <li key={v.classes?.join(",") ?? "all"} className="border-l-2 pl-2">
          <span className="font-medium">{v.classes === null ? RACES_COPY.otherClasses : raceClassNames(v.classes)}:</span>{" "}
          {v.text}
        </li>
      ))}
    </ul>
  );
}
