import { TALENT_PLAN_SKELETON_LINES } from "@mygamingassistant/api-client/wow/data/builds/buildsConfig";

const LINES = Array.from({ length: TALENT_PLAN_SKELETON_LINES }, (_, i) => i);

/** The talent card while the class's trees load. */
export default function TalentPlanSkeleton() {
  return (
    <div data-testid="talent-plan-skeleton" aria-busy="true" className="rounded-xl border bg-card p-4 space-y-3">
      <div className="h-5 w-2/3 rounded bg-muted animate-pulse" />
      <div className="h-4 w-1/2 rounded bg-muted animate-pulse" />
      {LINES.map((line) => (
        <div key={line} className="h-4 w-48 rounded bg-muted animate-pulse" />
      ))}
      <div className="h-9 w-56 rounded bg-muted animate-pulse" />
    </div>
  );
}
