/**
 * Runs one of Claude's tool calls against the site's own data. Every input is
 * checked against the tool's schema first; a bad input, a data file that won't
 * load or an oversized result comes back to Claude as an error result (and no
 * card), never as a thrown error that would stop the chat.
 */
import { ASK_LIMITS } from "../../data/ask/askLimits";
import { ASK_TOOL } from "../../data/ask/askTools";
import { auctionPricesTool } from "./tools/auctionPricesTool";
import { findMacrosTool } from "./tools/findMacrosTool";
import { findRaresTool } from "./tools/findRaresTool";
import { goldFarmingTool } from "./tools/goldFarmingTool";
import { dungeonInfoTool } from "./tools/dungeonInfoTool";
import { findPlacesTool } from "./tools/findPlacesTool";
import { professionGuideTool } from "./tools/professionGuideTool";
import { playerContextTool } from "./tools/playerContextTool";
import { searchItemsTool } from "./tools/searchItemsTool";
import { searchNpcsTool } from "./tools/searchNpcsTool";
import { serverStatusTool } from "./tools/serverStatusTool";
import {
  checkGoldInput,
  checkItemSearchInput,
  checkMacrosInput,
  checkNoInput,
  checkNpcSearchInput,
  checkPricesInput,
  checkProfessionInput,
  checkQueryOnlyInput,
  checkRaresInput,
  checkServerStatusInput,
} from "./validateAskToolInput";
import type { AskInputCheck } from "../../types/ask/askInputCheck";
import type { AskToolData } from "../../types/ask/askToolData";
import type { AskToolOutcome } from "../../types/ask/askToolOutcome";
import type { ChatToolUseBlock } from "../../types/ask/chatToolUseBlock";

export function toolError(message: string): AskToolOutcome {
  return { content: JSON.stringify({ error: message }), isError: true, card: null };
}

async function withInput<T>(
  check: AskInputCheck<T>,
  run: (value: T) => AskToolOutcome | Promise<AskToolOutcome>,
): Promise<AskToolOutcome> {
  return check.ok ? run(check.value) : toolError(`invalid input: ${check.error}`);
}

function dispatch(call: ChatToolUseBlock, data: AskToolData): Promise<AskToolOutcome> {
  switch (call.name) {
    case ASK_TOOL.searchNpcs:
      return withInput(checkNpcSearchInput(call.input), (input) => searchNpcsTool(input, data));
    case ASK_TOOL.findPlaces:
      return withInput(checkQueryOnlyInput(call.input), (input) => findPlacesTool(input, data));
    case ASK_TOOL.searchItems:
      return withInput(checkItemSearchInput(call.input), (input) => searchItemsTool(input, data));
    case ASK_TOOL.dungeonInfo:
      return withInput(checkQueryOnlyInput(call.input), (input) => dungeonInfoTool(input, data));
    case ASK_TOOL.playerContext:
      return withInput(checkNoInput(call.input), () => playerContextTool(data));
    case ASK_TOOL.findRares:
      return withInput(checkRaresInput(call.input), (input) => findRaresTool(input, data));
    case ASK_TOOL.professionGuide:
      return withInput(checkProfessionInput(call.input), (input) => professionGuideTool(input, data));
    case ASK_TOOL.goldFarming:
      return withInput(checkGoldInput(call.input), (input) => goldFarmingTool(input, data));
    case ASK_TOOL.findMacros:
      return withInput(checkMacrosInput(call.input), (input) => findMacrosTool(input));
    case ASK_TOOL.auctionPrices:
      return withInput(checkPricesInput(call.input), (input) => auctionPricesTool(input, data));
    case ASK_TOOL.serverStatus:
      return withInput(checkServerStatusInput(call.input), (input) => serverStatusTool(input, data));
    default:
      return Promise.resolve(toolError("unknown tool"));
  }
}

function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export async function runAskTool(call: ChatToolUseBlock, data: AskToolData): Promise<AskToolOutcome> {
  let outcome: AskToolOutcome;
  try {
    outcome = await dispatch(call, data);
  } catch {
    return toolError("the site's data didn't load; try again");
  }
  if (byteLength(outcome.content) > ASK_LIMITS.toolResultMaxBytes) return toolError("result too large; ask for fewer results");
  return outcome;
}
