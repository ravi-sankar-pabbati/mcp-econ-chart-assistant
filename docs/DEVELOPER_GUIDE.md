# Developer guide

This guide explains how the project works, for someone reading the code for the first time. For
setup, commands and troubleshooting, see the [README](../README.md).

- [What it does](#what-it-does)
- [MCP and MCP Apps in one minute](#mcp-and-mcp-apps-in-one-minute)
- [The pieces](#the-pieces)
- [How one message flows](#how-one-message-flows)
- [How a chart gets on screen](#how-a-chart-gets-on-screen)
- [Controls and follow-up questions](#controls-and-follow-up-questions)
- [The MCP server](#the-mcp-server)
- [The chat host](#the-chat-host)
- [Security boundaries](#security-boundaries)
- [Testing and debugging](#testing-and-debugging)
- [Connecting to Claude](#connecting-to-claude)
- [Making changes](#making-changes)
- [Limitations](#limitations)

## What it does

You ask a question in a chat window. Claude picks a tool, and an interactive chart appears inside the
conversation. All figures are **mock data**.

![The empty chat window with four example prompts](images/01-start.jpg)

![An India inflation chart rendered inline, with Claude's short reply underneath](images/02-inline-chart.jpg)

The chart is not an image and is not part of the chat UI's code. It is a small web app that the MCP
server ships to the host, which runs it in a sandboxed iframe.

## MCP and MCP Apps in one minute

- **MCP** (Model Context Protocol) lets an application offer **tools** and **resources** to LLM hosts.
- **MCP Apps** is an extension that adds user interfaces. A tool points to a `ui://` resource that
  contains HTML. A host that supports the extension renders it and talks to it with `postMessage`.

| Term | In this project |
|---|---|
| Server | `packages/mcp-server` |
| Host | `packages/host`, or `basic-host`, or Claude |
| View (also "app") | The chart, in `packages/mcp-server/src/app` |
| `AppBridge` | The host's end of the connection to a view |
| Model context | Text a view hands the host, to be included in the next LLM request |
| Tool visibility | Who may call a tool: `model`, `app`, or both |

The project uses `@modelcontextprotocol/ext-apps` 2.x with the split 2.x SDK packages (`client`,
`server`, `node`, `express`). Most older tutorials use the single `@modelcontextprotocol/sdk`
package, which is not used here.

## The pieces

```mermaid
flowchart LR
  subgraph Browser
    UI["Chat UI :5173<br/>MCP client + AppBridge"]
    SB["Sandbox proxy :3003"]
    View["Chart app<br/>(inner iframe)"]
    UI <-->|postMessage| SB
    SB <-->|postMessage| View
  end
  API["Express backend :3002<br/>holds the API key"]
  MCP["MCP server :3001/mcp"]
  Claude["Claude API"]
  UI -->|"POST /api/chat"| API
  API --> Claude
  UI -->|Streamable HTTP| MCP
```

The unusual part is that **the browser is the MCP client**. The backend never talks to the MCP
server. It only forwards the conversation and the tool list to Claude, so that the API key stays out
of the browser.

```
packages/
  mcp-server/
    src/main.ts          Express app, stateless Streamable HTTP, allowed hosts and origins
    src/server.ts        The two tools and the ui:// resource
    src/data.ts          Input validation, lookup, text summary
    src/data.json        Mock data
    src/countries.ts     Types and names shared by server and chart
    src/app/             The chart view (React + Recharts), built into one HTML file
  host/
    src/web/App.tsx      Chat UI and conversation state
    src/web/chatLoop.ts  The tool loop
    src/web/apiModel.ts  Calls the backend
    src/web/mcp.ts       MCP client
    src/web/AppFrame.tsx Sandboxed iframe and AppBridge
    src/sandbox/         The sandbox proxy page
    src/server/          /api/chat and the sandbox web server
    src/shared/          Tool visibility rules, used by browser and backend
```

## How one message flows

```mermaid
sequenceDiagram
  actor U as User
  participant W as Chat UI
  participant B as Backend
  participant C as Claude
  participant M as MCP server
  U->>W: "Show the inflation rate chart"
  W->>B: POST /api/chat (messages, model tools)
  B->>C: messages.create
  C-->>B: tool_use show_economic_chart
  B-->>W: content, stop_reason
  W->>M: tools/call
  M-->>W: text summary + structuredContent
  W->>M: resources/read ui://econ-chart/app.html
  W->>W: render the chart
  W->>B: POST /api/chat (with tool_result)
  B->>C: messages.create
  C-->>B: short reply
  B-->>W: content, stop_reason
  W-->>U: chart + reply
```

[`chatLoop.ts`](../packages/host/src/web/chatLoop.ts) runs this loop. Points worth knowing:

- **One backend request is one model call.** The loop lives in the browser.
- **At most 5 tool rounds per message** (`MAX_TOOL_ROUNDS`).
- **History is append-only.** Earlier turns, including Claude's thinking blocks, are sent back
  unchanged. Editing them can invalidate those blocks.
- **A failed turn is discarded**, so the history stays valid for the next message.

![Grouped bars comparing inflation and GDP growth for the United States](images/03-comparison.jpg)

## How a chart gets on screen

The host follows the `basic-host` **double iframe** pattern. The outer iframe is a small proxy page
on a different origin. The inner iframe runs the chart's HTML.

```mermaid
sequenceDiagram
  participant H as AppFrame (host)
  participant P as Sandbox proxy
  participant V as Chart app
  H->>P: load sandbox.html
  P-->>H: sandbox-proxy-ready
  H->>P: sandbox-resource-ready (the HTML)
  P->>V: write HTML into the inner iframe
  V->>H: ui/initialize
  H-->>V: theme and host context
  V->>H: initialized
  H->>V: tool input, then tool result
  V->>H: size changed
```

After the proxy is ready it only relays messages. The relevant files are
[`AppFrame.tsx`](../packages/host/src/web/AppFrame.tsx) and
[`sandbox.ts`](../packages/host/src/sandbox/sandbox.ts).

The first render makes **no extra server call**: the chart draws the result of the tool call that
created it.

## Controls and follow-up questions

The dropdown and the toggle call `get_economic_data` through the host, **without any LLM call**. After
showing the new data, the chart calls `updateModelContext` with the country and metric on screen. The
host adds that to the next user message as a `<chart_context>` block.

So after picking Germany in the dropdown, "now show GDP" means Germany:

![After choosing Germany in the dropdown, "now show GDP" produces Germany's GDP growth](images/04-follow-up.jpg)

Rules to keep in mind:

- The newest context wins. A new chart replaces the context of older ones, and changing an older
  chart afterwards makes that one current.
- If responses arrive out of order, only the latest selection is shown
  ([`latest.ts`](../packages/mcp-server/src/app/latest.ts)).

## The MCP server

[`server.ts`](../packages/mcp-server/src/server.ts) registers:

| Name | Visibility | Notes |
|---|---|---|
| `show_economic_chart` | `model` | Has `_meta.ui.resourceUri`, which is what makes a host draw a chart |
| `get_economic_data` | `app` | Same input and output, for the chart's controls |
| `ui://econ-chart/app.html` | resource | MIME type `text/html;profile=mcp-app` |

Input is `{ metric: "inflation" | "gdp_growth" | "both", country?: string }`, with `country`
defaulting to `IN`. A successful result has two parts:

- `content`: a short text summary that says the data is mock. Hosts without UI support still work.
- `structuredContent`: `{ country, countryName, metric, series, isMockData }`, which the chart draws.

`country` is deliberately a plain string in the schema. An unsupported code then reaches the handler,
which returns a readable error listing the supported countries. With an enum, the SDK would reject it
with a generic validation error first.

The server is **stateless**: [`main.ts`](../packages/mcp-server/src/main.ts) creates a new server and
transport for every request.

## The chat host

| File | Responsibility |
|---|---|
| [`App.tsx`](../packages/host/src/web/App.tsx) | Messages, input, examples, chart context |
| [`mcp.ts`](../packages/host/src/web/mcp.ts) | Connect, list tools, call tools, read the app HTML |
| [`chat.ts`](../packages/host/src/server/chat.ts) | `/api/chat`: system prompt, Claude call, error messages |
| [`visibility.ts`](../packages/host/src/shared/visibility.ts) | Which tools the model and the apps may use |

The model is `claude-haiku-5-5` unless `ANTHROPIC_MODEL` says otherwise. The system prompt in
`chat.ts` tells it how to use the chart context and what to do about unsupported countries:

![Asking for Brazil returns an explanation and the list of supported countries](images/05-unsupported-country.jpg)

## Security boundaries

| Boundary | How it is enforced |
|---|---|
| API key stays server-side | Only the backend reads it. Vite exposes only `VITE_*` variables |
| App-only tools never reach the model | Filtered in the browser and again in the backend |
| Apps cannot call model-only tools | `AppBridge` gets no MCP client, so every call goes through a check |
| Chart code is isolated | Separate origin, `sandbox` attribute, Content-Security-Policy header |
| Chart makes no network requests | `connect-src 'none'`. Everything is bundled into the HTML |
| DNS rebinding and cross-site calls | The MCP server checks `Host` and `Origin`, the backend checks `Host` |

The MCP server has **no authentication**. That is acceptable for public mock data and nothing else.

## Testing and debugging

```sh
npm test
npm run typecheck
```

| Tests | Cover |
|---|---|
| `mcp-server/test/data.test.ts` | Lookup, validation, latest-selection guard |
| `host/test/visibility.test.ts` | Tool visibility filtering |
| `host/test/chatLoop.test.ts` | The 5-round cap, refusing app-only tools |
| `host/test/api.test.ts` | App-only tools are not sent to Claude, missing API key |

There are no automated browser tests. UI behaviour was checked by hand.

To work on the server or chart alone, run `npm run basic-host`, the official example host (see the
[README](../README.md#test-in-basic-host)). It shows the raw tool input, tool result and model
context next to the chart:

![basic-host showing the chart with its tool input, model context and tool result, in light theme](images/06-basic-host.jpg)

## Connecting to Claude

Claude can use the MCP server as a **custom connector**. Only the server is needed: the chat host and
your API key play no part. Claude connects from the internet, so the server needs a public HTTPS URL,
which a tunnel provides.

The tunnel steps have been run for this project. The steps inside Claude have not.

> **The tunnel makes your MCP server public.** It has no login, so anyone with the URL can call its
> tools while it runs. Tunnel only port 3001, never the chat backend (3002), and stop the tunnel when
> you finish.

1. Open a tunnel. `npx` downloads Cloudflare's `cloudflared` the first time.

   ```sh
   npx cloudflared tunnel --url http://localhost:3001
   ```

   Note the URL it prints, such as `https://some-words.trycloudflare.com`. It changes on every run.

2. In a second terminal, start the MCP server with that hostname allowed (no `https://`). Stop
   `npm run dev` first if it is running, because both use port 3001.

   ```sh
   MCP_ALLOWED_HOSTS=some-words.trycloudflare.com MCP_ALLOWED_ORIGINS=claude.ai npm run dev -w @econ/mcp-server
   ```

3. In Claude, add the connector:
   - **Free, Pro or Max:** open <https://claude.ai/customize/connectors>, choose **Add**, then
     **Add custom connector**.
   - **Team or Enterprise:** an owner adds it under **Organization settings > Connectors**, then
     members connect to it.

   Use `https://some-words.trycloudflare.com/mcp` as the URL, including `/mcp`, and no sign-in.

4. In a new chat, open **+ > Connectors** and turn the connector on. Then check:

   | Do this | Expected |
   |---|---|
   | Ask "show the inflation rate chart for India" | A chart appears inline |
   | Choose Germany in the chart, then ask "now show GDP" | Germany's GDP growth |
   | Ask "show inflation for Brazil" | Claude says it is not available |

5. Afterwards, remove the connector in Claude and stop both terminals.

If the connection fails with a 403, check that `MCP_ALLOWED_HOSTS` matches the current tunnel
hostname. Button labels in Claude can differ slightly from those above. See Anthropic's
[custom connector guide](https://claude.com/docs/connectors/custom/remote-mcp).

## Making changes

**Add a country.** Add it to `COUNTRIES` in `countries.ts`, and add five values for each metric in
`data.json`. The dropdown, validation and tool description follow. Update the unit test data if you
assert on it.

**Add a metric.** This touches more places, because `both` assumes exactly two:

1. `countries.ts`: `METRICS`, `METRIC_LABELS`, `ChartData`
2. `data.json`: values for every country
3. `data.ts`: which keys `both` returns
4. `app/Chart.tsx` and `app/styles.css`: a colour
5. `app/App.tsx`: the data table's keys
6. `server.ts`: the tool description, and `chat.ts`: the system prompt

**Add a tool the chart calls.** Register it with `visibility: ["app"]`. To let Claude call a tool
instead, use `["model"]`.

**Change what the assistant says.** Edit `SYSTEM` in `chat.ts`.

## Limitations

- The conversation lives in the browser tab. Reloading clears it.
- Replies are not streamed.
- A request that names no country uses the country of the chart on screen.
- Out-of-order responses are covered by a unit test, not by a browser test.
- Developed on Node 26. Node 20.19, the stated minimum, has not been tried.
- The server has been checked through a Cloudflare tunnel, but rendering inside Claude has not been
  confirmed.
