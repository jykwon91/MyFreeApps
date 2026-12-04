import { LOGIN_ERRORS } from "@mygamingassistant/api-client/wow/data/serverStatus/loginErrors";
import { LOGIN_HELP_COPY } from "@mygamingassistant/api-client/wow/data/serverStatus/serverStatusCopy";
import { searchLoginErrors } from "@mygamingassistant/api-client/wow/lib/serverStatus/searchLoginErrors";
import { SearchField, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text } from "react-native";
import { SERVER_STATUS_MESSAGES } from "../../../constants/serverStatus";
import LoginErrorCard from "./LoginErrorCard";
import SectionCard from "../shared/SectionCard";

/** Common login and connection errors, searchable by code or words. It ships with the app, so it works offline. */
export default function LoginHelpSection() {
  const { colors, fontSize } = useTheme();
  const [query, setQuery] = useState("");
  const matches = searchLoginErrors(LOGIN_ERRORS, query);
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <SectionCard title={LOGIN_HELP_COPY.heading}>
      <Text style={note}>{LOGIN_HELP_COPY.intro}</Text>
      <SearchField
        accessibilityLabel={LOGIN_HELP_COPY.searchLabel}
        onChangeText={setQuery}
        onClear={() => setQuery("")}
        placeholder={SERVER_STATUS_MESSAGES.loginSearchPlaceholder}
        value={query}
      />
      {matches.length === 0 ? <Text style={note}>{LOGIN_HELP_COPY.noMatch}</Text> : matches.map((entry) => <LoginErrorCard entry={entry} key={entry.id} />)}
    </SectionCard>
  );
}
