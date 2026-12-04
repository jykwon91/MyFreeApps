import { racialTextLines } from "@mygamingassistant/api-client/wow/lib/races/racialTextLines";
import type { RacialVariant } from "@mygamingassistant/api-client/wow/types/races/racialVariant";

/** A racial's text: one paragraph, or one indented "Warrior: …" line per class version. */
export default function RacialVariantLines({ variants }: { variants: readonly RacialVariant[] }) {
  const lines = racialTextLines(variants);
  if (lines.length === 1 && lines[0].label === null) {
    return <p className="whitespace-pre-line">{lines[0].text}</p>;
  }
  return (
    <ul className="space-y-1">
      {lines.map((line) => (
        <li key={line.key} className="border-l-2 pl-2">
          <span className="font-medium">{line.label}:</span> {line.text}
        </li>
      ))}
    </ul>
  );
}
