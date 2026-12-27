/**
 * ReviewCard — single pending lineup card in the review queue.
 *
 * Shows stand + aim screenshots, editable classification fields pre-populated
 * from classifier suggestions, and Accept / Re-classify / Hide action buttons.
 * Aim anchor is interactive: click the aim screenshot to reposition it.
 *
 * Accept button gating: the Accept button is disabled until all four
 * backend-required fields are set (target_zone_id, stand_zone_id, side,
 * utility_type_id). An inline hint lists the missing fields so the operator
 * knows exactly what to fill in.
 */
import { useState } from "react";
import { AlertCircle, Check, EyeOff, RefreshCw } from "lucide-react";
import { ConfirmDialog } from "@platform/ui";
import type { Lineup } from "@mygamingassistant/api-client/types/game";
import { useGameMapZoneUtilityOptions } from "@/hooks/useGameMapZoneUtilityOptions";
import { useReviewLineupActions } from "@/hooks/useReviewLineupActions";
import {
  applySelectorValue,
  initFieldsFromLineup,
  missingRequiredFieldNames,
  selectorValueFromFields,
} from "@/lib/review/classificationFields";
import GameMapZoneUtilitySelector from "@/components/lineup/GameMapZoneUtilitySelector";
import type { ClassificationFields } from "@/types/review/classificationFields";
import ClassifierFlags from "./ClassifierFlags";
import ConfidenceBadge from "./ConfidenceBadge";
import { confidenceBorderClass } from "./confidenceUtils";
import ReviewScreenshot from "./ReviewScreenshot";
import MinimapPinEditor from "./MinimapPinEditor";

// ---------------------------------------------------------------------------
// ReviewCard component
// ---------------------------------------------------------------------------

export interface ReviewCardProps {
  lineup: Lineup;
  checked: boolean;
  onCheckToggle: () => void;
}

export default function ReviewCard({
  lineup,
  checked,
  onCheckToggle,
}: ReviewCardProps) {
  const [fields, setFields] = useState<ClassificationFields>(() =>
    initFieldsFromLineup(lineup),
  );

  const [hideConfirmOpen, setHideConfirmOpen] = useState(false);

  const setField = (key: keyof ClassificationFields, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const { handleAccept, handleHide, handleReclassify, isAccepting, isHiding, isReclassifying } =
    useReviewLineupActions(lineup, {
      onReclassified: setFields,
      onHidden: () => setHideConfirmOpen(false),
    });

  // Classification data (cascading: game → map → zones/utility).
  const options = useGameMapZoneUtilityOptions(fields.game_id, fields.map_id);

  // Minimap is resolved reactively from the operator-selected map. A pending
  // lineup's own map_id is null until accept, so it cannot drive this — see
  // the PR description for the full P1/P2 analysis.
  const minimapUrl = options.selectedMap?.minimap_url ?? null;

  const handleAnchorChange = (x: number, y: number) => {
    setField("aim_anchor_x", x.toFixed(4));
    setField("aim_anchor_y", y.toFixed(4));
  };

  const aimX = fields.aim_anchor_x !== "" ? parseFloat(fields.aim_anchor_x) : null;
  const aimY = fields.aim_anchor_y !== "" ? parseFloat(fields.aim_anchor_y) : null;
  const borderClass = confidenceBorderClass(lineup.classification_confidence);

  // Gate Accept until all four backend-required fields are populated.
  // The backend raises 422 "missing required fields: target_zone_id,
  // stand_zone_id, side, utility_type_id" when any are null.
  const missingRequiredFields = missingRequiredFieldNames(fields);
  const canAccept = missingRequiredFields.length === 0;

  return (
    <div className={`rounded-lg border-2 bg-card overflow-hidden ${borderClass}`}>
      {/* Card header */}
      <div className="px-4 py-3 border-b flex items-start gap-3">
        <input
          type="checkbox"
          checked={checked}
          onChange={onCheckToggle}
          aria-label={`Select ${lineup.title}`}
          className="mt-1 w-4 h-4 rounded cursor-pointer accent-primary"
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-sm">{lineup.title}</span>
            <ConfidenceBadge confidence={lineup.classification_confidence} />
          </div>
          <div className="text-xs text-muted-foreground mt-0.5 space-x-2">
            {lineup.attribution_author && (
              <span>{lineup.attribution_author}</span>
            )}
            {lineup.chapter_title && lineup.chapter_title !== lineup.title && (
              <span className="opacity-70">{lineup.chapter_title}</span>
            )}
          </div>
        </div>
      </div>

      {/* Screenshots */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3">
        <div>
          <p className="text-xs text-muted-foreground mb-1.5 font-medium">
            Stand position
          </p>
          <ReviewScreenshot
            src={lineup.stand_screenshot_url}
            alt={`${lineup.title} — stand`}
          />
        </div>
        <div>
          <p className="text-xs text-muted-foreground mb-1.5 font-medium">
            Aim reference{" "}
            <span className="opacity-60">(click to set anchor)</span>
          </p>
          <ReviewScreenshot
            src={lineup.aim_screenshot_url}
            alt={`${lineup.title} — aim`}
            aimAnchorX={aimX}
            aimAnchorY={aimY}
            interactive
            onAnchorChange={handleAnchorChange}
          />
          <div className="flex gap-2 mt-2">
            <label className="flex-1">
              <span className="text-xs text-muted-foreground">Anchor X</span>
              <input
                type="number"
                min={0}
                max={1}
                step={0.01}
                value={fields.aim_anchor_x}
                onChange={(e) => setField("aim_anchor_x", e.target.value)}
                className="mt-0.5 w-full h-8 rounded border border-input bg-background px-2 text-xs"
                placeholder="0.0–1.0"
              />
            </label>
            <label className="flex-1">
              <span className="text-xs text-muted-foreground">Anchor Y</span>
              <input
                type="number"
                min={0}
                max={1}
                step={0.01}
                value={fields.aim_anchor_y}
                onChange={(e) => setField("aim_anchor_y", e.target.value)}
                className="mt-0.5 w-full h-8 rounded border border-input bg-background px-2 text-xs"
                placeholder="0.0–1.0"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Minimap pin editor */}
      <div className="px-3 pb-3">
        <p className="text-xs text-muted-foreground mb-1.5 font-medium">
          Minimap positions{" "}
          {minimapUrl ? (
            <span className="opacity-60">(drag pins to refine)</span>
          ) : (
            <span className="opacity-60">
              (pick a game and map below to load the minimap)
            </span>
          )}
        </p>
        <MinimapPinEditor
          lineup={lineup}
          minimapUrl={minimapUrl}
          standAnchorX={fields.stand_anchor_x}
          standAnchorY={fields.stand_anchor_y}
          targetAnchorX={fields.target_anchor_x}
          targetAnchorY={fields.target_anchor_y}
          onStandChange={(x, y) => {
            setField("stand_anchor_x", x.toFixed(4));
            setField("stand_anchor_y", y.toFixed(4));
          }}
          onTargetChange={(x, y) => {
            setField("target_anchor_x", x.toFixed(4));
            setField("target_anchor_y", y.toFixed(4));
          }}
          onResetStand={() => {
            setField("stand_anchor_x", "");
            setField("stand_anchor_y", "");
          }}
          onResetTarget={() => {
            setField("target_anchor_x", "");
            setField("target_anchor_y", "");
          }}
          disabled={isAccepting}
        />
      </div>

      {/* Classification fields */}
      <div className="px-3 pb-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
        <GameMapZoneUtilitySelector
          variant="compact"
          fields={["game", "map", "utility", "standZone", "targetZone"]}
          value={selectorValueFromFields(fields)}
          options={options}
          onChange={(next) => setFields((prev) => applySelectorValue(prev, next))}
        />

        <label className="flex flex-col gap-0.5">
          <span className="text-xs text-muted-foreground">Side</span>
          <select
            value={fields.side}
            onChange={(e) => setField("side", e.target.value)}
            className="h-8 rounded border border-input bg-background px-2 text-xs"
          >
            <option value="">— choose —</option>
            <option value="side_a">Side A (Attack/T)</option>
            <option value="side_b">Side B (Defense/CT)</option>
            <option value="any">Any (both sides)</option>
          </select>
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="text-xs text-muted-foreground">Setup seconds</span>
          <input
            type="number"
            min={0}
            value={fields.setup_seconds}
            onChange={(e) => setField("setup_seconds", e.target.value)}
            className="h-8 rounded border border-input bg-background px-2 text-xs"
            placeholder="e.g. 3"
          />
        </label>

        <label className="col-span-2 sm:col-span-1 flex flex-col gap-0.5">
          <span className="text-xs text-muted-foreground">Title</span>
          <input
            type="text"
            value={fields.title}
            onChange={(e) => setField("title", e.target.value)}
            className="h-8 rounded border border-input bg-background px-2 text-xs"
            placeholder="Lineup title"
          />
        </label>

        <label className="col-span-2 sm:col-span-3 flex flex-col gap-0.5">
          <span className="text-xs text-muted-foreground">Notes</span>
          <input
            type="text"
            value={fields.notes}
            onChange={(e) => setField("notes", e.target.value)}
            className="h-8 rounded border border-input bg-background px-2 text-xs"
            placeholder="Optional notes"
          />
        </label>
      </div>

      <ClassifierFlags codes={lineup.classification_error_codes ?? []} />

      {/* Classifier reasoning */}
      {lineup.classification_reasoning && (
        <div className="px-3 pb-3">
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer select-none hover:text-foreground">
              Classifier reasoning
            </summary>
            <p className="mt-1 whitespace-pre-wrap leading-relaxed">
              {lineup.classification_reasoning}
            </p>
          </details>
        </div>
      )}

      {/* Action buttons */}
      <div className="px-3 pb-3 space-y-2">
        {/* Inline hint when Accept is blocked by missing required fields */}
        {!canAccept && !isAccepting && (
          <div
            className="flex items-start gap-1.5 text-xs text-muted-foreground"
            role="status"
            aria-live="polite"
          >
            <AlertCircle
              className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-500"
              aria-hidden
            />
            <span>
              Set required fields to accept:{" "}
              <span className="font-medium">{missingRequiredFields.join(", ")}</span>
            </span>
          </div>
        )}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => handleAccept(fields)}
            disabled={isAccepting || !canAccept}
            aria-disabled={!canAccept}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 h-8 text-xs font-medium text-primary-foreground disabled:opacity-50"
          >
            <Check className={`w-3.5 h-3.5 ${isAccepting ? "animate-pulse" : ""}`} />
            {isAccepting ? "Accepting…" : "Accept"}
          </button>

          <button
            type="button"
            onClick={handleReclassify}
            disabled={isReclassifying}
            className="inline-flex items-center gap-1.5 rounded-md border px-3 h-8 text-xs font-medium disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isReclassifying ? "animate-spin" : ""}`}
            />
            {isReclassifying ? "Classifying…" : "Re-classify"}
          </button>

          <button
            type="button"
            onClick={() => setHideConfirmOpen(true)}
            disabled={isHiding}
            className="inline-flex items-center gap-1.5 rounded-md border border-destructive/30 px-3 h-8 text-xs font-medium text-destructive disabled:opacity-50 hover:bg-destructive/10 ml-auto"
          >
            <EyeOff className="w-3.5 h-3.5" />
            {isHiding ? "Hiding…" : "Hide"}
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={hideConfirmOpen}
        title="Hide this lineup?"
        description="It can be recovered from the database."
        confirmLabel="Hide"
        variant="destructive"
        isLoading={isHiding}
        onConfirm={handleHide}
        onCancel={() => setHideConfirmOpen(false)}
      />
    </div>
  );
}
