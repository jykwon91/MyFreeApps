import AdviceRefView from "@/games/wow-forever/components/advisor/AdviceRefView";
import PreBisMapLink from "@/games/wow-forever/components/preBis/PreBisMapLink";
import { ADVICE_LINK_CLASS } from "@/games/wow-forever/components/advisor/adviceStyles";
import type { AdviceLine } from "@mygamingassistant/api-client/wow/types/advisor/adviceLine";

/** One step or list entry: the words, what they name, and where. */
export default function AdviceLineView({ line }: { line: AdviceLine }) {
  return (
    <li className="break-words">
      {line.text ? <span className="mr-2">{line.text}</span> : null}
      {line.refs?.map((ref, index) => <AdviceRefView key={`${ref.kind}-${ref.name}-${index}`} advice={ref} />)}
      {line.spot !== undefined ? (
        <span className="block">
          <PreBisMapLink spot={line.spot} className={ADVICE_LINK_CLASS} />
        </span>
      ) : null}
    </li>
  );
}
