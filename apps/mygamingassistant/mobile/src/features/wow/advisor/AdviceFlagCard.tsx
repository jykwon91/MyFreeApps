import { ADVISOR_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import type { AdviceFlag } from "@mygamingassistant/api-client/wow/types/advisor/adviceFlag";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ADVISOR_CARD_ICON_SIZE, ADVISOR_TEST_IDS } from "../../../constants/wowAdvisor";
import { useWowToneColors } from "../../../hooks/useWowToneColors";
import Disclosure from "../shared/Disclosure";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import AdviceGetsBlock from "./AdviceGetsBlock";
import AdviceIconView from "./AdviceIconView";
import AdviceLineView from "./AdviceLineView";
import AdviceReplacesBlock from "./AdviceReplacesBlock";

/** One thing to do: what, what you get, what it replaces, the next step; only the basis and long lists are tucked away. */
export default function AdviceFlagCard({ flag }: { flag: AdviceFlag }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const tones = useWowToneColors();
  const body = { fontSize: fontSize.md, color: colors.foreground };
  const muted = { fontSize: fontSize.md, color: colors.mutedForeground };
  return (
    <View
      style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={ADVISOR_TEST_IDS.card}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.md }}>
        <AdviceIconView icon={flag.icon} size={ADVISOR_CARD_ICON_SIZE} />
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          {flag.title}
        </Text>
      </View>
      <Text style={body}>{flag.why}</Text>
      {flag.proof ? <ProvenanceBadge {...flag.proof} /> : null}
      {flag.gets ? <AdviceGetsBlock gets={flag.gets} /> : null}
      {flag.replaces ? <AdviceReplacesBlock replaces={flag.replaces} /> : null}
      <View style={{ gap: spacing.xs }} testID={ADVISOR_TEST_IDS.steps}>
        <Text style={{ ...body, fontWeight: "600" }}>{ADVISOR_COPY.nextStep}</Text>
        {flag.steps.map((line, index) => (
          <View key={`${line.text}-${index}`} style={{ flexDirection: "row", gap: spacing.sm }}>
            <Text style={body}>{`${index + 1}.`}</Text>
            <View style={{ flex: 1 }}>
              <AdviceLineView line={line} />
            </View>
          </View>
        ))}
      </View>
      {flag.unconfirmed && flag.unconfirmed.length > 0 ? (
        <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: tones.caution }} testID={ADVISOR_TEST_IDS.unconfirmed}>
          <Text style={{ ...body, fontWeight: "600" }}>{ADVISOR_COPY.notConfirmed}</Text>
          {flag.unconfirmed.map((line) => (
            <Text key={line} style={muted}>
              {line}
            </Text>
          ))}
        </View>
      ) : null}
      {flag.more ? (
        <Disclosure label={flag.more.title}>
          {flag.more.lines.map((line, index) => (
            <AdviceLineView key={`${line.text}-${index}`} line={line} />
          ))}
        </Disclosure>
      ) : null}
      {flag.evidence.length > 0 ? (
        <Disclosure label={ADVISOR_COPY.basedOn}>
          {flag.evidence.map((line) => (
            <Text key={line} style={muted}>{`• ${line}`}</Text>
          ))}
        </Disclosure>
      ) : null}
      {flag.links.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg }}>
          {flag.links.map((link) => (
            <WowLink fallback={<Text style={muted}>{link.label}</Text>} href={link.to} key={link.to}>
              {(open) => <TextLink label={link.label} onPress={open} />}
            </WowLink>
          ))}
        </View>
      ) : null}
    </View>
  );
}
