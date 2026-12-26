import { PAYEE_RULE_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/payeeRuleMessages";
import { askChoice } from "@platform/mobile";

/** Shows how many past payments the rule would refile and resolves true only if the person says to file them. */
export function askToApplyRuleToPast(payee: string, count: number): Promise<boolean> {
  return new Promise((resolve) => {
    askChoice(
      MSG.pastTitle,
      MSG.pastDescription(count, payee),
      [
        { text: MSG.pastSkip, style: "cancel", onPress: () => resolve(false) },
        { text: MSG.pastConfirm(count), onPress: () => resolve(true) },
      ],
    );
  });
}
