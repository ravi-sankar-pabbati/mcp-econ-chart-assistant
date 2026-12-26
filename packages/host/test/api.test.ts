import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApiApp } from "../src/server/chat.js";

async function post(app: ReturnType<typeof createApiApp>, body: unknown) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    const { port } = server.address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${port}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  } finally {
    server.close();
  }
}

const tools = [
  { name: "show", inputSchema: { type: "object" }, _meta: { ui: { visibility: ["model"] } } },
  { name: "hidden", inputSchema: { type: "object" }, _meta: { ui: { visibility: ["app"] } } },
];
const request = { messages: [{ role: "user", content: "hi" }], tools };

afterEach(() => vi.unstubAllEnvs());

describe("POST /api/chat", () => {
  it("never sends app-only tools to the model", async () => {
    const create = vi.fn(async (_params: { tools?: { name: string }[] }) => ({ content: [], stop_reason: "end_turn" }));
    const { status } = await post(createApiApp({ create } as never), request);
    expect(status).toBe(200);
    expect(create.mock.calls[0]![0].tools!.map((tool) => tool.name)).toEqual(["show"]);
  });

  it("explains a missing API key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const { status, body } = await post(createApiApp(), request);
    expect(status).toBe(503);
    expect(body.error).toContain("ANTHROPIC_API_KEY is missing");
  });
});
