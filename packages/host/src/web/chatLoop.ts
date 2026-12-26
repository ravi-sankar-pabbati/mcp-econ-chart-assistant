import type Anthropic from "@anthropic-ai/sdk";
import type { CallToolResult, Tool } from "@modelcontextprotocol/client";
import { modelTools } from "../shared/visibility.js";
import type { ChartContext, Message, Model, ToolCall } from "./types.js";

export const MAX_TOOL_ROUNDS = 5;

type Turn = {
  history: Message[];
  userText: string;
  context: ChartContext | null;
  tools: Tool[];
  model: Model;
  callTool: (name: string, input: Record<string, unknown>) => Promise<CallToolResult>;
  onText: (text: string) => void;
  onToolCall: (call: ToolCall) => void;
};

export const textOf = (result: CallToolResult) =>
  result.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("\n");

/** Runs one user message to completion and returns the new history. Earlier turns are never edited. */
export async function runTurn(turn: Turn): Promise<Message[]> {
  const offered = modelTools(turn.tools);
  const content: Anthropic.ContentBlockParam[] = [{ type: "text", text: turn.userText }];
  if (turn.context) {
    content.push({ type: "text", text: `<chart_context>${turn.context.text}</chart_context>` });
  }
  const messages: Message[] = [...turn.history, { role: "user", content }];

  for (let round = 0; ; round++) {
    const reply = await turn.model(messages, offered, turn.context);
    messages.push({ role: "assistant", content: reply.content });
    for (const block of reply.content) {
      if (block.type === "text" && block.text.trim()) turn.onText(block.text);
    }

    const requests = reply.content.filter((block): block is Anthropic.ToolUseBlockParam => block.type === "tool_use");
    if (requests.length === 0) {
      if (reply.stop_reason === "refusal") throw new Error("The model declined to answer that.");
      if (reply.stop_reason === "max_tokens") throw new Error("The model's reply was cut off. Try again.");
      return messages;
    }
    if (reply.stop_reason !== "tool_use") {
      throw new Error(`The model stopped early (${reply.stop_reason}) with an unfinished tool call.`);
    }

    const overLimit = round >= MAX_TOOL_ROUNDS;
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const request of requests) {
      const input = request.input as Record<string, unknown>;
      let result: CallToolResult;
      if (overLimit) {
        result = errorResult("Tool call limit reached.");
      } else if (!offered.some((tool) => tool.name === request.name)) {
        result = errorResult(`Tool "${request.name}" is not available.`);
      } else {
        result = await turn.callTool(request.name, input);
        turn.onToolCall({ id: request.id, name: request.name, input, result });
      }
      results.push({ type: "tool_result", tool_use_id: request.id, content: textOf(result), is_error: !!result.isError });
    }
    messages.push({ role: "user", content: results });

    if (overLimit) {
      const notice = `I stopped after ${MAX_TOOL_ROUNDS} rounds of tool calls.`;
      turn.onText(notice);
      return [...messages, { role: "assistant", content: notice }];
    }
  }
}

function errorResult(text: string): CallToolResult {
  return { isError: true, content: [{ type: "text", text }] };
}
