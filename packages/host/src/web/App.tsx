import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { apiModel } from "./apiModel.js";
import { AppFrame } from "./AppFrame.js";
import { runTurn } from "./chatLoop.js";
import { connectMcp, type Mcp } from "./mcp.js";
import type { ChartContext, Message, ToolCall } from "./types.js";

const EXAMPLES = [
  "Show the inflation rate chart",
  "Show GDP growth for Japan",
  "Compare inflation and GDP for the US",
  "Show inflation for Brazil",
];

type Item =
  | { kind: "user" | "assistant" | "error"; text: string }
  | { kind: "chart"; call: ToolCall; html: string };

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function App() {
  const [mcp, setMcp] = useState<Mcp | null>(null);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const history = useRef<Message[]>([]);
  // The latest model context from a chart, sent with the next request.
  const context = useRef<ChartContext | null>(null);
  const end = useRef<HTMLDivElement>(null);

  const connect = useCallback(() => {
    setConnectError(null);
    connectMcp().then(setMcp, (error) => setConnectError(messageOf(error)));
  }, []);
  useEffect(connect, [connect]);
  useEffect(() => {
    // Braces matter: scrollIntoView can return a Promise, which React would treat as a cleanup function.
    void end.current?.scrollIntoView({ block: "end" });
  }, [items, busy]);

  const onContext = useCallback((next: ChartContext) => {
    context.current = next;
  }, []);

  const add = (item: Item) => setItems((current) => [...current, item]);

  async function send(text: string) {
    if (!mcp || busy || !text.trim()) return;
    setDraft("");
    setBusy(true);
    add({ kind: "user", text });
    const charts: Promise<void>[] = [];
    try {
      history.current = await runTurn({
        history: history.current,
        userText: text,
        context: context.current,
        tools: mcp.tools,
        model: apiModel,
        callTool: mcp.callTool,
        onText: (reply) => {
          // Keep the chart above the reply that describes it.
          charts.push(Promise.all(charts).then(() => add({ kind: "assistant", text: reply })));
        },
        onToolCall: (call) => {
          if (call.result.isError) return;
          // A new chart replaces whatever context an older chart reported.
          const shown = call.result.structuredContent as { country: string; metric: string } | undefined;
          if (shown) {
            context.current = {
              text: `The newest chart shows metric "${shown.metric}" for country "${shown.country}". Mock data.`,
              country: shown.country,
              metric: shown.metric,
            };
          }
          charts.push(
            mcp.readAppHtml(call.name).then((html) => {
              if (html) add({ kind: "chart", call, html });
            }),
          );
        },
      });
      await Promise.all(charts);
    } catch (error) {
      add({ kind: "error", text: messageOf(error) });
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void send(draft);
  }

  return (
    <div className="chat">
      <header>
        <h1>Chart Assistant</h1>
        <span>Mock data</span>
      </header>

      <main aria-live="polite">
        {connectError && (
          <p className="error" role="alert">
            {connectError}{" "}
            <button type="button" onClick={connect}>
              Retry
            </button>
          </p>
        )}
        {items.length === 0 && <p className="hint">Ask about inflation or GDP growth, 2021-2025.</p>}
        {items.map((item, index) =>
          item.kind === "chart" ? (
            <AppFrame key={item.call.id} mcp={mcp!} html={item.html} call={item.call} onContext={onContext} />
          ) : (
            <p key={index} className={item.kind} role={item.kind === "error" ? "alert" : undefined}>
              {item.text}
            </p>
          ),
        )}
        {busy && <p className="hint">Working…</p>}
        <div ref={end} />
      </main>

      <footer>
        <div className="examples">
          {EXAMPLES.map((example) => (
            <button key={example} type="button" disabled={!mcp || busy} onClick={() => send(example)}>
              {example}
            </button>
          ))}
        </div>
        <form onSubmit={submit}>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Show the inflation rate chart for India"
            aria-label="Message"
          />
          <button type="submit" disabled={!mcp || busy || !draft.trim()}>
            Send
          </button>
        </form>
      </footer>
    </div>
  );
}
