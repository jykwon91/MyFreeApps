import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { dungeonPageHref } from "@mygamingassistant/api-client/wow/lib/dungeons/dungeonHref";
import { instanceDropText, instanceLevelText } from "@mygamingassistant/api-client/wow/lib/itemPages/describeItem";
import type { InstanceDrop } from "@mygamingassistant/api-client/wow/types/itemPages/instanceDrop";
import { INSTANCE_KIND } from "@mygamingassistant/api-client/wow/types/itemPages/instanceKind";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import DirectionsLink from "../shared/DirectionsLink";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import SourceRowFrame from "./SourceRowFrame";

interface InstanceDropRowProps {
  drop: InstanceDrop;
  /** Which dungeon page each instance id has; null until it loads, when it can't, and for a raid (which has no page). */
  slugs: ReadonlyMap<number, string> | null;
}

/** "Emperor Dagran Thaurissan · boss, level 59 · 19.8%", in Blackrock Depths. A dungeon's name opens its page; a raid's is plain text. Directions go to its door. */
export default function InstanceDropRow({ drop, slugs }: InstanceDropRowProps) {
  const { colors, fontSize } = useTheme();
  const slug = drop.instance.kind === INSTANCE_KIND.dungeon ? (slugs?.get(drop.instance.id) ?? null) : null;
  const where = ITEM_SOURCES_COPY.inInstance(drop.instance.name, instanceLevelText(drop.instance));
  const plain = <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{where}</Text>;
  return (
    <SourceRowFrame>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{instanceDropText(drop)}</Text>
      {slug ? (
        <WowLink fallback={plain} href={dungeonPageHref(slug)}>
          {(open) => <TextLink isSmall label={where} onPress={open} />}
        </WowLink>
      ) : (
        plain
      )}
      {drop.instance.entrance ? <DirectionsLink name={`${drop.instance.name} entrance`} spot={drop.instance.entrance} /> : null}
    </SourceRowFrame>
  );
}
