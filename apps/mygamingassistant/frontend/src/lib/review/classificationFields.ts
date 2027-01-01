import type { Lineup, LineupAcceptBody } from "@mygamingassistant/api-client/types/game";
import type { ClassificationFields } from "@/types/review/classificationFields";
import type { GameMapZoneUtilityValue } from "@/types/lineup/gameMapZoneUtilityValue";

export function initFieldsFromLineup(lineup: Lineup): ClassificationFields {
  return {
    game_id: lineup.suggested_game_id ?? lineup.game_id ?? "",
    map_id: lineup.suggested_map_id ?? lineup.map_id ?? "",
    target_zone_id: lineup.suggested_target_zone_id ?? lineup.target_zone_id ?? "",
    stand_zone_id: lineup.suggested_stand_zone_id ?? lineup.stand_zone_id ?? "",
    side: lineup.suggested_side ?? lineup.side ?? "",
    utility_type_id: lineup.suggested_utility_type_id ?? lineup.utility_type_id ?? "",
    title: lineup.title ?? "",
    notes: lineup.notes ?? "",
    aim_anchor_x: lineup.aim_anchor_x != null ? String(lineup.aim_anchor_x) : "",
    aim_anchor_y: lineup.aim_anchor_y != null ? String(lineup.aim_anchor_y) : "",
    stand_anchor_x: lineup.stand_anchor_x != null ? String(lineup.stand_anchor_x) : "",
    stand_anchor_y: lineup.stand_anchor_y != null ? String(lineup.stand_anchor_y) : "",
    target_anchor_x: lineup.target_anchor_x != null ? String(lineup.target_anchor_x) : "",
    target_anchor_y: lineup.target_anchor_y != null ? String(lineup.target_anchor_y) : "",
    setup_seconds: lineup.setup_seconds != null ? String(lineup.setup_seconds) : "",
  };
}

export function fieldsToAcceptBody(fields: ClassificationFields): LineupAcceptBody {
  const body: LineupAcceptBody = {};
  if (fields.game_id) body.game_id = fields.game_id;
  if (fields.map_id) body.map_id = fields.map_id;
  if (fields.target_zone_id) body.target_zone_id = fields.target_zone_id;
  if (fields.stand_zone_id) body.stand_zone_id = fields.stand_zone_id;
  if (fields.side && ["side_a", "side_b", "any"].includes(fields.side)) {
    body.side = fields.side as "side_a" | "side_b" | "any";
  }
  if (fields.utility_type_id) body.utility_type_id = fields.utility_type_id;
  if (fields.title) body.title = fields.title;
  if (fields.notes) body.notes = fields.notes;
  const ax = parseFloat(fields.aim_anchor_x);
  if (!isNaN(ax)) body.aim_anchor_x = ax;
  const ay = parseFloat(fields.aim_anchor_y);
  if (!isNaN(ay)) body.aim_anchor_y = ay;
  const sax = parseFloat(fields.stand_anchor_x);
  if (!isNaN(sax)) body.stand_anchor_x = sax;
  const say = parseFloat(fields.stand_anchor_y);
  if (!isNaN(say)) body.stand_anchor_y = say;
  const tax = parseFloat(fields.target_anchor_x);
  if (!isNaN(tax)) body.target_anchor_x = tax;
  const tay = parseFloat(fields.target_anchor_y);
  if (!isNaN(tay)) body.target_anchor_y = tay;
  const sec = parseInt(fields.setup_seconds, 10);
  if (!isNaN(sec)) body.setup_seconds = sec;
  return body;
}

export function selectorValueFromFields(fields: ClassificationFields): GameMapZoneUtilityValue {
  return {
    gameId: fields.game_id,
    mapId: fields.map_id,
    standZoneId: fields.stand_zone_id,
    targetZoneId: fields.target_zone_id,
    utilityTypeId: fields.utility_type_id,
  };
}

export function applySelectorValue(
  fields: ClassificationFields,
  value: GameMapZoneUtilityValue,
): ClassificationFields {
  return {
    ...fields,
    game_id: value.gameId,
    map_id: value.mapId,
    stand_zone_id: value.standZoneId,
    target_zone_id: value.targetZoneId,
    utility_type_id: value.utilityTypeId,
  };
}

/** Human names of the backend-required fields still unset (Accept stays disabled while any remain). */
export function missingRequiredFieldNames(fields: ClassificationFields): string[] {
  const missing: string[] = [];
  if (!fields.target_zone_id) missing.push("target zone");
  if (!fields.stand_zone_id) missing.push("stand zone");
  if (!fields.side) missing.push("side");
  if (!fields.utility_type_id) missing.push("utility type");
  return missing;
}
