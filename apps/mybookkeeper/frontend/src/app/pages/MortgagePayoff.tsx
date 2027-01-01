import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { useMortgagesPages } from "@mybookkeeper/api-client/hooks/useMortgagesPages";
import AddMortgageDialog from "@/app/features/mortgages/AddMortgageDialog";
import PayoffPageBody from "@/app/features/mortgage-payoff/PayoffPageBody";
import ListPagesErrorAlert from "@/shared/components/ui/ListPagesErrorAlert";
import LoadMoreButton from "@/shared/components/ui/LoadMoreButton";
import SectionHeader from "@/shared/components/ui/SectionHeader";
import { useCanWrite } from "@/shared/hooks/useOrgRole";
import { pagedListView } from "@/shared/lib/paged-list-view";

/** What paying extra principal saves, on the loans already recorded. */
export default function MortgagePayoff() {
  const canWrite = useCanWrite();
  const [showAddDialog, setShowAddDialog] = useState(false);
  const pages = useMortgagesPages();
  const { mode, rows: mortgages } = pagedListView(pages, pages.mortgages);

  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-5xl">
      <Link
        to="/mortgages"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground min-h-[44px]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to mortgages
      </Link>
      <SectionHeader title="Payoff calculator" subtitle="See what paying extra principal saves you in interest." />

      <ListPagesErrorAlert pages={pages} noun="mortgages" loadMessage="Couldn't load mortgages." />

      <PayoffPageBody mode={mode} mortgages={mortgages} onAdd={canWrite ? () => setShowAddDialog(true) : undefined} />

      {mode === "list" ? (
        <LoadMoreButton hasNextPage={pages.hasNextPage} isFetchingNextPage={pages.isFetchingNextPage} onLoadMore={pages.loadMore} />
      ) : null}

      {showAddDialog ? <AddMortgageDialog onClose={() => setShowAddDialog(false)} /> : null}
    </div>
  );
}
