import type { Agent, Lineup, UtilityTypeRead, ZoneRead } from "../types/game";

export function zoneRead(name: string, slug = name.toLowerCase().replace(/\s+/g, "-")): ZoneRead {
  return { id: `z-${slug}`, slug, name, polygon_points: [] };
}

export function agentRead(slug: string, role: string | null, name = slug): Agent {
  return { id: `a-${slug}`, slug, name, role };
}

export function utilityTypeRead(slug: string, overrides: Partial<UtilityTypeRead> = {}): UtilityTypeRead {
  return { id: `u-${slug}`, slug, name: slug, placement: "thrown", agent: null, ...overrides };
}

/** A lineup with nothing set but the fields every lineup has; a test names the ones it cares about. */
export function makeLineup(overrides: Partial<Lineup> & { id: string }): Lineup {
  return {
    game_id: "g-1",
    map_id: "m-1",
    target_zone_id: null,
    stand_zone_id: null,
    side: "any",
    utility_type_id: null,
    title: "",
    notes: null,
    stand_screenshot_url: null,
    aim_screenshot_url: null,
    landing_screenshot_url: null,
    clip_url: null,
    clip_url_original: null,
    clip_trim_start_s: null,
    clip_trim_end_s: null,
    clip_source_start_in_video_s: null,
    landing_clip_url: null,
    landing_clip_url_original: null,
    landing_clip_trim_start_s: null,
    landing_clip_trim_end_s: null,
    landing_clip_source_start_in_video_s: null,
    stand_clip_url: null,
    aim_clip_url: null,
    stand_clip_offset_s: null,
    aim_clip_offset_s: null,
    aim_anchor_x: null,
    aim_anchor_y: null,
    stand_anchor_x: null,
    stand_anchor_y: null,
    target_anchor_x: null,
    target_anchor_y: null,
    effective_stand_x: null,
    effective_stand_y: null,
    effective_target_x: null,
    effective_target_y: null,
    setup_seconds: null,
    technique: null,
    attribution_url: null,
    attribution_author: null,
    status: "accepted",
    youtube_video_id: null,
    chapter_start_seconds: null,
    chapter_title: null,
    suggested_game_id: null,
    suggested_map_id: null,
    suggested_target_zone_id: null,
    suggested_stand_zone_id: null,
    suggested_side: null,
    suggested_utility_type_id: null,
    classification_confidence: null,
    classification_reasoning: null,
    classification_error_codes: [],
    target_zone: null,
    stand_zone: null,
    utility_type: null,
    ...overrides,
  };
}
