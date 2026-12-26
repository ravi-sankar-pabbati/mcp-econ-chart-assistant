# mcp-econ-chart-assistant

A small proof of concept of [MCP Apps](https://apps.extensions.modelcontextprotocol.io/api/),
the MCP extension for interactive UIs inside chat hosts. You ask "show the inflation rate chart for
India", an LLM picks an MCP tool, and an interactive bar chart renders inline in the chat.

All figures are **mock data**: inflation and GDP growth (%), 2021-2025, for India, the United States,
the United Kingdom, Germany and Japan.

**Status:** the MCP server, chart app and chat host work and have been run locally. The MCP server
has also been checked through a Cloudflare tunnel. Using it as a connector inside Claude (Phase 4)
has **not been confirmed yet**.

New to the code? Read the [developer guide](docs/DEVELOPER_GUIDE.md), which has screenshots and diagrams.

## Architecture

```
Browser: chat UI (5173)
  ├─ POST /api/chat ──────────► Express backend (3002) ──► Claude API
  ├─ MCP client ──────────────► MCP server (3001/mcp)
  └─ AppBridge ◄─► sandbox iframe (3003) ◄─► chart app
```

### MCP server (`packages/mcp-server`)

A stateless Streamable HTTP server.

| Piece | Visible to | Purpose |
|---|---|---|
| `show_economic_chart` | model | Returns chart data plus a text summary, and links the chart UI |
| `get_economic_data` | app | Used by the chart's dropdown and toggle, with no LLM call |
| `ui://econ-chart/app.html` | host | The chart: React and Recharts bundled into one HTML file |

Both tools take `metric` (`inflation`, `gdp_growth` or `both`) and `country` (`IN`, `US`, `GB`, `DE`
or `JP`, default `IN`). The mock data is in `src/data.json`.

After a control change the chart sends the current country and metric to the host as model context,
so "now show GDP" uses the country on screen. If responses arrive out of order, only the latest
selection is shown.

### Chat host (`packages/host`)

One message goes like this: the browser posts the conversation to the backend, Claude asks for a
tool, the browser calls it over MCP and renders the chart, and the result goes back to Claude for a
short reply. The browser keeps the conversation and only ever appends to it. Reloading the page
clears it.

Safeguards:

- The API key stays in the backend.
- The model is only offered tools whose visibility includes `model`, and the chart iframe may only
  call tools whose visibility includes `app`.
- The sandbox proxy is on its own origin and sends a Content-Security-Policy that blocks network
  requests from the app.
- A message can use at most 5 rounds of tool calls.

## Setup

Needs Node 20.19 or later (developed on Node 26; Node 20 has not been tried).

```sh
npm install
cp .env.example .env
```

Then set `ANTHROPIC_API_KEY` in `.env`. Git ignores this file.

| Variable | Needed | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | for chat | Claude API key, read by the backend only. API calls are billed to it |
| `ANTHROPIC_MODEL` | no | Defaults to `claude-haiku-5-5` |
| `MCP_PORT` | no | Defaults to 3001. If you change it, set `VITE_MCP_URL` too |
| `VITE_MCP_URL` | no | MCP endpoint used by the chat UI |
| `MCP_ALLOWED_HOSTS` | for a tunnel | Extra hostnames allowed in the `Host` header, comma separated |
| `MCP_ALLOWED_ORIGINS` | no | Extra hostnames allowed in the `Origin` header |

A variable already set in your shell takes priority over `.env`. Restart after editing `.env`.

## Run

```sh
npm run dev        # MCP server and chat host
```

Open <http://localhost:5173>.

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run typecheck` | TypeScript check |
| `npm run basic-host` | The official example host, see below |
| `npm run build` | Builds the chart app, sandbox page and chat UI. Stop `npm run dev` first |
| `npm run dev -w @econ/mcp-server` | MCP server only (enough for basic-host and Claude) |

### Things to try

| Type | Expected |
|---|---|
| show the inflation rate chart | India, inflation (on a fresh page) |
| show GDP growth for Japan | Japan, GDP growth |
| compare inflation and GDP for the US | Both, grouped bars |
| change the dropdown to Germany, then type: now show GDP | Germany, GDP growth |
| show inflation for Brazil | Says it is not available and lists the five countries |

Once a chart is on screen, a request that names no country uses that chart's country.

## Test in basic-host

`basic-host` is the official example host. It is useful for checking the server and chart without the
chat host or an API key. In one terminal:

```sh
npm run dev -w @econ/mcp-server
```

In a second terminal:

```sh
npm run basic-host
```

Open <http://localhost:8080>, pick `show_economic_chart`, enter `{"metric":"both","country":"DE"}`
and press **Call Tool**.

The first run needs network access and takes a few minutes: it downloads `basic-host` (tag v2.2.0)
from [ext-apps](https://github.com/modelcontextprotocol/ext-apps) into `basic-host-local/`, which git
ignores, then installs and builds it. Later runs start straight away. To start over, delete
`basic-host-local/`. Ports 8080 and 8081 must be free.

## Test in Claude

Steps 1 and 2 have been run for this project; the steps inside Claude have not.

> **The tunnel makes your MCP server public.** It has no login, so anyone with the URL can call its
> tools while it runs. Tunnel only port 3001, never the chat backend (3002), and stop the tunnel when
> you finish.

1. In one terminal, open a tunnel. `npx` downloads Cloudflare's `cloudflared` the first time.

   ```sh
   npx cloudflared tunnel --url http://localhost:3001
   ```

   Note the URL it prints, such as `https://some-words.trycloudflare.com`. It changes on every run.

2. In a second terminal, start the MCP server with that hostname allowed (no `https://`):

   ```sh
   MCP_ALLOWED_HOSTS=some-words.trycloudflare.com MCP_ALLOWED_ORIGINS=claude.ai npm run dev -w @econ/mcp-server
   ```

3. In Claude, add a custom connector:
   - **Free, Pro or Max:** open <https://claude.ai/customize/connectors>, choose **Add**, then
     **Add custom connector**.
   - **Team or Enterprise:** an owner adds it under **Organization settings > Connectors**, then
     members connect to it.

   Use `https://some-words.trycloudflare.com/mcp` as the URL, including `/mcp`, and no sign-in.

4. In a chat, open **+ > Connectors**, turn the connector on, and ask "show the inflation rate chart
   for India". Then try the dropdown and the follow-up "now show GDP".

5. Afterwards, remove the connector in Claude and stop both terminals.

Button labels in Claude can differ slightly. See Anthropic's
[custom connector guide](https://claude.com/docs/connectors/custom/remote-mcp).

## Troubleshooting

| Problem | What to check |
|---|---|
| "Cannot reach the MCP server" | Is the MCP server running on port 3001? Then press **Retry** |
| "ANTHROPIC_API_KEY is missing" or "rejected" | Check `.env`, then restart `npm run dev` |
| "Cannot listen on port …" | Another process is using 3001, 3002 or 3003 (the UI needs 5173) |
| "Found another Vite build process" | Stop `npm run dev` before `npm run build` |
| 403 through the tunnel | `MCP_ALLOWED_HOSTS` must match the current tunnel hostname. If the request has an `Origin` header, add its hostname to `MCP_ALLOWED_ORIGINS` |
