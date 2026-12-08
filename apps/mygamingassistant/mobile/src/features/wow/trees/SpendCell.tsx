import { TALENT_LONG_PRESS_MS } from "@mygamingassistant/api-client/wow/data/talents/talentConfig";
import type { SpendCellValue } from "@mygamingassistant/api-client/wow/types/shared/spendCellValue";
import { useTheme } from "@platform/mobile";
import Lock from "lucide-react-native/icons/lock";
import type { ReactNode } from "react";
import { Pressable, View, type AccessibilityActionEvent } from "react-native";
import { TREE_CELL_BORDER_PX, TREE_CELL_LOCK_PX, TREE_CELL_PRESSED_BORDER_PX, TREE_CELL_RADIUS_PX } from "../../../constants/wowTreeCellStyles";
import { useTreeCellColors } from "../../../hooks/useTreeCellColors";
import type { TreeCellState } from "../../../types/TreeCellState";
import RankCounter from "./RankCounter";

interface SpendCellProps {
  /** What a screen reader calls it: the name and its state in words, never the rank. */
  label: string;
  /** The rank, as the value of a slider. */
  value: SpendCellValue;
  state: TreeCellState;
  /** The cell the bar is showing. */
  isPicked: boolean;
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

const ACTIONS = { add: "increment", remove: "decrement", details: "showDetails", activate: "activate" } as const;

/**
 * One cell of a spend tree. A tap adds a point and a long press takes one out; a scroll that starts on it cancels the press.
 * A screen reader gets a slider (swipe up or down adjusts it) with the same two moves and "what it does" as actions.
 * It shows pressing by a thicker border and never by opacity, which would sink its rank counter's contrast.
 */
export default function SpendCell({ label, value, state, isPicked, size, left, top, testID, onAdd, onRemove, onShowDetails, children, addLabel, removeLabel, detailsLabel }: SpendCellProps) {
  const { colors } = useTheme();
  const { cells } = useTreeCellColors();

  function onAction(event: AccessibilityActionEvent) {
    const actions: Record<string, () => void> = {
      [ACTIONS.add]: onAdd,
      [ACTIONS.activate]: onAdd,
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
        { name: ACTIONS.activate },
        { name: ACTIONS.details, label: detailsLabel },
      ]}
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
        borderWidth: pressed ? TREE_CELL_PRESSED_BORDER_PX : TREE_CELL_BORDER_PX,
        borderStyle: state === "locked" ? "dashed" : "solid",
        borderColor: cells[state].border,
        borderRadius: TREE_CELL_RADIUS_PX,
        backgroundColor: colors.card,
        ...(isPicked ? { outlineWidth: 2, outlineColor: colors.primary, outlineOffset: 2, outlineStyle: "solid" as const } : null),
      })}
      testID={testID}
    >
      {children}
      {state === "locked" ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", top: 2, left: 2, borderRadius: TREE_CELL_LOCK_PX, backgroundColor: colors.card }}>
          <Lock color={cells.locked.counter} size={TREE_CELL_LOCK_PX} />
        </View>
      ) : null}
      <RankCounter max={value.max} rank={value.now} state={state} />
    </Pressable>
  );
}
