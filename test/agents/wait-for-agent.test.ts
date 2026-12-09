import type { ExtensionAPI, ExtensionToolContext } from "@earendil-works/pi-coding-agent";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { registerWaitForAgent } from "../../src/agents/wait-for-agent.js";
import { createMockExtensionAPI, fakeCtx } from "../fixtures.js";
import { asExtensionAPI } from "../pi-boundaries.js";

function parent() {
  const { api, listeners } = createMockExtensionAPI();
  const registerTool = vi.fn<ExtensionAPI["registerTool"]>();
  registerWaitForAgent(asExtensionAPI({ ...api, registerTool }));
  const tool = registerTool.mock.calls[0]![0];
  const ctx = { ...fakeCtx(), tools: [], executeTool: vi.fn<ExtensionToolContext["executeTool"]>() };
  return {
    messages: api.sendMessage,
    wait: (seconds?: number) => tool.execute("wait", { timeout_seconds: seconds }, undefined, undefined, ctx),
    emit: (name: string, event: object) => listeners.find((l) => l.event === name)!.handler(event, fakeCtx()),
  };
}

afterEach(() => vi.useRealTimers());

it.each(["session_tree", "session_shutdown", "agent_settled"])(
  "disarms only the affected parent on %s",
  async (event) => {
    vi.useFakeTimers();
    const first = parent();
    const second = parent();
    await first.wait(5);
    await second.wait(5);
    await first.emit(event, { aborted: true });
    await second.emit("agent_settled", { aborted: false });
    await vi.advanceTimersByTimeAsync(15_000);
    expect(first.messages).not.toHaveBeenCalled();
    expect(second.messages).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ customType: "subagent-wait-timeout" }),
      { triggerTurn: true },
    );
  },
);

it("replacing a deadline with an indefinite wait leaves no scheduled wake", async () => {
  vi.useFakeTimers();
  const p = parent();
  await p.wait(2);
  expect((await p.wait()).terminate).toBe(true);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(p.messages).not.toHaveBeenCalled();
});
