import type { Tool } from "@modelcontextprotocol/client";
import { describe, expect, it, vi } from "vitest";
import { MAX_TOOL_ROUNDS, runTurn } from "../src/web/chatLoop.js";
import type { Model } from "../src/web/types.js";

const tool = (name: string, visibility: string[]): Tool => ({
  name,
  inputSchema: { type: "object" },
  _meta: { ui: { visibility } },
});

const run = (model: Model, callTool = vi.fn(async () => ({ content: [] }))) =>
  runTurn({
    history: [],
    userText: "hi",
    context: null,
    tools: [tool("show", ["model"]), tool("hidden", ["app"])],
    model,
    callTool,
    onText: () => {},
    onToolCall: () => {},
  }).then((messages) => ({ messages, callTool }));

const alwaysCalls =
  (name: string): Model =>
  async () => ({ content: [{ type: "tool_use", id: crypto.randomUUID(), name, input: {} }], stop_reason: "tool_use" });

describe("tool loop", () => {
  it("stops after the maximum number of tool rounds", async () => {
    const { messages, callTool } = await run(alwaysCalls("show"));
    expect(callTool).toHaveBeenCalledTimes(MAX_TOOL_ROUNDS);
    expect(messages.at(-1)).toEqual({ role: "assistant", content: expect.stringContaining("stopped after 5") });
  });

  it("does not run an app-only tool the model asks for", async () => {
    const { callTool } = await run(alwaysCalls("hidden"));
    expect(callTool).not.toHaveBeenCalled();
  });
});
