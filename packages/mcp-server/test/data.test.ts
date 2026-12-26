import { describe, expect, it } from "vitest";
import { createLatestGuard } from "../src/app/latest.js";
import { COUNTRIES, type CountryCode } from "../src/countries.js";
import { lookup } from "../src/data.js";

function expectOk(input: unknown) {
  const result = lookup(input);
  if (!result.ok) throw new Error(result.error);
  return result;
}

describe("data lookup", () => {
  it("returns five years of one metric", () => {
    const { data } = expectOk({ metric: "inflation", country: "IN" });
    expect(data.series.map((row) => row.year)).toEqual([2021, 2022, 2023, 2024, 2025]);
    expect(data.series[0]).toEqual({ year: 2021, inflation: 5.1 });
    expect(data.isMockData).toBe(true);
  });

  it("returns both metrics, including negative values", () => {
    const { data } = expectOk({ metric: "both", country: "DE" });
    expect(data.series[2]).toEqual({ year: 2023, inflation: 5.9, gdp_growth: -0.9 });
  });

  it("has complete data for every country", () => {
    for (const country of Object.keys(COUNTRIES) as CountryCode[]) {
      const { data } = expectOk({ metric: "both", country });
      expect(data.series.every((row) => Number.isFinite(row.inflation) && Number.isFinite(row.gdp_growth))).toBe(true);
    }
  });

  it("says the summary is mock data", () => {
    expect(expectOk({ metric: "gdp_growth", country: "JP" }).summary).toContain("Mock data");
  });
});

describe("input validation", () => {
  it("defaults to India and accepts lower case", () => {
    expect(expectOk({ metric: "inflation" }).data.country).toBe("IN");
    expect(expectOk({ metric: "inflation", country: "us" }).data.country).toBe("US");
  });

  it("lists the supported countries for an unsupported one", () => {
    const result = lookup({ metric: "inflation", country: "BR" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain('"BR" is not available');
    for (const name of Object.values(COUNTRIES)) expect(result.error).toContain(name);
  });

  it("rejects an unknown metric", () => {
    expect(lookup({ metric: "unemployment", country: "IN" }).ok).toBe(false);
  });
});

describe("latest selection guard", () => {
  it("only keeps the newest request current", () => {
    const next = createLatestGuard();
    const first = next();
    const second = next();
    expect(first()).toBe(false);
    expect(second()).toBe(true);
  });
});
