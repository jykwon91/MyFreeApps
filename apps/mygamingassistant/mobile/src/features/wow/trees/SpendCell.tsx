import { TALENT_LONG_PRESS_MS } from "@mygamingassistant/api-client/wow/data/talents/talentConfig";
import type { SpendCellValue } from "@mygamingassistant/api-client/wow/types/shared/spendCellValue";
import { useTheme } from "@platform/mobile";
import Lock from "lucide-react-native/icons/lock";
import type { ReactNode } from "react";
import { Pressable, View, type AccessibilityActionEvent } from "react-native";
import { TREE_CELL_BORDER_PX, TREE_CELL_LOCK_PX, TREE_CELL_RADIUS_PX, TREE_CELL_RING_OFFSET_PX, TREE_CELL_RING_PX } from "../../../constants/wowTreeCellStyles";
import { useTreeCellColors } from "../../../hooks/useTreeCellColors";
import type { TreeCellState } from "../../../types/TreeCellState";
import RankCounter from "./RankCounter";

interface SpendCellProps {
  /** What a screen reader calls it: the name and its state in words, never the rank. */
  label: string;
  /** The rank, as the value of a slider. */
  value: SpendCellValue;
  state: TreeCellState;
  /** What the corner badge says in place of "rank/max". */
  counterText?: string;
  /** The cell the bar is showing. */
  isPicked: boolean;
  /** Said after the label and value, or null. */
  hint: string | null;
  size: number;
  left: number;
  top: number;
  testID: string;
  onAdd: () => void;
  onRemove: () => void;
  onShowDetails: () => void;
  /** The cell's picture. */
  children: ReactNode;
  addLabel: string;
  removeLabel: string;
  detailsLabel: string;
}

/** A closed cell is dashed (with a padlock); a placeholder, which no rank can open, is dotted and has none. */
const BORDER_STYLES: Readonly<Record<TreeCellState, "solid" | "dashed" | "dotted">> = { maxed: "solid", partial: "solid", open: "solid", locked: "dashed", placeholder: "dotted" };
const ACTIONS = { add: "increment", remove: "decrement", details: "showDetails" } as const;

/**
 * One cell of a spend tree. A tap adds a point and a long press takes one out; a scroll that starts on it cancels the press.
 * A screen reader gets a slider (swipe up or down adjusts it) with the same two moves and "what it does" as actions.
 * It shows pressing by a ring outside the cell and never by opacity, which would sink its rank counter's contrast.
 */
export default function SpendCell({ label, value, state, counterText, isPicked, hint, size, left, top, testID, onAdd, onRemove, onShowDetails, children, addLabel, removeLabel, detailsLabel }: SpendCellProps) {
  const { colors } = useTheme();
  const { cells } = useTreeCellColors();

  function onAction(event: AccessibilityActionEvent) {
    const actions: Record<string, () => void> = {
      [ACTIONS.add]: onAdd,
      [ACTIONS.remove]: onRemove,
      [ACTIONS.details]: onShowDetails,
    };
    actions[event.nativeEvent.actionName]?.();
  }

  return (
    <Pressable
      accessibilityActions={[
        { name: ACTIONS.add, label: addLabel },
        { name: ACTIONS.remove, label: removeLabel },
        { name: ACTIONS.details, label: detailsLabel },
      ]}
      accessibilityHint={hint ?? undefined}
      accessibilityLabel={label}
      accessibilityRole="adjustable"
      accessibilityValue={value}
      delayLongPress={TALENT_LONG_PRESS_MS}
      onAccessibilityAction={onAction}
      onLongPress={onRemove}
      onPress={onAdd}
      style={({ pressed }) => ({
        position: "absolute",
        left,
        top,
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: TREE_CELL_BORDER_PX,
        borderStyle: BORDER_STYLES[state],
        borderColor: cells[state].border,
        borderRadius: TREE_CELL_RADIUS_PX,
        backgroundColor: colors.card,
        // A press rings the cell in the text colour, over the picked ring's colour, for as long as the finger is down (the 500 ms long press included).
        ...(pressed || isPicked ? { outlineWidth: TREE_CELL_RING_PX, outlineColor: pressed ? colors.foreground : colors.primary, outlineOffset: TREE_CELL_RING_OFFSET_PX, outlineStyle: "solid" as const } : null),
      })}
      testID={testID}
    >
      {children}
      {state === "locked" ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", top: 2, left: 2, borderRadius: TREE_CELL_LOCK_PX, backgroundColor: colors.card }}>
          <Lock color={cells.locked.counter} size={TREE_CELL_LOCK_PX} />
        </View>
      ) : null}
      <RankCounter max={value.max} rank={value.now} state={state} text={counterText} />
    </Pressable>
  );
}
