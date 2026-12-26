import Anthropic from "@anthropic-ai/sdk";
import express, { type Response } from "express";
import { modelTools } from "../shared/visibility.js";

const DEFAULT_MODEL = "claude-haiku-5-5";

const SYSTEM = `You are Chart Assistant. You help people look at annual inflation and GDP growth figures for 2021-2025 using your chart tool. All figures are mock data, so never present them as real statistics.

When the user asks to see or compare figures, call the tool. The chart appears on screen by itself, so afterwards reply in one or two short sentences without repeating the table.

A <chart_context> block in a user message is added by the app, not typed by the user. It says what the chart on screen is showing. For a follow-up that names no country, use the country in that block; if it names a country but no metric, use the metric in that block. With no country named and no block, use India.

If the user asks for a country the tool does not support, say it is not available and list the supported ones. Do not show a different country instead.`;

type Messages = Pick<Anthropic.Messages, "create">;

/** `messages` is only passed by tests. */
export function createApiApp(messages?: Messages) {
  const app = express();

  // The API spends money, so refuse requests addressed to any other hostname (DNS rebinding).
  app.use((req, res, next) => {
    if (req.hostname === "localhost" || req.hostname === "127.0.0.1") next();
    else res.status(403).json({ error: "Forbidden host." });
  });
  app.use(express.json({ limit: "1mb" }));

  app.post("/api/chat", async (req, res) => {
    const { messages: history, tools } = req.body ?? {};
    if (!Array.isArray(history) || !Array.isArray(tools)) {
      return fail(res, 400, "Expected JSON with `messages` and `tools` arrays.");
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey && !messages) {
      return fail(res, 503, "ANTHROPIC_API_KEY is missing. Add it to .env and restart npm run dev.");
    }
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;

    try {
      const api = messages ?? new Anthropic({ apiKey }).messages;
      const reply = await api.create({
        model,
        max_tokens: 4096,
        system: SYSTEM,
        // Filtered here too, so app-only tools never reach the model whatever the browser sends.
        tools: modelTools(tools).map((tool: { name: string; description?: string; inputSchema: unknown }) => ({
          name: tool.name,
          description: tool.description,
          input_schema: tool.inputSchema as Anthropic.Tool.InputSchema,
        })),
        messages: history,
      });
      res.json({ content: reply.content, stop_reason: reply.stop_reason });
    } catch (error) {
      console.error("Claude request failed:", error instanceof Error ? error.message : error);
      if (error instanceof Anthropic.AuthenticationError) {
        fail(res, 502, "Claude rejected the API key. Check ANTHROPIC_API_KEY in .env.");
      } else if (error instanceof Anthropic.NotFoundError) {
        fail(res, 502, `Model "${model}" was not found. Check ANTHROPIC_MODEL in .env.`);
      } else if (error instanceof Anthropic.RateLimitError) {
        fail(res, 429, "Claude rate limit reached. Wait a moment and try again.");
      } else if (error instanceof Anthropic.APIConnectionError) {
        fail(res, 502, "Could not connect to the Claude API.");
      } else if (error instanceof Anthropic.APIError) {
        fail(res, 502, `Claude API error: ${error.message}`);
      } else {
        fail(res, 500, "The chat backend failed. See its log.");
      }
    }
  });

  return app;
}

function fail(res: Response, status: number, error: string) {
  res.status(status).json({ error });
}
