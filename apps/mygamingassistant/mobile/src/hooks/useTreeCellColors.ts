import { useTheme } from "@platform/mobile";
import { darkTreeArrowColors, darkTreeCellColors, lightTreeArrowColors, lightTreeCellColors } from "../constants/wowTreeCellStyles";

/** The spend cells' and arrows' colours in the theme in use. */
export function useTreeCellColors() {
  const { isDark } = useTheme();
  return isDark ? { cells: darkTreeCellColors, arrows: darkTreeArrowColors } : { cells: lightTreeCellColors, arrows: lightTreeArrowColors };
}
