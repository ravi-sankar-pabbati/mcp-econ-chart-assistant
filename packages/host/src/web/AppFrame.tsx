import type { CallToolResult } from "@modelcontextprotocol/client";
import {
  AppBridge,
  PostMessageTransport,
  SANDBOX_PROXY_READY_METHOD,
  type McpUiHostContext,
} from "@modelcontextprotocol/ext-apps/app-bridge";
import { useEffect, useRef } from "react";
import { canAppCall } from "../shared/visibility.js";
import type { Mcp } from "./mcp.js";
import type { ChartContext, ToolCall } from "./types.js";

// A different port from the chat UI, so a different origin.
const SANDBOX_URL = "http://localhost:3003/sandbox.html";
const SANDBOX_ORIGIN = new URL(SANDBOX_URL).origin;

type Props = {
  mcp: Mcp;
  html: string;
  call: ToolCall;
  onContext: (context: ChartContext) => void;
};

/** Renders one MCP App inline and connects it to the MCP server through AppBridge. */
export function AppFrame({ mcp, html, call, onContext }: Props) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const iframe = document.createElement("iframe");
    iframe.title = `Chart from ${call.name}`;
    iframe.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms");
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    const hostContext = (): McpUiHostContext => ({
      theme: dark.matches ? "dark" : "light",
      platform: "web",
      displayMode: "inline",
      containerDimensions: { maxHeight: 6000 },
    });
    let bridge: AppBridge | undefined;

    async function start() {
      // No client is passed, so nothing is forwarded to the server unless a handler below does it.
      bridge = new AppBridge(
        null,
        { name: "chart-assistant", version: "0.1.0" },
        { serverTools: {}, updateModelContext: { text: {}, structuredContent: {} } },
        { hostContext: hostContext() },
      );
      bridge.oncalltool = async (params) => {
        if (!canAppCall(mcp.tools, params.name)) throw new Error(`Apps may not call "${params.name}".`);
        return mcp.callTool(params.name, params.arguments ?? {});
      };
      bridge.onupdatemodelcontext = async ({ content, structuredContent }) => {
        const text = (content ?? []).flatMap((block) => (block.type === "text" ? [block.text] : [])).join("\n");
        onContext({ text, ...(structuredContent as Omit<ChartContext, "text"> | undefined) });
        return {};
      };
      bridge.onsizechange = async ({ height }) => {
        if (height) {
          // A chart that grows after the chat has scrolled would push the reply below the fold.
          const list = iframe.closest("main");
          const atBottom = list && list.scrollHeight - list.scrollTop - list.clientHeight < 40;
          iframe.style.height = `${height}px`;
          if (atBottom) list.scrollTop = list.scrollHeight;
        }
        return {};
      };
      bridge.oninitialized = () => {
        void bridge!.sendToolInput({ arguments: call.input });
        void bridge!.sendToolResult(call.result satisfies CallToolResult);
      };

      const target = iframe.contentWindow!;
      await bridge.connect(new PostMessageTransport(target, target));
      await bridge.sendSandboxResourceReady({ html });
    }

    // Wait for the sandbox proxy to say it is ready before sending it the app.
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframe.contentWindow || event.origin !== SANDBOX_ORIGIN) return;
      if (event.data?.method !== SANDBOX_PROXY_READY_METHOD) return;
      window.removeEventListener("message", onMessage);
      start().catch((error) => console.error("Could not start the app:", error));
    };
    const onTheme = () => bridge?.setHostContext(hostContext());

    window.addEventListener("message", onMessage);
    dark.addEventListener("change", onTheme);
    iframe.src = SANDBOX_URL;
    container.current!.appendChild(iframe);

    return () => {
      window.removeEventListener("message", onMessage);
      dark.removeEventListener("change", onTheme);
      void bridge?.close();
      iframe.remove();
    };
  }, [mcp, html, call, onContext]);

  return <div className="app-frame" ref={container} />;
}
