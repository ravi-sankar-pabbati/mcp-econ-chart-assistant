// Shared by the server and the chart view, so it has no dependencies.
export const COUNTRIES = {
  IN: "India",
  US: "United States",
  GB: "United Kingdom",
  DE: "Germany",
  JP: "Japan",
} as const;

export const METRICS = ["inflation", "gdp_growth", "both"] as const;

export type CountryCode = keyof typeof COUNTRIES;
export type Metric = (typeof METRICS)[number];

export type ChartData = {
  country: CountryCode;
  countryName: string;
  metric: Metric;
  series: { year: number; inflation?: number; gdp_growth?: number }[];
  isMockData: true;
};

export const METRIC_LABELS: Record<Metric, string> = {
  inflation: "Inflation",
  gdp_growth: "GDP growth",
  both: "Inflation and GDP growth",
};

export const SUPPORTED_LIST = Object.entries(COUNTRIES)
  .map(([code, name]) => `${name} (${code})`)
  .join(", ");
