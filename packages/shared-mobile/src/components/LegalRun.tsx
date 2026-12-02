import type { LegalRunProps } from "../types/LegalRunProps";
import LegalInlineText from "./LegalInlineText";

/** A paragraph's or list item's runs of text, one after another. */
export default function LegalRun({ content, onOpenDocument }: LegalRunProps) {
  return (
    <>
      {content.map((inline, index) => (
        <LegalInlineText key={index} inline={inline} onOpenDocument={onOpenDocument} />
      ))}
    </>
  );
}
