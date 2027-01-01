import { useState } from "react";
import { View } from "react-native";
import FoldToggle from "../../components/FoldToggle";
import { COMPANY_RESEARCH_MESSAGES as MESSAGES } from "../../constants/companyResearch";
import type { ResearchSourcesProps } from "../../types/ResearchSourcesProps";
import ResearchSourceRow from "./ResearchSourceRow";

/** How many pages the research came from, opening to the list of them, closed at first as on the website. */
export default function ResearchSources({ sources }: ResearchSourcesProps) {
  const [isOpen, setIsOpen] = useState(false);
  if (sources.length === 0) return null;
  return (
    <View>
      <FoldToggle hint={MESSAGES.toggleSources} isOpen={isOpen} label={MESSAGES.sources(sources.length)} onToggle={() => setIsOpen((open) => !open)} />
      {isOpen ? sources.map((source) => <ResearchSourceRow key={source.id} source={source} />) : null}
    </View>
  );
}
