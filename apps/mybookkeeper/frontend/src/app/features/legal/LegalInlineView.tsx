import type { LegalInline } from "@platform/core/types/legal/legal-inline";
import { Link } from "react-router-dom";
import { legalDocumentPath } from "./legalDocumentPath";

interface Props {
  inline: LegalInline;
}

const MAILTO_PREFIX = "mailto:";
const LINK_CLASS = "text-primary hover:underline";

export default function LegalInlineView({ inline }: Props) {
  if (typeof inline === "string") return <>{inline}</>;
  if ("bold" in inline) return <strong>{inline.bold}</strong>;
  if ("code" in inline) return <code>{inline.code}</code>;
  const { link, text } = inline;
  if (link.kind === "external") {
    // A mailto: link hands off to the mail app; a new tab would just open blank.
    if (link.url.startsWith(MAILTO_PREFIX)) {
      return (
        <a href={link.url} className={LINK_CLASS}>
          {text}
        </a>
      );
    }
    return (
      <a href={link.url} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
        {text}
      </a>
    );
  }
  const to = link.kind === "document" ? legalDocumentPath(link.documentId, link.anchor) : link.path;
  return (
    <Link to={to} className={LINK_CLASS}>
      {text}
    </Link>
  );
}
