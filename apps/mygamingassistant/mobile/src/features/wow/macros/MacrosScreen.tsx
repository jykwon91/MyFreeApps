import { SegmentedControl, useAnnouncement, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Keyboard, View } from "react-native";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { EMPTY_TAG_MACRO_DRAFT, MACRO_MESSAGES, MACROS_TEST_ID, MACROS_VIEWS } from "../../../constants/wowMacros";
import { useMacrosView } from "../../../hooks/useMacrosView";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import type { MacrosView } from "../../../types/MacrosView";
import { macrosViewHeading } from "../../../utils/macrosViewHeading";
import ClassMacrosView from "./ClassMacrosView";
import HoverCastView from "./HoverCastView";
import TagMacroView from "./TagMacroView";

const SEGMENTS = MACROS_VIEWS.map((view) => ({ value: view, label: MACRO_MESSAGES.views[view] }));

/** The website's /wow-forever/macros page: ready-made macros by class, hover-cast macros and the tag macro. */
export default function MacrosScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { colors, spacing } = useTheme();
  const [view, setView] = useMacrosView();
  // Kept here so another list and back doesn't lose what was typed.
  const [hoverSpell, setHoverSpell] = useState("");
  const [tagDraft, setTagDraft] = useState(EMPTY_TAG_MACRO_DRAFT);
  // Another list takes the old one's place without a new screen, so a screen reader is told what's there now.
  useAnnouncement(macrosViewHeading(view), "polite", { onChangeOnly: true });

  function show(next: MacrosView) {
    // The field being typed in goes away with its list, and its keyboard with it.
    Keyboard.dismiss();
    setView(next);
  }

  function renderView() {
    if (view === "hover") return <HoverCastView onSpellChange={setHoverSpell} spell={hoverSpell} />;
    if (view === "tag") return <TagMacroView draft={tagDraft} onChange={(patch) => setTagDraft((draft) => ({ ...draft, ...patch }))} />;
    return <ClassMacrosView />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID={MACROS_TEST_ID}>
      {/* Above the lists' scrolling, so the way to another list is always at hand. */}
      <View style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}>
        <SegmentedControl accessibilityLabel={MACRO_MESSAGES.viewLabel} onChange={show} segments={SEGMENTS} value={view} />
      </View>
      {renderView()}
    </View>
  );
}
