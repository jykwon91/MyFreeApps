import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { BEAST_SORT, BEAST_SORT_LABEL } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsConfig";
import type { BeastSort } from "@mygamingassistant/api-client/wow/types/hunterPets/beastSort";
import ChoiceField from "./ChoiceField";

const OPTIONS = Object.values(BEAST_SORT).map((sort) => ({ value: sort, label: BEAST_SORT_LABEL[sort] }));

/** The order the beasts are listed in. */
export default function SortField({ sort, onChange }: { sort: BeastSort; onChange: (sort: BeastSort) => void }) {
  return <ChoiceField label={HUNTER_PETS_COPY.sortLabel} onSelect={onChange} options={OPTIONS} value={sort} />;
}
