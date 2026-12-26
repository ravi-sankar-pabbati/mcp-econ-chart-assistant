import type { App as McpApp } from "@modelcontextprotocol/ext-apps";
import { useApp, useHostStyles } from "@modelcontextprotocol/ext-apps/react";
import { useRef, useState } from "react";
import { COUNTRIES, METRIC_LABELS, METRICS, type ChartData, type CountryCode, type Metric } from "../countries.js";
import { Chart } from "./Chart.js";
import { createLatestGuard } from "./latest.js";

// `country` is empty until a result or a control gives us one, e.g. after an unsupported request.
type Selection = { country: CountryCode | ""; metric: Metric };
type ToolResult = Awaited<ReturnType<McpApp["callServerTool"]>>;

const textOf = (result: ToolResult) =>
  result.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join(" ");

export function App() {
  const [selection, setSelection] = useState<Selection>({ country: "", metric: "inflation" });
  const [data, setData] = useState<ChartData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nextTicket] = useState(createLatestGuard);
  const userHasChosen = useRef(false);

  function showResult(result: ToolResult) {
    setLoading(false);
    if (result.isError || !result.structuredContent) {
      setData(null);
      setError(textOf(result) || "The server returned no data.");
      return null;
    }
    const next = result.structuredContent as ChartData;
    setData(next);
    setSelection({ country: next.country, metric: next.metric });
    setError(null);
    return next;
  }

  const { app, error: connectError } = useApp({
    appInfo: { name: "econ-chart", version: "0.1.0" },
    capabilities: {},
    onAppCreated: (created) => {
      // The result of the tool call that opened this chart. Ignored once the user has used a control.
      created.addEventListener("toolresult", (result) => {
        if (!userHasChosen.current) showResult(result);
      });
      created.addEventListener("toolcancelled", () => {
        if (userHasChosen.current) return;
        setLoading(false);
        setError("The request was cancelled.");
      });
    },
  });
  useHostStyles(app, app?.getHostContext());

  async function choose(change: Partial<Selection>) {
    if (!app) return;
    const merged = { ...selection, ...change };
    const next = { ...merged, country: merged.country || "IN" };
    userHasChosen.current = true;
    const isLatest = nextTicket();
    setSelection(next);
    setLoading(true);
    setError(null);
    try {
      const result = await app.callServerTool({ name: "get_economic_data", arguments: next });
      if (!isLatest()) return;
      const shown = showResult(result);
      if (shown && app.getHostCapabilities()?.updateModelContext) {
        await app.updateModelContext({
          content: [
            {
              type: "text",
              text:
                `The chart on screen now shows ${METRIC_LABELS[shown.metric]} (metric "${shown.metric}") ` +
                `for ${shown.countryName} (country "${shown.country}"). Mock data.`,
            },
          ],
          structuredContent: { country: shown.country, metric: shown.metric },
        });
      }
    } catch (cause) {
      if (!isLatest()) return;
      setLoading(false);
      setData(null);
      setError(`Could not load data: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }

  if (connectError) return <p className="status error">Could not connect to the host: {connectError.message}</p>;

  return (
    <main>
      <header>
        <h1>
          {selection.country ? `${METRIC_LABELS[selection.metric]}, ${COUNTRIES[selection.country]}` : "Economic chart"}
          <span className="unit"> (%)</span>
        </h1>
        <span className="badge">Mock data</span>
      </header>

      <div className="controls">
        <label>
          Country{" "}
          <select
            value={selection.country}
            disabled={!app}
            onChange={(e) => choose({ country: e.target.value as CountryCode })}
          >
            {!selection.country && (
              <option value="" disabled>
                Choose a country
              </option>
            )}
            {Object.entries(COUNTRIES).map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <div className="toggle" role="group" aria-label="Metric">
          {METRICS.map((metric) => (
            <button
              key={metric}
              type="button"
              disabled={!app}
              aria-pressed={selection.metric === metric}
              onClick={() => choose({ metric })}
            >
              {metric === "both" ? "Both" : METRIC_LABELS[metric]}
            </button>
          ))}
        </div>
      </div>

      <div className="plot" aria-busy={loading}>
        {error ? (
          <p className="status error" role="alert">
            {error}
          </p>
        ) : data ? (
          <Chart data={data} />
        ) : null}
        {loading && <p className="status loading">Loading…</p>}
      </div>

      {data && !error && <DataTable data={data} />}
    </main>
  );
}

function DataTable({ data }: { data: ChartData }) {
  const keys = data.metric === "both" ? (["inflation", "gdp_growth"] as const) : ([data.metric] as const);
  return (
    <details>
      <summary>Data table</summary>
      <table>
        <thead>
          <tr>
            <th>Year</th>
            {keys.map((key) => (
              <th key={key}>{METRIC_LABELS[key]} (%)</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.series.map((row) => (
            <tr key={row.year}>
              <td>{row.year}</td>
              {keys.map((key) => (
                <td key={key}>{row[key]?.toFixed(1)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
