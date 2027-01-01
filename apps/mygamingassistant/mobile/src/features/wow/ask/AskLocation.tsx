import type { AskToolDataState } from "@mygamingassistant/api-client/wow/types/ask/askToolDataState";
import { useState } from "react";
import WhereSheet from "../worldMap/WhereSheet";
import WhereSummaryRow from "../worldMap/WhereSummaryRow";

/** Where "nearest" starts when the question doesn't say, and your faction: the World Map's saved choices, changed with the map's own sheet. */
export default function AskLocation({ tools }: { tools: AskToolDataState }) {
  const [isOpen, setIsOpen] = useState(false);
  const { data, player, updatePlayer } = tools;
  if (data === null) return null;
  return (
    <>
      <WhereSummaryRow data={data.world} onPress={() => setIsOpen(true)} settings={player} />
      <WhereSheet changeSettings={updatePlayer} data={data.world} isOpen={isOpen} onClose={() => setIsOpen(false)} places={data.places} settings={player} />
    </>
  );
}
