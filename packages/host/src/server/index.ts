import { config } from "dotenv";
import type { Express } from "express";
import { createApiApp } from "./chat.js";
import { createSandboxApp } from "./sandbox.js";

config({ path: new URL("../../../../.env", import.meta.url), quiet: true });

function listen(app: Express, port: number, label: string) {
  app.listen(port, "127.0.0.1", (error?: Error) => {
    if (error) {
      console.error(`Cannot listen on port ${port}: ${error.message}`);
      process.exit(1);
    }
    console.log(label);
  });
}

listen(createApiApp(), 3002, "Chat API: http://localhost:3002/api/chat");
listen(createSandboxApp(), 3003, "Sandbox proxy: http://localhost:3003/sandbox.html");

if (!process.env.ANTHROPIC_API_KEY) console.warn("ANTHROPIC_API_KEY is not set; chat requests will fail.");
