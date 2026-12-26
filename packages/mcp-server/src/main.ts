import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import cors from "cors";
import { config } from "dotenv";
import { createServer } from "./server.js";

config({ path: new URL("../../../.env", import.meta.url), quiet: true });

const list = (value: string | undefined) =>
  (value ?? "").split(",").map((item) => item.trim()).filter(Boolean);

const port = Number(process.env.MCP_PORT ?? 3001);
const local = ["localhost", "127.0.0.1", "[::1]"];
const allowedHosts = [...local, ...list(process.env.MCP_ALLOWED_HOSTS)];
const allowedOrigins = [...local, ...list(process.env.MCP_ALLOWED_ORIGINS)];

// Binds to loopback only. A tunnel connects from this machine, so it still works,
// but its public hostname must be listed in MCP_ALLOWED_HOSTS.
const app = createMcpExpressApp({ host: "127.0.0.1", allowedHosts, allowedOrigins });

// Browser-based MCP hosts call this server cross-origin. Only allowed origins get CORS headers.
app.use(
  cors({
    origin: (origin, callback) =>
      callback(null, !!origin && URL.canParse(origin) && allowedOrigins.includes(new URL(origin).hostname)),
  }),
);

// Stateless Streamable HTTP: a fresh server and transport for every request.
app.all("/mcp", async (req, res) => {
  const server = createServer();
  const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error("MCP request failed:", error);
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal server error" }, id: null });
    }
  }
});

app.listen(port, "127.0.0.1", (error?: Error) => {
  if (error) {
    console.error(`Cannot listen on port ${port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`MCP server: http://localhost:${port}/mcp`);
});
