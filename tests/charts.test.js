import test from "node:test";
import assert from "node:assert/strict";
import { chart, toggleChartSeries } from "../js/charts.js";
const rows = [
  { date: "2026-01-01", trend: 75, weight: 76, ma: 75.5 },
  { date: "2026-01-02", trend: 74, weight: 75, ma: 75 },
];
const series = [
  { name: "Trend", get: (r) => r.trend },
  { name: "Scale", get: (r) => r.weight, dots: true },
  { name: "Average", get: (r) => r.ma, dash: true },
];
test("weight chart toggles preserve colors, selection and independent views", () => {
  const options = { toggleKey: "test-home", phases: true };
  let html = chart(rows, series, options);
  assert.equal((html.match(/aria-pressed="true"/g) || []).length, 3);
  html = toggleChartSeries("test-home", 0);
  assert.match(html, /data-chart-series="0" aria-pressed="false"/);
  assert.match(html, /<circle[^>]+fill="#879caf"/);
  assert.match(html, /<path[^>]+stroke="#b58c53"/);
  assert.doesNotMatch(html, /<path[^>]+stroke="var\(--accent\)"/);
  assert.match(
    chart(rows, series, options),
    /data-chart-series="0" aria-pressed="false"/,
  );
  assert.equal(
    (
      chart(rows, series, { toggleKey: "test-stats" }).match(
        /aria-pressed="true"/g,
      ) || []
    ).length,
    3,
  );
  toggleChartSeries("test-home", 1);
  html = toggleChartSeries("test-home", 2);
  assert.equal((html.match(/aria-pressed="true"/g) || []).length, 1);
  html = toggleChartSeries("test-home", 0);
  assert.equal((html.match(/aria-pressed="true"/g) || []).length, 2);
});
test("controls remain available for empty graph", () => {
  assert.match(chart([], series, { toggleKey: "empty" }), /Not enough data/);
  assert.match(
    toggleChartSeries("empty", 1),
    /data-chart-series="1" aria-pressed="false"/,
  );
});
test("axis dates use explicit month names and cross-year labels", () => {
  const html = chart(
    [
      { date: "2025-12-31", trend: 75 },
      { date: "2026-01-01", trend: 76 },
    ],
    [series[0]],
  );
  assert.match(html, /31 Dec 25/);
  assert.match(html, /1 Jan 26/);
  assert.match(html, /font-size="12"/);
  assert.match(
    chart([{ date: "2026-01-01", trend: 75 }], [series[0]]),
    /1 Jan/,
  );
});
test("energy chart toggles independently and retains original colors", () => {
  const energy = [
    { name: "TDEE", get: (r) => r.trend },
    { name: "Intake", get: (r) => r.weight, dots: true },
    { name: "Mean", get: (r) => r.ma },
  ];
  chart(rows, energy, { toggleKey: "test-energy" });
  const html = toggleChartSeries("test-energy", 1);
  assert.match(html, /data-chart-series="1" aria-pressed="false"/);
  assert.doesNotMatch(html, /<circle[^>]+fill="#879caf"/);
  assert.match(html, /<path[^>]+stroke="#b58c53"/);
  assert.equal(
    (
      chart(rows, series, { toggleKey: "test-independent-weight" }).match(
        /aria-pressed="true"/g,
      ) || []
    ).length,
    3,
  );
});
