/** Editable classification form state of a review card; every value is a string. */
export interface ClassificationFields {
  game_id: string;
  map_id: string;
  target_zone_id: string;
  stand_zone_id: string;
  side: string;
  utility_type_id: string;
  title: string;
  notes: string;
  aim_anchor_x: string;
  aim_anchor_y: string;
  stand_anchor_x: string;
  stand_anchor_y: string;
  target_anchor_x: string;
  target_anchor_y: string;
  setup_seconds: string;
}
