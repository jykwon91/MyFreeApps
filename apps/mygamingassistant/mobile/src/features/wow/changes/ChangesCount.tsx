import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { CHANGES_TEST_IDS } from "../../../constants/wowChanges";
import ChangesCountSkeleton from "./ChangesCountSkeleton";

interface ChangesCountProps {
  /** "1,234 changes"; undefined until the category's rows are in. */
  count: string | undefined;
  isLoading: boolean;
}

/** How many rows match: a bar of the same height while they load, nothing if they couldn't. */
export default function ChangesCount({ count, isLoading }: ChangesCountProps) {
  const { colors, fontSize } = useTheme();
  if (count !== undefined) {
    return (
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={CHANGES_TEST_IDS.count}>
        {count}
      </Text>
    );
  }
  return isLoading ? <ChangesCountSkeleton /> : null;
}
