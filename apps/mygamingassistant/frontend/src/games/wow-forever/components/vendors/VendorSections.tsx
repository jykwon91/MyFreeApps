import VendorCardView from "@/games/wow-forever/components/vendors/VendorCardView";
import { VENDOR_SECTION_TITLE, VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import type { VendorView } from "@mygamingassistant/api-client/wow/types/vendors/vendorView";

/** The count line, then the vendors by how you pay: gold alone, or with a reputation standing. */
export default function VendorSections({ view }: { view: VendorView }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground" data-testid="vendor-count" role="status">
        {view.itemCount} {view.itemCount === 1 ? "item" : "items"} at {view.vendorCount}{" "}
        {view.vendorCount === 1 ? "vendor" : "vendors"}
        {view.hiddenCount > 0 ? ` · ${view.hiddenCount} weaker ${view.hiddenCount === 1 ? "item" : "items"} not listed` : ""}
      </p>
      {view.sections.length === 0 ? (
        <p className="rounded-xl border bg-card p-4 text-sm" data-testid="vendor-empty">
          {view.hiddenCount > 0 ? VENDOR_TEXT.none : VENDOR_TEXT.noneAll}
        </p>
      ) : null}
      {view.sections.map((section) => (
        <section key={section.id} className="space-y-3" data-testid={`vendor-section-${section.id}`}>
          <h2 className="text-lg font-semibold">{VENDOR_SECTION_TITLE[section.id]}</h2>
          <ul className="space-y-3">
            {section.cards.map((card) => (
              <VendorCardView key={card.key} card={card} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
