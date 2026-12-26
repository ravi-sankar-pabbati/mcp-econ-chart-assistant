import { readFile } from "node:fs/promises";
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { McpServer, type CallToolResult } from "@modelcontextprotocol/server";
import { SUPPORTED_LIST } from "./countries.js";
import { lookup, toolInputSchema } from "./data.js";

const RESOURCE_URI = "ui://econ-chart/app.html";
const APP_HTML = new URL("../dist/index.html", import.meta.url);

function runTool(input: unknown): CallToolResult {
  const result = lookup(input);
  if (!result.ok) {
    return { isError: true, content: [{ type: "text", text: result.error }] };
  }
  return { content: [{ type: "text", text: result.summary }], structuredContent: result.data };
}

export function createServer(): McpServer {
  const server = new McpServer({ name: "econ-chart", version: "0.1.0" });

  registerAppTool(
    server,
    "show_economic_chart",
    {
      title: "Show economic chart",
      description:
        "Show the user an interactive bar chart of annual inflation rate and/or GDP growth rate (%), 2021-2025, " +
        `for one country. Use this whenever the user asks to see, chart, plot or compare these figures. ` +
        `Only these countries have data: ${SUPPORTED_LIST}. For any other country, say it is not available ` +
        "and list these. All figures are mock data.",
      inputSchema: toolInputSchema,
      annotations: { readOnlyHint: true },
      _meta: { ui: { resourceUri: RESOURCE_URI, visibility: ["model"] } },
    },
    async (input) => runTool(input),
  );

  registerAppTool(
    server,
    "get_economic_data",
    {
      title: "Get economic data",
      description: "Return mock inflation and GDP growth data for the chart's own controls.",
      inputSchema: toolInputSchema,
      annotations: { readOnlyHint: true },
      _meta: { ui: { visibility: ["app"] } },
    },
    async (input) => runTool(input),
  );

  registerAppResource(server, "Economic chart", RESOURCE_URI, {}, async () => ({
    contents: [{ uri: RESOURCE_URI, mimeType: RESOURCE_MIME_TYPE, text: await readFile(APP_HTML, "utf8") }],
  }));

  return server;
}
