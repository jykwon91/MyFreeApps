import type { LegalDocument } from "@platform/core/types/legal/legal-document";
import { Link } from "react-router-dom";
import LegalBlockView from "./LegalBlockView";

interface Props {
  document: LegalDocument;
}

/** A legal document as the website's public page, with a link back to the app. */
export default function LegalDocumentPage({ document }: Props) {
  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-6 py-12">
        <div className="mb-8">
          <Link to="/" className="text-sm text-muted-foreground hover:underline">
            ← Back to MyBookkeeper
          </Link>
        </div>

        <h1 className="text-3xl font-bold mb-2">{document.title}</h1>
        <p className="text-sm text-muted-foreground mb-10">Last updated: {document.lastUpdated}</p>

        <div className="prose prose-sm max-w-none space-y-10 text-sm leading-relaxed">
          {document.sections.map((section) => (
            <section key={section.id} id={section.id}>
              {section.heading ? <h2 className="text-xl font-semibold mb-3">{section.heading}</h2> : null}
              <div className="space-y-2">
                {section.blocks.map((block, index) => (
                  <LegalBlockView key={index} block={block} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
