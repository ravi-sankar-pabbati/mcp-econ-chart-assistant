import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { METRIC_LABELS, type ChartData } from "../countries.js";

// Each metric keeps its colour whether it is shown alone or together.
const COLORS = { inflation: "var(--series-inflation)", gdp_growth: "var(--series-gdp)" };

export function Chart({ data }: { data: ChartData }) {
  const keys = data.metric === "both" ? (["inflation", "gdp_growth"] as const) : ([data.metric] as const);
  const ticks = axisTicks(data.series.flatMap((row) => keys.map((key) => row[key] ?? 0)));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data.series} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="year" tickLine={false} axisLine={false} tick={{ fill: "var(--muted)", fontSize: 12 }} />
        <YAxis
          width={40}
          tickLine={false}
          axisLine={false}
          tick={{ fill: "var(--muted)", fontSize: 12 }}
          tickFormatter={(value: number) => `${value}%`}
          ticks={ticks}
          domain={[ticks[0]!, ticks[ticks.length - 1]!]}
        />
        <Tooltip
          cursor={{ fill: "var(--grid)", opacity: 0.5 }}
          contentStyle={{ background: "var(--surface)", border: "1px solid var(--grid)", borderRadius: 6 }}
          labelStyle={{ color: "var(--text)" }}
          itemStyle={{ color: "var(--text)" }}
          formatter={(value) => `${Number(value).toFixed(1)}%`}
          itemSorter={() => 0}
        />
        {keys.length > 1 && <Legend itemSorter={null} formatter={(label) => <span className="legend">{label}</span>} />}
        {keys.map((key) => (
          <Bar
            key={key}
            dataKey={key}
            name={METRIC_LABELS[key]}
            fill={COLORS[key]}
            maxBarSize={32}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        ))}
        <ReferenceLine y={0} stroke="var(--muted)" />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Even steps that always include 0, so the zero line is labelled when values go negative. */
function axisTicks(values: number[]) {
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const step = max - min > 8 ? 2 : 1;
  const first = Math.floor(min / step);
  const last = Math.ceil(max / step);
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}
