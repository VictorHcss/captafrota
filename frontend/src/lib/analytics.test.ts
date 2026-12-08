import { describe, expect, it } from "vitest";
import { parsePeriod, toColumns } from "./analytics";

function days(n: number, start = new Date(Date.UTC(2026, 0, 1))) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(start.getTime() + i * 86400000);
    return { date: d.toISOString().slice(0, 10), total: 2, new_company: 1 };
  });
}

describe("toColumns", () => {
  it("diário até um mês, separando novas e já cadastradas", () => {
    const cols = toColumns(days(30));
    expect(cols).toHaveLength(30);
    expect(cols[0]).toEqual({ key: "2026-01-01", label: "01/01", values: [1, 1] });
  });

  it("semanal até ~4 meses", () => {
    const cols = toColumns(days(91));
    expect(cols).toHaveLength(13);
    expect(cols[0].values).toEqual([7, 7]);
  });

  it("mensal acima disso", () => {
    const cols = toColumns(days(365));
    expect(cols).toHaveLength(12);
    expect(cols[0].label).toBe("jan/26");
    expect(cols[0].values).toEqual([31, 31]);
  });
});

describe("parsePeriod", () => {
  it("aceita só os períodos oferecidos", () => {
    expect(parsePeriod("90")).toBe(90);
    expect(parsePeriod("13")).toBe(30);
    expect(parsePeriod(undefined)).toBe(30);
  });
});
