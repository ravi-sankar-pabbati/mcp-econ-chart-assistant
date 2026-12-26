import { z } from "zod";
import mock from "./data.json" with { type: "json" };
import { COUNTRIES, METRICS, METRIC_LABELS, SUPPORTED_LIST, type ChartData, type CountryCode } from "./countries.js";

const codes = Object.keys(COUNTRIES).join(", ");

// The tool input schema accepts any string for `country`, so that an unsupported
// code reaches our handler and gets a readable error instead of a protocol error.
export const toolInputSchema = z.object({
  metric: z.enum(METRICS).describe("Which indicator to show. Use 'both' to compare the two."),
  country: z
    .string()
    .default("IN")
    .describe(`Two-letter country code. Available: ${codes}. Defaults to IN.`),
});

const countrySchema = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(
    z.enum(Object.keys(COUNTRIES) as [CountryCode, ...CountryCode[]], {
      error: (issue) => `Country "${issue.input}" is not available. Supported countries: ${SUPPORTED_LIST}.`,
    }),
  );

const querySchema = toolInputSchema.extend({ country: countrySchema.default("IN") });

export type LookupResult = { ok: true; data: ChartData; summary: string } | { ok: false; error: string };

export function lookup(input: unknown): LookupResult {
  const parsed = querySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  }
  const { metric, country } = parsed.data;
  const values = mock.countries[country];
  const keys = metric === "both" ? (["inflation", "gdp_growth"] as const) : ([metric] as const);

  const series = mock.years.map((year, i) => ({
    year,
    ...Object.fromEntries(keys.map((key) => [key, values[key][i]])),
  }));

  const lines = keys.map(
    (key) => `${METRIC_LABELS[key]} (%): ${mock.years.map((year, i) => `${year}: ${values[key][i]}`).join(", ")}`,
  );

  return {
    ok: true,
    data: { country, countryName: COUNTRIES[country], metric, series, isMockData: true },
    summary: `Mock data (illustrative, not official statistics) for ${COUNTRIES[country]}.\n${lines.join("\n")}`,
  };
}
