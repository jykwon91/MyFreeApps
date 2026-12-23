import { guideProfession } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import { recipeProfession } from "@mygamingassistant/api-client/wow/lib/recipes/recipeProfession";
import { GUILD_ICON_SIZES } from "../../../../constants/wowGuild";
import RecipeNameOrPlain from "../../professions/RecipeNameOrPlain";

interface GuildHelpRecipeNameProps {
  /** The profession's id; undefined for a recipe nobody in the guild is known to make. */
  professionId: number | undefined;
  spell: number;
  name: string;
}

/** A guild recipe's icon and name, by the profession that makes it. */
export default function GuildHelpRecipeName({ professionId, spell, name }: GuildHelpRecipeNameProps) {
  const profession = professionId === undefined ? null : recipeProfession(guideProfession(professionId));
  return <RecipeNameOrPlain name={name} profession={profession} plainIconSize={GUILD_ICON_SIZES.profession} spell={spell} />;
}
