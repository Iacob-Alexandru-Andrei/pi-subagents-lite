import { describe, expect, it } from "vite-plus/test";
import { clearForkContext, forkMessages, registerForkContext } from "../../src/agents/fork-context.ts";
import { createMockExtensionAPI, fakeCtx } from "../fixtures.ts";
import { asExtensionAPI } from "../pi-boundaries.ts";

describe("model-visible fork context", () => {
  it("isolates sibling histories, excludes tool details and parent tools, and honors fresh", async () => {
    const host = createMockExtensionAPI();
    const pi = asExtensionAPI(host.api);
    const ctx = fakeCtx();
    registerForkContext(pi);
    const capture = host.listeners.find((x) => x.event === "context_with_system")!;
    await capture.handler(
      {
        type: "context_with_system",
        messages: [
          { role: "system", content: "parent-only", timestamp: 0 },
          { role: "user", content: "edited", timestamp: 1 },
          {
            role: "toolResult",
            toolCallId: "a",
            toolName: "read",
            isError: false,
            timestamp: 2,
            content: [{ type: "text", text: "visible" }],
            details: { hidden: true },
          },
        ],
      },
      ctx,
    );
    const first = forkMessages(pi, ctx, "fork")!;
    expect(first.map((m) => m.role)).toEqual(["user", "toolResult"]);
    expect(first[1]).not.toHaveProperty("details");
    if (first[1].role === "toolResult") first[1].content.length = 0;
    expect(forkMessages(pi, ctx, undefined)?.[1]).toHaveProperty("content", [{ type: "text", text: "visible" }]);
    expect(forkMessages(pi, ctx, "fresh")).toBeUndefined();
    expect(() => forkMessages(pi, ctx, "fork", "/another/project")).toThrow("fresh");
    clearForkContext(pi);
    expect(() => forkMessages(pi, ctx, "fork")).toThrow("No current parent model context");
  });
});
