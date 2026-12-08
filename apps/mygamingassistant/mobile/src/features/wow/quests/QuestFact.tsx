import type { ProvenanceTag } from "@mygamingassistant/api-client/wow/types/provenance/provenanceTag";
import type { ReactNode } from "react";
import { View } from "react-native";
import { QUEST_TEST_IDS } from "../../../constants/wowQuests";
import SectionCard from "../shared/SectionCard";

interface QuestFactProps {
  label: string;
  tag: ProvenanceTag;
  children: ReactNode;
}

/** One part of the quest page ("Given by", "Objectives", …): its label and source tag, then the fact itself. */
export default function QuestFact({ label, tag, children }: QuestFactProps) {
  return (
    <View testID={QUEST_TEST_IDS.fact}>
      <SectionCard tag={tag} title={label}>
        {children}
      </SectionCard>
    </View>
  );
}
