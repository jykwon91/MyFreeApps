import { SEGMENT_KIND } from "@mygamingassistant/api-client/wow/data/raidPage";
import { RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";
import { formatDiscordTime } from "@mygamingassistant/api-client/wow/lib/raidTime";
import type { Segment } from "@mygamingassistant/api-client/wow/types/raid";
import { useTheme } from "@platform/mobile";
import { useState, type ReactNode } from "react";
import { Text } from "react-native";
import { RAID_DESCRIPTION_LINES, RAID_MESSAGES, RAID_TEST_IDS } from "../../../constants/wowRaid";
import SectionCard from "../shared/SectionCard";
import TextLink from "../shared/TextLink";

interface RaidDescriptionCardProps {
  segments: Segment[];
  now: number;
  /** The card has its final height (held to a few lines when it is long): what sits below it will not move again until the text changes. */
  onSettled?: () => void;
}

/** The leader's description: text as typed, mentions without their ids, Discord timestamps in the phone's zone. A long one is held to a few lines until "Show more". Left out when there is none. */
export default function RaidDescriptionCard({ segments, now, onSettled }: RaidDescriptionCardProps) {
  const { colors, fontSize } = useTheme();
  const [isLong, setIsLong] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  // A poll that brings other words is measured afresh: a description that got shorter is no longer held to a few lines.
  const [measured, setMeasured] = useState(segments);
  if (measured !== segments) {
    setMeasured(segments);
    setIsLong(false);
    setIsOpen(false);
  }
  if (segments.length === 0) return null;
  return (
    <SectionCard title={RAID_PAGE_COPY.aboutHeading}>
      <Text
        numberOfLines={isLong && !isOpen ? RAID_DESCRIPTION_LINES : undefined}
        onTextLayout={(event) => {
          // Too long at full height: it is held to a few lines, which lays it out once more.
          if (!isLong && event.nativeEvent.lines.length > RAID_DESCRIPTION_LINES) setIsLong(true);
          else onSettled?.();
        }}
        style={{ fontSize: fontSize.md, color: colors.foreground }}
        testID={RAID_TEST_IDS.description}
      >
        {segments.map((segment, index) => renderSegment(segment, index, now, colors.primary))}
      </Text>
      {isLong ? <TextLink isExpanded={isOpen} label={isOpen ? RAID_MESSAGES.showLess : RAID_MESSAGES.showMore} onPress={() => setIsOpen(!isOpen)} /> : null}
    </SectionCard>
  );
}

function renderSegment(segment: Segment, key: number, now: number, mentionColor: string): ReactNode {
  switch (segment.kind) {
    case SEGMENT_KIND.MENTION:
      return (
        <Text key={key} style={{ fontWeight: "600", color: mentionColor }}>
          {segment.text}
        </Text>
      );
    case SEGMENT_KIND.TIME:
      return <Text key={key}>{formatDiscordTime(segment.unix, segment.style, now)}</Text>;
    default:
      return <Text key={key}>{segment.text}</Text>;
  }
}
