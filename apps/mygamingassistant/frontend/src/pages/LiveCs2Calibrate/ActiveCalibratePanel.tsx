import { Skeleton, AlertBox } from "@platform/ui";
import RegionPanel from "@/components/calibrate/region/RegionPanel";
import ZonesPanel from "@/components/calibrate/zones/ZonesPanel";
import DotsPanel from "@/components/calibrate/dots/DotsPanel";
import type { CvZonePolygon } from "@/types/desktop";
import type { ActivePanelArgs } from "./ActivePanelArgs";

/** The panel for the active section, or the loading / load-error state. */
export default function ActiveCalibratePanel(args: ActivePanelArgs) {
  const { draftHook } = args;
  if (draftHook.state.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (draftHook.state.loadError) {
    return (
      <AlertBox variant="error">
        <p className="font-medium">Couldn't load calibration.</p>
        <p className="text-xs">{draftHook.state.loadError}</p>
        <button
          type="button"
          onClick={() => void draftHook.reload()}
          className="mt-2 px-3 py-1 text-sm rounded-md border hover:bg-muted/40"
        >
          Retry
        </button>
      </AlertBox>
    );
  }
  if (args.section === "region") {
    return (
      <RegionPanel
        region={args.effectiveDraft.calibration.minimap_region}
        detectedResolution={args.detectedResolution}
        isDirty={draftHook.dirtySections.region}
        isSaving={false}
        snapshotHook={args.snapshotHook}
        onRegionChange={draftHook.setRegion}
        onSave={() => args.handleSaveSection("region")}
        onReset={() => draftHook.resetSection("region")}
        recaptureKey={args.recaptureKey}
      />
    );
  }
  if (args.section === "zones") {
    return (
      <ZonesPanel
        zones={args.effectiveDraft.zones}
        loadedZones={draftHook.state.loaded?.zones ?? []}
        regionIsEmpty={
          args.effectiveDraft.calibration.minimap_region.width <= 0 ||
          args.effectiveDraft.calibration.minimap_region.height <= 0
        }
        availableSlugs={args.availableSlugs}
        backgroundSrc={args.backgroundSrc}
        backgroundIsFallback={args.backgroundIsFallback}
        isDirty={draftHook.dirtySections.zones}
        isSaving={false}
        canUndo={draftHook.canUndo}
        canRedo={draftHook.canRedo}
        onUndo={draftHook.undo}
        onRedo={draftHook.redo}
        onZonesChange={(z) => draftHook.setZones(z as CvZonePolygon[])}
        onSave={() => args.handleSaveSection("zones")}
        onReset={() => draftHook.resetSection("zones")}
        onGoToRegion={() => args.setSection("region")}
      />
    );
  }
  // section === "dots"
  return (
    <DotsPanel
      params={args.effectiveDraft.calibration.dot_detection}
      loadedParams={
        draftHook.state.loaded?.calibration.dot_detection ??
        args.effectiveDraft.calibration.dot_detection
      }
      region={args.effectiveDraft.calibration.minimap_region}
      pipelineRunning={args.pipelineRunning}
      isDirty={draftHook.dirtySections.dots}
      isSaving={false}
      onParamsChange={draftHook.setDot}
      onSave={() => args.handleSaveSection("dots")}
      onReset={() => draftHook.resetSection("dots")}
      onStartPipeline={args.handleStartPipeline}
    />
  );
}
