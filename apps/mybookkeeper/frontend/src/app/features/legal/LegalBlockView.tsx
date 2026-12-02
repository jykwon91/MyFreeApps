import type { LegalBlock } from "@platform/core/types/legal/legal-block";
import LegalInlineView from "./LegalInlineView";

interface Props {
  block: LegalBlock;
}

export default function LegalBlockView({ block }: Props) {
  if (block.type === "subheading") {
    return <h3 className="font-semibold mt-4 mb-2">{block.text}</h3>;
  }
  if (block.type === "list") {
    return (
      <ul className="list-disc list-inside space-y-2 ml-2">
        {block.items.map((item, index) => (
          <li key={index}>
            {item.map((part, partIndex) => (
              <LegalInlineView key={partIndex} inline={part} />
            ))}
          </li>
        ))}
      </ul>
    );
  }
  const className = block.tone === "aside" ? "text-muted-foreground italic text-xs" : undefined;
  return (
    <p className={className}>
      {block.content.map((part, index) => (
        <LegalInlineView key={index} inline={part} />
      ))}
    </p>
  );
}
