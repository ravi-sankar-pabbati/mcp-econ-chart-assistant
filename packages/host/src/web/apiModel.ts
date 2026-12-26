import type { Model, ModelReply } from "./types.js";

/** One model step through our backend, which holds the API key. */
export const apiModel: Model = async (messages, tools) => {
  let response: Response;
  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages, tools }),
    });
  } catch {
    throw new Error("Cannot reach the chat backend. Is it running?");
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(body?.error ?? `Cannot reach the chat backend. Is it running? (HTTP ${response.status})`);
  }
  return body as ModelReply;
};
