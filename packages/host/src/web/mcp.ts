import { Client, StreamableHTTPClientTransport, type CallToolResult, type Tool } from "@modelcontextprotocol/client";
import { getToolUiResourceUri, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/app-bridge";

export const MCP_URL: string = import.meta.env.VITE_MCP_URL || "http://localhost:3001/mcp";

export type Mcp = {
  tools: Tool[];
  callTool: (name: string, args: Record<string, unknown>) => Promise<CallToolResult>;
  /** The app HTML for a tool that has a UI, or null for a tool that has none. */
  readAppHtml: (toolName: string) => Promise<string | null>;
};

/** fetch only says "Failed to fetch", so name the server that could not be reached. */
async function reach<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    throw new Error(`Cannot reach the MCP server at ${MCP_URL}. Is it running? (${detail})`);
  }
}

export async function connectMcp(): Promise<Mcp> {
  const client = new Client({ name: "chart-assistant", version: "0.1.0" });
  const tools: Tool[] = await reach(async () => {
    await client.connect(new StreamableHTTPClientTransport(new URL(MCP_URL)));
    return (await client.listTools()).tools;
  });

  return {
    tools,
    callTool: (name, args) => reach(() => client.callTool({ name, arguments: args })),
    async readAppHtml(toolName) {
      const tool = tools.find((candidate) => candidate.name === toolName);
      const uri = tool && getToolUiResourceUri(tool);
      if (!uri) return null;
      const { contents } = await reach(() => client.readResource({ uri }));
      const [resource] = contents;
      if (resource?.mimeType !== RESOURCE_MIME_TYPE || !("text" in resource)) {
        throw new Error(`${uri} is not an MCP App HTML resource.`);
      }
      return resource.text;
    },
  };
}
