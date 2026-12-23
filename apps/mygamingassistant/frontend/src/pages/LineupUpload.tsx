/**
 * LineupUpload — manual lineup upload form.
 * Route: /lineups/new
 *
 * Upload flow:
 *   1. User selects a game → map → zones + utility → fills metadata
 *   2. User selects stand screenshot → requests presigned PUT URL →
 *      PUTs file directly to MinIO with XHR progress
 *   3. Same for aim screenshot (+ optional aim anchor click on preview)
 *   4. Submit → POST /api/lineups?lineup_id=... → redirect to map page
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import {
  FormField,
  LoadingButton,
  Select,
  showError,
  showSuccess,
} from "@platform/ui";
import { useGetMapsQuery } from "@mygamingassistant/api-client/store/gamesApi";
import { useGameMapZoneUtilityOptions } from "@/hooks/useGameMapZoneUtilityOptions";
import { useLineupGames } from "@/hooks/useLineupGames";
import { useCreateLineupMutation, useGetUploadUrlMutation } from "@mygamingassistant/api-client/store/lineupsApi";
import type { LineupCreate } from "@mygamingassistant/api-client/types/game";
import type { UploadUrlPair } from "@/types/lineup/uploadUrlPair";
import { useScreenshotUpload } from "@/hooks/useScreenshotUpload";
import { EMPTY_GAME_MAP_ZONE_UTILITY } from "@/lib/lineup/gameMapZoneUtilityCascade";
import type { GameMapZoneUtilityValue } from "@/types/lineup/gameMapZoneUtilityValue";
import GameMapZoneUtilitySelector from "@/components/lineup/GameMapZoneUtilitySelector";
import StandScreenshotPanel from "@/components/lineup/StandScreenshotPanel";
import AimScreenshotPanel from "@/components/lineup/AimScreenshotPanel";

interface FormValues {
  game_id: string;
  map_id: string;
  target_zone_id: string;
  stand_zone_id: string;
  side: "side_a" | "side_b" | "any";
  utility_type_id: string;
  title: string;
  notes: string;
  setup_seconds: string;
}

export default function LineupUpload() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Read once: a later URL change must not move the user's form.
  const [defaultGameSlug] = useState(() => searchParams.get("game") ?? "");
  const [defaultMapSlug] = useState(() => searchParams.get("map") ?? "");

  // The cascade starts from the ?game=&map= slugs; once the user picks anything
  // their selection wins. Slugs resolve to ids as the games/maps load.
  const { data: games } = useLineupGames();
  const { data: defaultMaps } = useGetMapsQuery(defaultGameSlug, { skip: !defaultGameSlug });
  const [picked, setPicked] = useState<GameMapZoneUtilityValue | null>(null);
  const selection: GameMapZoneUtilityValue = picked ?? {
    ...EMPTY_GAME_MAP_ZONE_UTILITY,
    gameId: games?.find((g) => g.slug === defaultGameSlug)?.id ?? "",
    mapId: defaultMaps?.find((m) => m.slug === defaultMapSlug)?.id ?? "",
  };
  const options = useGameMapZoneUtilityOptions(selection.gameId, selection.mapId);
  const { selectedGame, selectedMap } = options;

  const [lineupIdFromUrl, setLineupIdFromUrl] = useState<string | null>(null);

  // Aim anchor (click on aim preview to set)
  const [aimAnchor, setAimAnchor] = useState<{ x: number; y: number } | null>(null);
  const aimPreviewRef = useRef<HTMLDivElement>(null);

  const [getUploadUrl] = useGetUploadUrlMutation();
  const [createLineup, { isLoading: isCreating }] = useCreateLineupMutation();

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitted },
  } = useForm<FormValues>({
    defaultValues: {
      game_id: "",
      map_id: "",
      target_zone_id: "",
      stand_zone_id: "",
      side: "side_a",
      utility_type_id: "",
      title: "",
      notes: "",
      setup_seconds: "",
    },
  });

  // Sync the cascade selection → form values (the hidden inputs carry validation)
  const { gameId, mapId, standZoneId, targetZoneId, utilityTypeId } = selection;
  useEffect(() => {
    const opts = { shouldValidate: isSubmitted };
    setValue("game_id", gameId, opts);
    setValue("map_id", mapId, opts);
    setValue("stand_zone_id", standZoneId, opts);
    setValue("target_zone_id", targetZoneId, opts);
    setValue("utility_type_id", utilityTypeId, opts);
  }, [gameId, mapId, standZoneId, targetZoneId, utilityTypeId, isSubmitted, setValue]);

  // Request the upload URL pair on first file select (both slots at once)
  const [uploadUrlData, setUploadUrlData] = useState<UploadUrlPair | null>(null);

  async function ensureUploadUrls() {
    if (uploadUrlData) return uploadUrlData;
    const result = await getUploadUrl().unwrap();
    setUploadUrlData(result);
    setLineupIdFromUrl(result.lineup_id);
    return result;
  }

  const stand = useScreenshotUpload(async () => {
    const urls = await ensureUploadUrls();
    return { key: urls.stand_object_key, url: urls.stand_upload_url };
  });
  const aim = useScreenshotUpload(async () => {
    const urls = await ensureUploadUrls();
    return { key: urls.aim_object_key, url: urls.aim_upload_url };
  });
  const standKey = stand.key;
  const aimKey = aim.key;

  // Aim anchor click handler
  const handleAimClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const div = aimPreviewRef.current;
    if (!div) return;
    const rect = div.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setAimAnchor({
      x: Math.max(0, Math.min(1, x)),
      y: Math.max(0, Math.min(1, y)),
    });
  }, []);

  const onSubmit = handleSubmit(async (values) => {
    if (!standKey || !aimKey) {
      showError("Please upload both screenshots before saving.");
      return;
    }

    if (!selectedGame || !selectedMap) {
      showError("Pick a game and map before saving.");
      return;
    }

    const payload: LineupCreate = {
      game_id: values.game_id,
      map_id: values.map_id,
      target_zone_id: values.target_zone_id,
      stand_zone_id: values.stand_zone_id,
      side: values.side,
      utility_type_id: values.utility_type_id,
      title: values.title,
      notes: values.notes || undefined,
      stand_screenshot_key: standKey,
      aim_screenshot_key: aimKey,
      aim_anchor_x: aimAnchor?.x,
      aim_anchor_y: aimAnchor?.y,
      setup_seconds: values.setup_seconds ? parseInt(values.setup_seconds, 10) : undefined,
    };

    await createLineup({
      payload,
      lineup_id: lineupIdFromUrl ?? undefined,
    }).unwrap();

    showSuccess("Lineup saved.");
    const targetZoneSlug = options.zones.find((z) => z.id === values.target_zone_id)?.slug;
    const zonePart = targetZoneSlug ? `?zone=${targetZoneSlug}` : "";
    navigate(`/${selectedGame.slug}/${selectedMap.slug}${zonePart}`);
  });

  const cascadeErrors = {
    game: errors.game_id?.message,
    map: errors.map_id?.message,
    targetZone: errors.target_zone_id?.message,
    standZone: errors.stand_zone_id?.message,
    utility: errors.utility_type_id?.message,
  };

  const sideOptions = selectedGame
    ? [
        { value: "side_a", label: selectedGame.side_a_label ?? "Side A" },
        { value: "side_b", label: selectedGame.side_b_label ?? "Side B" },
        { value: "any", label: "Any (both sides)" },
      ]
    : [
        { value: "side_a", label: "Side A" },
        { value: "side_b", label: "Side B" },
        { value: "any", label: "Any" },
      ];

  const isUploadBusy = stand.uploading || aim.uploading;
  const canSubmit = !isCreating && !isUploadBusy && !!standKey && !!aimKey;

  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-3xl">
      <h1 className="text-2xl font-semibold">Add Lineup</h1>

      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        {/* Game, map, target zone, stand zone */}
        <GameMapZoneUtilitySelector
          variant="form"
          fields={["game", "map", "targetZone", "standZone"]}
          value={selection}
          options={options}
          onChange={setPicked}
          errors={cascadeErrors}
        />

        {/* Side */}
        <FormField label="Side">
          {(field) => (
            <>
              <Select
                {...register("side", { required: "Side is required" })}
                {...field}
              >
                {sideOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </Select>
              {errors.side && <p className="text-xs text-destructive mt-1">{errors.side.message}</p>}
            </>
          )}
        </FormField>

        {/* Utility type */}
        <GameMapZoneUtilitySelector
          variant="form"
          fields={["utility"]}
          value={selection}
          options={options}
          onChange={setPicked}
          errors={cascadeErrors}
        />

        {/* Validation lives on hidden inputs: the selects above are controlled by the cascade. */}
        <input type="hidden" {...register("game_id", { required: "Game is required" })} />
        <input type="hidden" {...register("map_id", { required: "Map is required" })} />
        <input type="hidden" {...register("target_zone_id", { required: "Target zone is required" })} />
        <input type="hidden" {...register("stand_zone_id", { required: "Stand zone is required" })} />
        <input type="hidden" {...register("utility_type_id", { required: "Utility type is required" })} />

        {/* Title */}
        <FormField label="Title" required>
          {(field) => (
            <>
              <input
                {...register("title", { required: "Title is required" })}
                type="text"
                placeholder="e.g. A-site smoke from CT spawn"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
                {...field}
              />
              {errors.title && <p className="text-xs text-destructive mt-1">{errors.title.message}</p>}
            </>
          )}
        </FormField>

        {/* Notes */}
        <FormField label="Notes (optional)">
          {(field) => (
            <>
              <textarea
                {...register("notes")}
                rows={3}
                placeholder="Step-by-step notes, crouch/jump timing, etc."
                className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 resize-y"
                {...field}
              />
            </>
          )}
        </FormField>

        {/* Setup seconds */}
        <FormField label="Setup time (seconds, optional)">
          {(field) => (
            <>
              <input
                {...register("setup_seconds")}
                type="number"
                min={0}
                max={120}
                placeholder="e.g. 8"
                className="w-32 rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
                {...field}
              />
            </>
          )}
        </FormField>

        {/* Screenshots */}
        <div className="grid sm:grid-cols-2 gap-4">
          <StandScreenshotPanel
            preview={stand.preview}
            uploading={stand.uploading}
            progress={stand.progress}
            uploaded={stand.uploaded}
            onFilesSelected={stand.onFilesSelected}
            onChange={stand.reset}
          />
          <AimScreenshotPanel
            preview={aim.preview}
            previewRef={aimPreviewRef}
            uploading={aim.uploading}
            progress={aim.progress}
            uploaded={aim.uploaded}
            anchor={aimAnchor}
            onFilesSelected={aim.onFilesSelected}
            onPreviewClick={handleAimClick}
            onChange={() => { aim.reset(); setAimAnchor(null); }}
          />
        </div>


        {/* Submit */}
        <div className="pt-2 flex gap-3">
          <LoadingButton
            type="submit"
            isLoading={isCreating || isUploadBusy}
            loadingText={isUploadBusy ? "Uploading screenshots…" : "Saving…"}
            disabled={!canSubmit}
          >
            Save Lineup
          </LoadingButton>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="px-4 py-2 rounded-md text-sm hover:bg-muted/40 transition-colors"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
