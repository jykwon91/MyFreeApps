import DashboardSkeleton from "@/app/features/dashboard/DashboardSkeleton";

/**
 * The dashboard's loading state with the page's own padding, so the same
 * skeleton fills the same space while the page's code downloads (the route
 * fallback) and while its data loads (the page itself).
 */
export default function DashboardRouteFallback() {
  return (
    <div className="p-4 sm:p-8">
      <DashboardSkeleton />
    </div>
  );
}
