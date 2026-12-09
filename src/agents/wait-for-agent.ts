import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

export function registerWaitForAgent(pi: ExtensionAPI): void {
  let deadline: ReturnType<typeof setTimeout> | undefined;
  const clear = () => {
    clearTimeout(deadline);
    deadline = undefined;
  };
  pi.on("turn_start", clear);
  pi.on("session_tree", clear);
  pi.on("session_shutdown", clear);
  pi.on("agent_settled", (event) => {
    if (event.aborted) clear();
  });

  // Node's timers overflow above 2^31-1 ms. Never silently turn a long wait into a 1 ms wake.
  const maxSeconds = Math.floor(2_147_483_647 / 1000);
  pi.registerTool({
    name: "WaitForAgent",
    label: "Wait for worker",
    description:
      "Yield the parent turn now. Call alone. A message to you from any worker, or any worker completion, wakes you. Optionally wake once at the deadline if no new turn has started. Do not poll or sleep.",
    parameters: Type.Object(
      {
        timeout_seconds: Type.Optional(Type.Integer({ minimum: 1, maximum: maxSeconds })),
      },
      { additionalProperties: false },
    ),
    async execute(_id, { timeout_seconds: seconds }, signal, _update, ctx) {
      if (ctx.mode !== "rpc" && ctx.mode !== "tui") throw new Error("WaitForAgent needs an open TUI or RPC session.");
      signal?.throwIfAborted();
      if (seconds !== undefined && (!Number.isSafeInteger(seconds) || seconds < 1 || seconds > maxSeconds)) {
        throw new Error(`timeout_seconds must be a whole number between 1 and ${maxSeconds}.`);
      }
      clear();
      if (seconds !== undefined) {
        deadline = setTimeout(() => {
          deadline = undefined;
          pi.sendMessage(
            {
              customType: "subagent-wait-timeout",
              content: `WaitForAgent: ${seconds}s deadline elapsed.`,
              display: true,
            },
            { triggerTurn: true },
          );
        }, seconds * 1000);
        deadline.unref();
      }
      return {
        content: [
          {
            type: "text",
            text: seconds === undefined ? "Waiting for a worker." : `Waiting for a worker or ${seconds}s.`,
          },
        ],
        details: undefined,
        terminate: true,
      };
    },
  });
}
