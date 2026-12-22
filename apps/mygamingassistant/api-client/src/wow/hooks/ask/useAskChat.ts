import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sendChatTurn } from "../../api/wowChatApi";
import { ASK_FAILURE } from "../../data/ask/askFailureKinds";
import { ASK_LIMITS } from "../../data/ask/askLimits";
import { ASK_PHASE } from "../../data/ask/askPhases";
import { useAskHistory } from "./useAskHistory";
import { askBlockedUntil } from "../../lib/ask/askBlockedUntil";
import { askFailureFrom } from "../../lib/ask/askFailure";
import { completeTurnsOnly, EMPTY_CHAT } from "../../lib/ask/askStorage";
import { stepLine } from "../../lib/ask/askStepLine";
import { buildTurns, isChatFull } from "../../lib/ask/askThread";
import { runAskTurn, userQuestion } from "../../lib/ask/askTurnLoop";
import { runAskTool } from "../../lib/ask/runAskTool";
import type { AskCard } from "../../types/ask/askCard";
import type { AskChatState } from "../../types/ask/askChatState";
import type { AskFailure } from "../../types/ask/askFailure";
import type { AskPhase } from "../../types/ask/askPhase";
import type { AskStoredChat } from "../../types/ask/askStoredChat";
import type { AskToolData } from "../../types/ask/askToolData";
import type { AskTurnResult } from "../../types/ask/askTurnResult";
import type { AskTurnstileState } from "../../types/ask/askTurnstileState";

/**
 * The chat: asks a question through the turn loop, tracks what's happening
 * (human check → thinking → running tools), and handles Cancel, failures
 * (the conversation goes back to before the question, which Retry asks
 * again), "New chat" with Undo, and the per-chat limits.
 */
export function useAskChat(data: AskToolData | null, turnstile: AskTurnstileState): AskChatState {
  const [chat, setChat] = useAskHistory();
  const [phase, setPhase] = useState<AskPhase>(ASK_PHASE.idle);
  const [busySince, setBusySince] = useState<number | null>(null);
  const [steps, setSteps] = useState<string[]>([]);
  const [failure, setFailure] = useState<AskFailure | null>(null);
  const [failedQuestion, setFailedQuestion] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [blockedUntil, setBlockedUntil] = useState<number | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [answered, setAnswered] = useState(0);
  const [undoChat, setUndoChat] = useState<AskStoredChat | null>(null);

  // Latest values for the async question flow, which outlives the render that started it.
  const chatRef = useRef(chat);
  const dataRef = useRef(data);
  useEffect(() => {
    chatRef.current = chat;
    dataRef.current = data;
  }, [chat, data]);
  const blockedUntilRef = useRef<number | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const { takeToken } = turnstile;

  useEffect(() => () => controllerRef.current?.abort(), []);

  useEffect(() => {
    if (undoChat === null) return;
    const timer = setTimeout(() => setUndoChat(null), ASK_LIMITS.undoMs);
    return () => clearTimeout(timer);
  }, [undoChat]);

  // A Retry-After or the daily cap holds every question back (not just the notice's Try again) until it is over.
  useEffect(() => {
    if (blockedUntil === null) return;
    const timer = setTimeout(() => setBlocked(false), Math.max(blockedUntil - Date.now(), 0));
    return () => clearTimeout(timer);
  }, [blockedUntil]);

  const holdBack = useCallback((until: number | null) => {
    blockedUntilRef.current = until;
    setBlockedUntil(until);
    setBlocked(until !== null && until > Date.now());
  }, []);

  const finish = useCallback(() => {
    controllerRef.current = null;
    setPhase(ASK_PHASE.idle);
    setBusySince(null);
    setSteps([]);
  }, []);

  const ask = useCallback(
    (raw: string) => {
      const question = raw.trim();
      const tools = dataRef.current;
      const before = chatRef.current;
      if (question === "" || controllerRef.current !== null || tools === null || isChatFull(before.messages)) return;
      if (blockedUntilRef.current !== null && blockedUntilRef.current > Date.now()) return;

      const controller = new AbortController();
      controllerRef.current = controller;
      const cards: Record<string, AskCard> = { ...before.cards };
      setUndoChat(null);
      setFailure(null);
      setFailedQuestion(null);
      setDraft("");
      setSteps([]);
      setBusySince(Date.now());
      setPhase(ASK_PHASE.checking);
      // The question shows at once, with its "Checking you're human…" and Cancel, while the check (if it hasn't passed yet) finishes.
      setChat({ ...before, messages: [...before.messages, userQuestion(question)], cards });

      const run = async (): Promise<AskTurnResult> => {
        const token = await takeToken(controller.signal);
        return runAskTurn(
          before.messages,
          before.ticket,
          question,
          {
            send: (body, isNewMessage) => {
              setPhase(ASK_PHASE.thinking);
              return sendChatTurn(body, isNewMessage ? token : "", controller.signal);
            },
            runTool: (call) => runAskTool(call, tools),
          },
          {
            onMessages: (messages) => setChat({ messages, cards: { ...cards }, ticket: before.ticket }),
            onCard: (id, card) => {
              cards[id] = card;
            },
            onToolCalls: (calls) => {
              setPhase(ASK_PHASE.tools);
              setSteps((prev) => [...prev, ...calls.map(stepLine)]);
            },
          },
        );
      };

      run()
        .then(({ messages, ticket }) => {
          if (controllerRef.current !== controller) return;
          setChat({ messages, cards: { ...cards }, ticket });
          setAnswered((n) => n + 1);
          finish();
        })
        .catch((err: unknown) => {
          // A newer question or "New chat" took over: leave the chat alone.
          if (controllerRef.current !== controller) return;
          setChat(before);
          if (controller.signal.aborted) {
            setDraft(question);
          } else {
            const next = askFailureFrom(err);
            setFailure(next);
            setFailedQuestion(question);
            holdBack(askBlockedUntil(next));
            // Too long can't be retried as is: put it back in the box to shorten.
            if (next.kind === ASK_FAILURE.tooLong) setDraft(question);
          }
          finish();
        });
    },
    [finish, holdBack, setChat, takeToken],
  );

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
  }, []);

  const retry = useCallback(() => {
    if (failedQuestion !== null) ask(failedQuestion);
  }, [ask, failedQuestion]);

  const newChat = useCallback(() => {
    const running = controllerRef.current;
    controllerRef.current = null;
    running?.abort();
    finish();
    const current = chatRef.current;
    const kept = completeTurnsOnly(current.messages);
    setUndoChat(kept.length ? { messages: kept, cards: current.cards, ticket: current.ticket } : null);
    setChat(EMPTY_CHAT);
    setFailure(null);
    setFailedQuestion(null);
  }, [finish, setChat]);

  const undoNewChat = useCallback(() => {
    if (undoChat === null || controllerRef.current !== null) return;
    setChat(undoChat);
    setUndoChat(null);
  }, [setChat, undoChat]);

  const answering = phase !== ASK_PHASE.idle;
  const turns = useMemo(() => buildTurns(chat.messages, chat.cards, answering), [chat, answering]);

  return {
    turns,
    phase,
    busySince,
    steps,
    failure,
    failedQuestion,
    draft,
    setDraft,
    blocked,
    answered,
    full: !answering && isChatFull(chat.messages),
    canUndo: undoChat !== null,
    ask,
    retry,
    cancel,
    newChat,
    undoNewChat,
  };
}
