import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import { View } from "react-native";
import type { EntryRowContext } from "../../types/EntryRowContext";
import EntryRow from "./EntryRow";

interface EntryRowsProps {
  entries: readonly Entry[];
  context: EntryRowContext;
  testID: string;
}

/** Note rows, in the order given. */
export default function EntryRows({ entries, context, testID }: EntryRowsProps) {
  return (
    <View testID={testID}>
      {entries.map((entry) => (
        <EntryRow context={context} entry={entry} key={entry.client_id} />
      ))}
    </View>
  );
}
