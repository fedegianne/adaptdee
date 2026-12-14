const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const colors = [
  "var(--accent)",
  "#879caf",
  "#b58c53",
  "#a881ae",
  "#789b8c",
  "#9c9b87",
];
const phaseColors = {
  Cutting: "#e34f78",
  Maintenance: "#808080",
  Bulking: "#00bcd4",
};
function drawChart(
  rows,
  series,
  { unit = "", zero = false, phases = false } = {},
) {
  let values = rows.flatMap((r) =>
    series.map((s) => s.get(r)).filter(Number.isFinite),
  );
  if (!values.length)
    return '<p class="empty">Not enough data for this graph.</p>';
  let min = values.reduce((a, b) => Math.min(a, b), Infinity),
    max = values.reduce((a, b) => Math.max(a, b), -Infinity);
  if (zero) min = Math.min(0, min);
  let pad = (max - min) * 0.09 || Math.max(Math.abs(max) * 0.02, 0.1);
  min -= pad;
  max += pad;
  let W = 340,
    H = 205,
    L = 48,
    R = 12,
    T = 15,
    B = 32;
  let x = (i) =>
      L + (W - L - R) * (rows.length === 1 ? 0.5 : i / (rows.length - 1)),
    y = (v) => T + ((H - T - B) * (max - v)) / (max - min);
  let svg = "";
  if (phases) {
    let start = 0;
    for (let i = 1; i <= rows.length; i++) {
      if (i === rows.length || rows[i].phase !== rows[start].phase) {
        let phase = rows[start].phase;
        let col = phaseColors[phase];
        if (col)
          svg += `<rect x="${x(start)}" y="${T}" width="${Math.max(1, x(Math.min(i, rows.length - 1)) - x(start))}" height="${H - T - B}" fill="${col}" opacity=".10"/>`;
        start = i;
      }
    }
  }
  for (let i = 0; i < 5; i++) {
    let v = min + ((max - min) * i) / 4;
    svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--border)" stroke-dasharray="3 4"/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end" fill="var(--muted)" font-size="12">${Math.abs(max - min) < 20 ? v.toFixed(1) : Math.round(v)}</text>`;
  }
  const firstDate = rows[0].date,
    lastDate = rows.at(-1).date;
  const dateFormat = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    ...(firstDate?.slice(0, 4) !== lastDate?.slice(0, 4)
      ? { year: "2-digit" }
      : {}),
    timeZone: "UTC",
  });
  let ticks = [
    ...new Set([
      0,
      ...(rows.length > 5 ? [Math.floor((rows.length - 1) / 2)] : []),
      rows.length - 1,
    ]),
  ];
  for (let i of ticks)
    svg += `<text x="${x(i)}" y="${H - 12}" text-anchor="${rows.length === 1 ? "middle" : i === 0 ? "start" : i === rows.length - 1 ? "end" : "middle"}" fill="var(--muted)" font-size="12">${esc(rows[i].date ? dateFormat.format(new Date(rows[i].date + "T00:00:00Z")) : rows[i].day + "d")}</text>`;
  series.forEach((s, j) => {
    let color = s.color || colors[j % colors.length];
    let path = "",
      active = false;
    rows.forEach((r, i) => {
      let v = s.get(r);
      if (!Number.isFinite(v)) {
        if (!s.connect) active = false;
        return;
      }
      if (s.dots) {
        svg += `<circle cx="${x(i)}" cy="${y(v)}" r="${rows.length > 120 ? 1.2 : 1.9}" fill="${color}" opacity=".92"><title>${esc(r.date ?? r.day)}: ${v.toFixed(1)} ${esc(unit)}</title></circle>`;
      } else {
        path += `${active ? "L" : "M"}${x(i)} ${y(v)} `;
        active = true;
        if (rows.length === 1)
          svg += `<circle cx="${x(i)}" cy="${y(v)}" r="2.5" fill="${color}"/>`;
      }
    });
    if (path)
      svg += `<path d="${path}" fill="none" stroke="${color}" stroke-width="1.7" stroke-linejoin="round" ${s.dash ? 'stroke-dasharray="4 3"' : ""}/>`;
  });
  return `<svg class="ad-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map((s) => s.name).join(", "))}">${svg}</svg><div class="legend">${series.map((s, i) => `<span style="--series:${s.color || colors[i % colors.length]}">${esc(s.name)}</span>`).join("")}</div>${
    phases
      ? `<div class="legend phase-legend">${Object.entries(phaseColors)
          .map(
            ([name, color]) =>
              `<span style="--series:${color}">${name} (background)</span>`,
          )
          .join("")}</div>`
      : ""
  }`;
}

// Visibility is independent for each chart and survives navigation during this session.
const chartViews = new Map();
export function chart(rows, series, options = {}) {
  const key = options.toggleKey;
  if (!key) return drawChart(rows, series, options);
  const hidden = chartViews.get(key)?.hidden || new Set();
  const view = { rows, series, options, hidden };
  chartViews.set(key, view);
  return `<div data-chart-view="${esc(key)}">${renderView(view)}</div>`;
}
function renderView({ rows, series, options, hidden }) {
  const colored = series.map((s, i) => ({
    ...s,
    color: s.color || colors[i % colors.length],
  }));
  const visible = colored.filter((s, i) => !hidden.has(i));
  const plot = drawChart(rows, visible, options).replace(
    /<div class="legend">.*?<\/div>/,
    "",
  );
  const controls = `<div class="legend chart-controls" role="group" aria-label="Visible chart series">${colored.map((s, i) => `<button type="button" data-chart-series="${i}" aria-pressed="${!hidden.has(i)}" style="--series:${s.color}"><span class="series-marker ${s.dots ? "marker-dot" : s.dash ? "marker-dash" : "marker-line"}" aria-hidden="true"></span>${esc(s.name)}</button>`).join("")}</div>`;
  return (
    plot.replace(/(<div class="legend phase-legend">)/, controls + "$1") +
    (plot.includes("phase-legend") ? "" : controls)
  );
}
export function toggleChartSeries(key, index) {
  const view = chartViews.get(key);
  if (
    !view ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= view.series.length
  )
    return null;
  if (view.hidden.has(index)) view.hidden.delete(index);
  else if (view.hidden.size < view.series.length - 1) view.hidden.add(index);
  return renderView(view);
}
