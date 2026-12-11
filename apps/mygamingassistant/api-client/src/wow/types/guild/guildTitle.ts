import type { GuildMember } from "./guildMember";
import type { TitleChallenger } from "./titleChallenger";
import type { GuildTitleDef } from "./guildTitleDef";

/** A title as awarded: its board's leaders hold it (ties share it), or the member who was first to reach a milestone. */
export interface GuildTitle extends GuildTitleDef {
  /** The board's id, or the milestone's key (`milestone`). */
  boardId: string;
  /** From a "This week" gains board. */
  weekly: boolean;
  /** Given for being first to reach a milestone: permanent, never shared or taken. */
  milestone: boolean;
  holders: GuildMember[];
  /** The leaders' number, as the board shows it ("1,204", "+40", "300 / 300"); a milestone's "first seen" day. */
  display: string;
  /** The closest member behind the holders; null when no one is. */
  challenger: TitleChallenger | null;
}
