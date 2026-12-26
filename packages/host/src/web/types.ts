import type Anthropic from "@anthropic-ai/sdk";
import type { CallToolResult, Tool } from "@modelcontextprotocol/client";

export type Message = Anthropic.MessageParam;

/** The parts of a Messages API response that the tool loop needs. */
export type ModelReply = {
  content: Anthropic.ContentBlockParam[];
  stop_reason: string | null;
};

/** What the chart on screen is currently showing. */
export type ChartContext = { text: string; country?: string; metric?: string };

export type Model = (messages: Message[], tools: Tool[], context: ChartContext | null) => Promise<ModelReply>;

export type ToolCall = { id: string; name: string; input: Record<string, unknown>; result: CallToolResult };
