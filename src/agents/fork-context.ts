import type { Message } from "@earendil-works/pi-ai";
import {
  convertToLlm,
  type ContextWithSystemEvent,
  type ExtensionAPI,
  type ExtensionContext,
} from "@earendil-works/pi-coding-agent";

export type ContextMode = "fork" | "fresh";
interface Snapshot {
  sessionId: string;
  messages: ContextWithSystemEvent["messages"];
}
const latest = new WeakMap<ExtensionAPI, Snapshot>();

export function clearForkContext(pi: ExtensionAPI): void {
  latest.delete(pi);
}

export function registerForkContext(pi: ExtensionAPI): void {
  // After all ordinary context hooks, but before the assistant's (as yet unanswered) Agent call.
  pi.on("context_with_system", (event, ctx) => {
    latest.set(pi, { sessionId: ctx.sessionManager.getSessionId(), messages: event.messages });
  });
  pi.on("session_tree", () => clearForkContext(pi));
}

export function forkMessages(
  pi: ExtensionAPI,
  ctx: ExtensionContext,
  mode: ContextMode | undefined,
  target?: string,
): Message[] | undefined {
  if (mode === "fresh") return undefined;
  const snapshot = latest.get(pi);
  if (!snapshot || snapshot.sessionId !== ctx.sessionManager.getSessionId()) {
    if (mode === "fork") throw new Error('No current parent model context to fork. Use context: "fresh".');
    return undefined;
  }
  if (target && target !== ctx.cwd) throw new Error('Use context: "fresh" to launch in another directory.');
  const history: Message[] = [];
  for (const msg of convertToLlm(snapshot.messages)) {
    // The child owns its own prompt, tool declarations and editable transcript.
    if (msg.role === "user") history.push({ role: msg.role, content: msg.content, timestamp: msg.timestamp });
    if (msg.role === "assistant") {
      const { role, api, provider, model, usage, stopReason, timestamp } = msg;
      if (stopReason !== "error" && stopReason !== "aborted") {
        history.push({
          role,
          api,
          provider,
          model,
          usage,
          stopReason,
          timestamp,
          content: msg.content.filter((b) => b.type !== "thinking"),
        });
      }
    }
    if (msg.role === "toolResult") {
      const { role, toolCallId, toolName, content, isError, timestamp } = msg;
      history.push({ role, toolCallId, toolName, content, isError, timestamp });
    }
  }
  return structuredClone(history);
}
