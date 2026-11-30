import { PAYEE_RULE_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/payeeRuleMessages";
import { Alert } from "react-native";

/** Shows how many past payments the rule would refile and resolves true only if the person says to file them. */
export function askToApplyRuleToPast(payee: string, count: number): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      MSG.pastTitle,
      MSG.pastDescription(count, payee),
      [
        { text: MSG.pastSkip, style: "cancel", onPress: () => resolve(false) },
        { text: MSG.pastConfirm(count), onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
