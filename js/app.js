import { createBackupTools } from "../backup.js";
import { load, save } from "./db.js";
import {
  defaults,
  methods,
  analyze,
  mean,
  num,
  dateAdd,
  daysBetween,
  prior,
  project,
  intake,
} from "./engine.js";
import { fields, validateEntry, validateState, toCSV, fromCSV } from "./io.js";
import { chart, toggleChartSeries } from "./charts.js";
const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const today = () => {
  let d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const fmt = (v, n = 0) =>
  num(v)
    ? v.toLocaleString("en", {
        maximumFractionDigits: n,
        minimumFractionDigits: n,
      })
    : "—";
const kcal = (v) => (num(v) ? fmt(v) + " kcal" : "—");
const panel = (title, body) =>
  `<section class="panel">${title ? `<h2>${title}</h2>` : ""}${body}</section>`;
const metric = (label, v) =>
  `<div class="panel compact"><small>${label}</small><div class="metric">${v}</div></div>`;
const options = (a, v) =>
  (Array.isArray(a) ? a : Object.entries(a))
    .map(
      ([k, l]) =>
        `<option value="${esc(k)}" ${k === String(v) ? "selected" : ""}>${esc(l)}</option>`,
    )
    .join("");
const input = (k, l, v, min, max, step = 1) =>
  `<label>${l}<input name="${k}" type="number" min="${min}" max="${max}" step="${step}" value="${esc(v)}" placeholder="—"></label>`;
const select = (k, l, a, v) =>
  `<label>${l}<select name="${k}">${options(a, v)}</select></label>`;
const section = (title, body) =>
  `<details class="panel settings-disclosure" data-settings-section="${esc(title)}"><summary><h2>${title}</h2></summary><div class="settings-disclosure-body">${body}</div></details>`;
let state = {
    app: "AdapTDEE",
    version: 1,
    entries: {},
    settings: { ...defaults },
    lastBackup: null,
  },
  page = "Home",
  editDate = today(),
  month = today().slice(0, 7),
  range = "30",
  from = dateAdd(today(), -29),
  to = today(),
  rows = [],
  projection = null,
  historyLimit = 30;
const paths = {
  Home: "M3 10 12 3 21 10 V21 H15 V14 H9 V21 H3 Z",
  History: "M4 5 H20 V21 H4 Z M4 10 H20 M8 3 V7 M16 3 V7",
  Estimator:
    "M5 3 H19 V21 H5 Z M8 7 H16 M8 12 H10 M14 12 H16 M8 16 H10 M14 16 H16",
  Stats: "M4 20 V4 M4 20 H21 M8 16 L12 10 16 13 21 5",
  Settings:
    "M12 3 V5 M12 19 V21 M3 12 H5 M19 12 H21 M5.6 5.6 7 7 M17 17 18.4 18.4 M5.6 18.4 7 17 M17 7 18.4 5.6 M12 6 A6 6 0 1 0 12 18 A6 6 0 1 0 12 6 M12 10 A2 2 0 1 0 12 14 A2 2 0 1 0 12 10",
};
const backups = createBackupTools({
  slug: "adaptdee",
  name: "AdapTDEE",
  version: "1.0.6",
  records: () => ({ entries: state.entries, settings: state.settings }),
  hasRecords: () => Object.keys(state.entries).length > 0,
  snapshot: () => state,
  exportNormal: normalBackup,
  restore: restoreBackup,
  extraExport: () =>
    download(`adaptdee-${today()}.csv`, toCSV(state.entries), "text/csv"),
  lastNormal: () =>
    `Last normal backup export requested: ${state.lastBackup || "Never"}`,
  refresh: () => render(),
  initialFrequency: () => state.settings.backupDays,
});
let toastTimer;
function toast(t) {
  $("#toast").textContent = t;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("#toast").textContent = ""), 4500);
}
async function commit(next, msg) {
  try {
    await save(next);
    state = next;
    render();
    if (msg) toast(msg);
  } catch (e) {
    toast("Could not save: " + e.message);
  }
}
function navigate(p) {
  page = p;
  render();
  window.scrollTo(0, 0);
}
function estimateLabel(k) {
  let j = ["r14", "r28", "r56"].indexOf(k);
  return j < 0 ? methods[k] : `${state.settings.windows[j]}-day regression`;
}
function interval(e) {
  return e && num(e.v) && num(e.sd)
    ? `${fmt(e.v - 1.96 * e.sd)}–${fmt(e.v + 1.96 * e.sd)} kcal/day`
    : "Not available";
}
function current() {
  return rows.at(-1);
}
function rangeRows() {
  let end = range === "custom" ? to : today(),
    start =
      range === "custom"
        ? from
        : range === "all"
          ? "1900-01-01"
          : dateAdd(end, 1 - Number(range));
  return rows.filter((r) => r.date >= start && r.date <= end);
}
function rangeUI() {
  return `<div class="ad-range">${Object.entries({
    7: "7D",
    14: "14D",
    30: "30D",
    90: "90D",
    180: "180D",
    365: "1Y",
    all: "All",
    custom: "Custom",
  })
    .map(
      ([k, v]) =>
        `<button data-range="${k}" class="${range === k ? "selected" : ""}">${v}</button>`,
    )
    .join(
      "",
    )}</div>${range === "custom" ? `<div class="ad-grid"><label>From<input type="date" id="from" value="${from}" max="${to}"></label><label>To<input type="date" id="to" value="${to}" min="${from}" max="${today()}"></label></div>` : ""}`;
}
const weightSeries = [
  { name: "Trend weight", get: (r) => r.trend },
  { name: "Scale weight", get: (r) => r.weight, dots: true },
  { name: "7-day moving average", get: (r) => r.ma, dash: true },
];
function logForm(date, modal = false) {
  let e = state.entries[date] || {};
  let s = state.settings;
  return `<form class="ad-form" id="${modal ? "modal-log" : "daily-log"}" data-date="${date}"><div class="row between log-heading"><h2>${modal ? "Edit daily log" : "Daily log"}</h2><label><input name="date" aria-label="Log date" type="date" value="${date}" min="1900-01-01" max="${today()}" required></label></div>${input("weight", "Morning weight (kg)", e.weight, 20, 500, 0.01)}${select("status", "Calorie status", { missing: "Not logged", logged: "Logged calories", fast: "Fasting · 0 kcal", estimate: "Estimated calories", range: "Estimated range" }, e.status || "missing")}<div data-food-fields class="stack">${foodFields(e.status || "missing", e)}</div><details class="ad-section" ${modal ? "open" : ""}><summary>Additional measurements</summary><div class="ad-grid">${Object.entries(
    fields,
  )
    .filter(
      ([k]) => k !== "notes" && (s.optional.includes(k) || e[k] !== undefined),
    )
    .map(([k, f]) => input(k, f[0], e[k], f[1], f[2], f[3]))
    .join(
      "",
    )}</div>${s.optional.includes("notes") || e.notes ? `<label>Notes<textarea name="notes" maxlength="10000">${esc(e.notes)}</textarea></label>` : ""}${select("phase", "Dietary phase marker", { "": "Continue previous phase", Unspecified: "Unspecified", Cutting: "Cutting", Maintenance: "Maintenance", Bulking: "Bulking" }, e.phase || "")}<small>Phase continues until the next marker; no estimator reset.</small></details><div class="ad-actions"><button class="primary" type="submit">Save daily log</button>${modal ? '<button type="button" data-action="close">Cancel</button>' : ""}${modal && state.entries[date] ? `<button type="button" class="danger" data-delete="${date}">Delete</button>` : ""}</div></form>`;
}
function foodFields(status, e = {}) {
  if (status === "range")
    return `<div class="ad-grid">${input("low", "Minimum kcal", e.low, 0, 30000)}${input("high", "Maximum kcal", e.high, 0, 30000)}</div><small>Range midpoint is used with explicit uncertainty.</small>`;
  if (["logged", "estimate"].includes(status))
    return input(
      "calories",
      status === "estimate" ? "Estimated kcal" : "Total kcal",
      e.calories,
      0,
      30000,
    );
  if (status === "fast")
    return '<p class="ad-notice">0 kcal · explicitly logged</p>';
  return "<small>Missing intake is not treated as zero.</small>";
}
function home() {
  let r = current(),
    e = r?.estimates[state.settings.method],
    v =
      e?.v ??
      (state.settings.method === "adaptive" ||
      state.settings.method === "composition"
        ? prior(state.settings)
        : null),
    recent = rows.slice(-7),
    w = rows.filter((q) => num(q.weight)).at(-1),
    week = rows.at(-8),
    avg = mean(recent.filter((q) => q.food).map((q) => q.food.v));
  return `<section class="panel hero"><div class="row between"><small class="muted">Estimated TDEE</small><small class="muted">${estimateLabel(state.settings.method)}</small></div><div><span class="ad-hero-value">${fmt(v)}</span> kcal/day</div><small class="muted">${!num(v) ? "Waiting for sufficient data" : !r || e?.stage === "prior" ? "Starting estimate · low confidence" : `Reliability: ${r.quality}`}</small>${!num(v) && state.settings.initial === "none" ? '<button data-page="Settings">Set an initial estimate</button>' : ""}</section><div class="ad-grid">${metric("Latest weight", w ? fmt(w.weight, 2) + " kg" : "—")}${metric("Trend weight", num(r?.trend) ? fmt(r.trend, 2) + " kg" : "—")}${metric("Average intake · 7D", kcal(avg))}${metric("Trend change · 7D", num(r?.trend) && num(week?.trend) ? fmt(r.trend - week.trend, 2) + " kg" : "—")}</div>${panel("", logForm(editDate))}${panel("Weight trend · 30D", chart(rows.slice(-30), weightSeries, { unit: "kg", phases: true, toggleKey: "home-weight" }))}`;
}
function history() {
  let first = month + "-01",
    d = new Date(first + "T00:00:00Z"),
    offset = (d.getUTCDay() + 6) % 7,
    days = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
    ).getUTCDate();
  let cells = Array(offset).fill("<span></span>");
  for (let i = 1; i <= days; i++) {
    let day = month + "-" + String(i).padStart(2, "0"),
      e = state.entries[day],
      food = intake(e);
    cells.push(
      `<button data-edit="${day}" class="${e ? "has-log" : ""} ${day === today() ? "today" : ""}" ${day > today() ? "disabled" : ""}><b>${i}</b><small>${num(e?.weight) ? fmt(e.weight, 1) : ""}</small><small>${food ? fmt(food.v) : ""}</small></button>`,
    );
  }
  let list = Object.values(state.entries).sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  return `<h1>History</h1>${panel("", `<div class="row between"><button data-month="-1" aria-label="Previous month">‹</button><h2>${d.toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" })}</h2><button data-month="1" aria-label="Next month" ${month >= today().slice(0, 7) ? "disabled" : ""}>›</button></div><div class="calendar-grid">${["M", "T", "W", "T", "F", "S", "S"].map((s) => `<small>${s}</small>`).join("")}${cells.join("")}</div><small>Cells show weight (kg) and calories. Tap to edit.</small>`)}${panel(
    "Daily entries",
    list.length
      ? `<table class="ad-table"><thead><tr><th>Date</th><th>Weight</th><th>Intake</th><th></th></tr></thead><tbody>${list
          .slice(0, historyLimit)
          .map(
            (e) =>
              `<tr><td>${e.date}<br><small>${esc(e.phase || "")}</small></td><td>${fmt(e.weight, 2)}</td><td>${intake(e) ? (e.status === "range" ? `${fmt(e.low)}–${fmt(e.high)}` : kcal(intake(e).v)) : "—"}<br><small>${esc(e.status)}</small></td><td><button data-edit="${e.date}">Edit</button></td></tr>`,
          )
          .join(
            "",
          )}</tbody></table>${list.length > historyLimit ? '<button data-action="more">Load more</button>' : ""}`
      : '<p class="empty">No entries yet.</p>',
  )}`;
}
function estimator() {
  let r = current(),
    s = state.settings,
    e = r?.estimates[s.method];
  let v =
    e?.v ?? (["adaptive", "composition"].includes(s.method) ? prior(s) : null);
  let c = r?.coverage;
  let explanations = [];
  if (!num(v)) {
    if (["adaptive", "composition"].includes(s.method))
      explanations.push(
        "Data only deliberately withholds TDEE until two weigh-ins have complete calorie data between them. Morning weight precedes same-day intake.",
      );
    else
      explanations.push(
        "This method needs its full estimation window and sufficient weight and calorie coverage.",
      );
  }
  if (!c || c.n < 28)
    explanations.push(
      "Under 28 days of history: early estimates can be highly uncertain. This is a reliability recommendation, not an adaptive minimum.",
    );
  if (c && c.c / c.n < 0.85)
    explanations.push("Missing calorie logs reduce information.");
  if (c && c.w / c.n < 0.5) explanations.push("Infrequent weigh-ins.");
  if (c && c.est > 0)
    explanations.push(`${c.est} estimated calorie days in the recent window.`);
  if (!explanations.length)
    explanations.push(
      "Recent data coverage is good; systematic reporting errors remain possible.",
    );
  return `<h1>Estimator</h1>${panel("", `<small>Preferred estimate · ${estimateLabel(s.method)}</small><div class="big">${fmt(v)} kcal/day</div><small>Model interval (approx. 95%): ${interval(e)}</small>${select("method", "Preferred estimator", Object.fromEntries(Object.keys(methods).map((k) => [k, estimateLabel(k)])), s.method)}<div class="ad-notice"><b>${r?.quality || "Insufficient data"}</b><br><small>${explanations.join(" ")}</small></div>${c ? `<div class="ad-grid">${metric("Weight logs", `${c.w}/${c.n}`)}${metric("Calorie logs", `${c.c}/${c.n}`)}</div>` : ""}`)}${panel(
    "Compare estimates",
    `<table class="ad-table"><thead><tr><th>Method</th><th>kcal/day</th></tr></thead><tbody>${Object.keys(
      methods,
    )
      .map(
        (k) =>
          `<tr><td>${estimateLabel(k)}${k === "composition" ? `<br><small>${esc(r?.estimates[k]?.source || "No body-fat data")}</small>` : ""}</td><td>${fmt(r?.estimates[k]?.v)}${num(r?.estimates[k]?.sd) && num(r?.estimates[k]?.v) ? `<br><small>±${fmt(1.96 * r.estimates[k].sd)}</small>` : ""}</td></tr>`,
      )
      .join(
        "",
      )}</tbody></table><small>Composition density: ${fmt(r?.estimates.composition.rho)} kcal/kg. Body-fat samples from the last 60 days require a same-day weight; otherwise fixed density is used. Waist is tracked but not converted to fat mass.</small>`,
  )}${panel(
    "Estimator history",
    rangeUI() +
      chart(
        rangeRows(),
        Object.keys(methods).map((k) => ({
          name: estimateLabel(k),
          get: (r) => r.estimates[k]?.v,
        })),
        { unit: "kcal/day", phases: true },
      ),
  )}${panel("Interpretation", '<p class="muted">Estimates depend on declared intake, tissue energy density and noisy scale measurements. The adaptive model is not a direct metabolic measurement. The displayed intervals are model-based and not clinically calibrated.</p>')}`;
}
function stats() {
  let a = rangeRows(),
    s = state.settings,
    weights = a.filter((r) => num(r.trend)),
    first = weights[0],
    last = weights.at(-1),
    diff = first && last ? last.trend - first.trend : null,
    span = first && last ? daysBetween(first.date, last.date) : 0,
    food = a.filter((r) => r.food),
    t = a.filter((r) => num(r.estimates[s.method]?.v)),
    balances = a.filter((r) => r.food && num(r.estimates[s.method]?.v)),
    sum = balances.reduce((n, r) => n + r.food.v - r.estimates[s.method].v, 0);
  let phaseRows = ["Cutting", "Maintenance", "Bulking", "Unspecified"]
    .map((p) => {
      let b = a.filter((r) => r.phase === p),
        c = b.filter((r) => r.food),
        t = b.filter((r) => num(r.estimates[s.method]?.v));
      return b.length
        ? `<tr><td>${p} (${b.length}d)</td><td>${fmt(mean(c.map((r) => r.food.v)))}</td><td>${fmt(mean(t.map((r) => r.estimates[s.method].v)))}</td></tr>`
        : "";
    })
    .join("");
  return `<h1>Statistics</h1>${panel("Period", rangeUI())}<div class="ad-grid">${metric("Average logged intake", kcal(mean(food.map((r) => r.food.v))))}${metric("Average TDEE", kcal(mean(t.map((r) => r.estimates[s.method].v))))}${metric("Trend weight change", num(diff) ? fmt(diff, 2) + " kg" : "—")}${metric("Weekly rate", span ? fmt((diff * 7) / span, 2) + " kg" : "—")}${metric("Cumulative logged energy balance", balances.length ? kcal(sum) : "—")}${metric("Calorie coverage", `${food.length}/${a.length} days`)}</div><small>Energy balance sums intake minus estimated TDEE on ${balances.length} days with both values; missing days are excluded.</small>${panel("Weight", chart(a, weightSeries, { unit: "kg", phases: true, toggleKey: "stats-weight" }))}${panel(
    "Energy intake & expenditure",
    chart(
      a,
      [
        { name: "Estimated TDEE", get: (r) => r.estimates[s.method]?.v },
        { name: "Daily intake", get: (r) => r.food?.v, dots: true },
        {
          name: "7-day intake average",
          get: (r) => {
            let i = rows.indexOf(r);
            return mean(
              rows
                .slice(Math.max(0, i - 6), i + 1)
                .filter((x) => x.food)
                .map((x) => x.food.v),
            );
          },
        },
      ],
      { unit: "kcal", phases: true, toggleKey: "stats-energy" },
    ),
  )}${panel("Weight fluctuations", chart(a, [{ name: "Scale minus trend", get: (r) => (num(r.weight) && num(r.trend) ? r.weight - r.trend : null), dots: true }], { unit: "kg", zero: true, phases: true }))}${panel("Dietary phases", `<table class="ad-table"><tr><th>Phase</th><th>Intake</th><th>TDEE</th></tr>${phaseRows}</table><small>Rose: cutting · neutral grey: maintenance · turquoise: bulking. Averages use available data.</small>`)}${Object.entries(
    fields,
  )
    .filter(([k]) => k !== "notes" && a.some((r) => num(r[k])))
    .map(([k, f]) =>
      panel(
        f[0],
        chart(
          a,
          [{ name: f[0], get: (r) => r[k], dots: true, connect: true }],
          { phases: true },
        ),
      ),
    )
    .join(
      "",
    )}${panel("Planning tools", `<p class="muted">Conditional adult weight projections, not guaranteed results or medical recommendations.</p><button data-action="planner">Open projection & calorie target</button>`)}`;
}
function settings() {
  let s = state.settings;
  return `<h1>Settings</h1>${section(
    "Initial estimate",
    `<form id="initial">${select("initial", "Starting estimate", { none: "Data only", manual: "Manual", formula: "Mifflin–St Jeor" }, s.initial)}${input("manual", "Manual TDEE (kcal/day)", s.manual, 500, 10000)}<div class="ad-grid">${input("age", "Age (years)", s.age, 18, 100)}${input("height", "Height (cm)", s.height, 100, 250)}${input("initialWeight", "Starting weight (kg)", s.initialWeight, 20, 500, 0.1)}${select(
      "sex",
      "Sex used by formula",
      [
        ["", "Select sex"],
        ["male", "Male"],
        ["female", "Female"],
      ],
      s.sex ?? "",
    )}${select(
      "activity",
      "Activity multiplier",
      [
        ["1.2", "Sedentary · 1.2"],
        ["1.4", "Light · 1.4"],
        ["1.6", "Moderate · 1.6"],
        ["1.8", "High · 1.8"],
        ["2", "Very high · 2.0"],
      ],
      s.activity,
    )}</div><small>Data only waits for two weigh-ins with complete intervening calorie logs. Manual and formula modes provide a starting estimate immediately. Changing this setting recalculates the entire history.</small><button class="primary">Save</button></form>`,
  )}${section(
    "Daily measurements",
    `<form id="optional">${Object.entries(fields)
      .map(
        ([k, f]) =>
          `<label class="check"><input type="checkbox" name="optional" value="${k}" ${s.optional.includes(k) ? "checked" : ""}>${f[0]}</label>`,
      )
      .join("")}<button class="primary">Save</button></form>`,
  )}${section("Estimator & advanced settings", `<form id="advanced">${select("method", "Preferred estimator", Object.fromEntries(Object.keys(methods).map((k) => [k, estimateLabel(k)])), s.method)}${input("rho", "Fixed energy density (kcal/kg)", s.rho, 1000, 10000)}${input("response", "Adaptive responsiveness (kcal/day per √day)", s.response, 1, 100)}${s.windows.map((v, i) => input("window" + i, "Regression window " + (i + 1) + " (days)", v, 7, 365)).join("")}${input("projectionK", "Projection weight dependence (kcal/day/kg)", s.projectionK, 0, 100, 0.1)}<small>Advanced parameters are experimental. Changes recalculate all estimates.</small><button class="primary">Save</button><button type="button" data-action="reset-estimator">Restore defaults</button></form>`)}${section("Methodology", `<div class="stack muted"><p><b>Energy balance:</b> TDEE = intake − energy density × tissue-weight change per day. Morning weights are aligned with the previous day's intake.</p><p><b>Moving averages:</b> two successive 7-day average weights and intake between their observation centers. Regression estimates fit raw measured weight against calendar day and weight the intake to match the fitted slope.</p><p><b>Adaptive:</b> three-state Kalman filter (tissue weight, expenditure, transient water). Data only initializes from the first fully logged interval between weigh-ins, with strong regularization toward average intake for short intervals and broad uncertainty. No fixed seven-day minimum; 28 days is a reliability recommendation. Water is modeled as a mean-reverting component; robust measurement noise downweights large residuals. Missing intake is imputed internally from recent intake with large uncertainty; the original log remains missing. Sparse intake suspends TDEE measurement corrections.</p><p><b>Composition aware:</b> experimental Forbes-inspired effective density (9400F + 1800×10.4)/(F+10.4), with F the average fat mass in paired weight/body-fat logs within 60 days. Falls back to fixed density when unavailable. Not validated for athletic recomposition or deliberate muscle gain.</p><p><b>Reliability:</b> heuristic coverage labels and approximate model intervals; they do not capture all reporting bias or physiological uncertainty.</p><p><b>References:</b> Hall, 2007, <a href="https://doi.org/10.1017/S0007114507691946">Forbes's theory revisited</a>; Hall et al., 2011, <a href="https://doi.org/10.1016/S0140-6736(11)60812-X">Quantification of the effect of energy imbalance on bodyweight</a>.</p></div>`)}<section class="common-settings-card"><h2>Appearance</h2><select name="theme" aria-label="Appearance">${options({ auto: "System", light: "Light", dark: "Dark" }, s.theme)}</select></section><div id="common-settings" class="common-settings"></div>`;
}

function render() {
  const opened = new Set(
    [...document.querySelectorAll("details[data-settings-section][open]")].map(
      (d) => d.dataset.settingsSection,
    ),
  );
  document.documentElement.dataset.theme = state.settings.theme;
  rows = analyze(state.entries, state.settings, today());
  $("#nav").innerHTML = Object.entries(paths)
    .map(
      ([p, d]) =>
        `<button data-page="${p}" ${page === p ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>${p}</button>`,
    )
    .join("");
  $("#app").innerHTML = {
    Home: home,
    History: history,
    Estimator: estimator,
    Stats: stats,
    Settings: settings,
  }[page]();
  if (page === "Settings") {
    backups.settings($("#common-settings"));
    document
      .querySelectorAll("details[data-settings-section]")
      .forEach((d) => (d.open = opened.has(d.dataset.settingsSection)));
    const card = $("#common-settings .common-settings-card");
    const csv = [...card.querySelectorAll("button")].find(
      (b) => b.textContent === "Export CSV",
    );
    csv?.insertAdjacentHTML(
      "afterend",
      '<button data-action="import">Import CSV (merge dates)</button>',
    );
    card.insertAdjacentHTML(
      "beforeend",
      '<hr><button data-action="persist">Request persistent storage</button><button class="danger" data-action="clear">Delete all data</button>',
    );
  }
  if (page === "Home") backups.reminder($("#app"));
}
function edit(d) {
  $("#modal").innerHTML = logForm(d, true);
  $("#modal").showModal();
}
async function normalBackup() {
  let next = { ...state, lastBackup: today() };
  download(
    `adaptdee-backup-${today()}.json`,
    JSON.stringify(next, null, 2),
    "application/json",
  );
  await commit(next, "Backup exported");
}
function restoreBackup() {
  pick(".json", async (text) => {
    let next = validateState(JSON.parse(text));
    if (confirm("Replace all current records and settings with this backup?"))
      await commit(next, "Backup restored");
  });
}
function download(name, text, type) {
  let blob = new Blob([text], { type }),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function pick(accept, handler) {
  let i = document.createElement("input");
  i.type = "file";
  i.accept = accept;
  i.onchange = async () => {
    try {
      if (i.files[0]) await handler(await i.files[0].text());
    } catch (e) {
      toast(e.message);
    }
  };
  i.click();
}
function planner() {
  let r = current(),
    v = r?.estimates[state.settings.method]?.v ?? prior(state.settings);
  $("#modal").innerHTML =
    `<form id="planner" class="ad-form"><h2>Planning tools</h2>${input("weight", "Starting trend weight (kg)", num(r?.trend) ? r.trend.toFixed(2) : "", 20, 500, 0.01)}${input("tdee", "Starting TDEE (kcal/day)", num(v) ? Math.round(v) : "", 500, 10000)}${input("calories", "Scenario intake (kcal/day)", num(v) ? Math.round(v) : "", 0, 10000)}${input("days", "Projection horizon (days)", 90, 7, 365)}${input("rate", "Desired weekly change (kg)", 0, -1, 1, 0.05)}<button class="primary">Calculate</button><div id="projection-result" class="stack"></div><button type="button" data-action="close">Close</button></form>`;
  $("#modal").showModal();
}
document.addEventListener("click", async (ev) => {
  let b = ev.target.closest("button");
  if (!b) return;
  let d = b.dataset;
  if (d.chartSeries !== undefined) {
    const wrapper = b.closest("[data-chart-view]");
    if (wrapper) {
      const html = toggleChartSeries(
        wrapper.dataset.chartView,
        Number(d.chartSeries),
      );
      if (html !== null) {
        const focused = document.activeElement === b;
        wrapper.innerHTML = html;
        if (focused)
          wrapper
            .querySelector(`[data-chart-series="${d.chartSeries}"]`)
            ?.focus({ preventScroll: true });
      }
    }
    return;
  }
  if (d.page) {
    navigate(d.page);
    return;
  }
  if (d.edit) {
    edit(d.edit);
    return;
  }
  if (d.range) {
    range = d.range;
    render();
    return;
  }
  if (d.month) {
    let z = new Date(month + "-01T00:00:00Z");
    z.setUTCMonth(z.getUTCMonth() + Number(d.month));
    month = z.toISOString().slice(0, 7);
    render();
    return;
  }
  if (d.delete && confirm("Delete this daily entry?")) {
    let entries = { ...state.entries };
    delete entries[d.delete];
    $("#modal").close();
    await commit({ ...state, entries }, "Entry deleted");
    return;
  }
  switch (d.action) {
    case "reset-estimator":
      if (
        confirm(
          "Restore estimator and advanced settings to their defaults? Your logs and other settings will be kept.",
        )
      ) {
        let settings = { ...state.settings };
        for (let k of ["method", "rho", "response", "windows", "projectionK"])
          settings[k] = structuredClone(defaults[k]);
        await commit({ ...state, settings }, "Estimator defaults restored");
      }
      break;
    case "close":
      $("#modal").close();
      break;
    case "more":
      historyLimit += 30;
      render();
      break;
    case "planner":
      planner();
      break;
    case "backup": {
      let next = { ...state, lastBackup: today() };
      download(
        `adaptdee-backup-${today()}.json`,
        JSON.stringify(next, null, 2),
        "application/json",
      );
      await commit(next, "Backup exported");
      break;
    }
    case "csv":
      download(`adaptdee-${today()}.csv`, toCSV(state.entries), "text/csv");
      break;
    case "restore":
      pick(".json", async (text) => {
        let next = validateState(JSON.parse(text));
        if (
          confirm("Replace all current records and settings with this backup?")
        )
          await commit(next, "Backup restored");
      });
      break;
    case "import":
      pick(".csv", async (text) => {
        let imported = fromCSV(text);
        if (
          confirm(
            `Import ${Object.keys(imported).length} entries? Matching dates will be merged; imported fields override existing fields.`,
          )
        ) {
          let entries = { ...state.entries };
          for (let [date, e] of Object.entries(imported))
            entries[date] = validateEntry({ ...entries[date], ...e });
          await commit({ ...state, entries }, "CSV imported");
        }
      });
      break;
    case "clear":
      if (
        confirm(
          "Permanently delete all entries and settings? Export a backup first.",
        ) &&
        confirm("Confirm permanent deletion?")
      )
        await commit(
          {
            app: "AdapTDEE",
            version: 1,
            entries: {},
            settings: { ...defaults },
            lastBackup: null,
          },
          "Data deleted",
        );
      break;
    case "persist":
      try {
        toast(
          (await navigator.storage.persist())
            ? "Persistent storage granted"
            : "Persistent storage not granted; keep backups",
        );
      } catch {
        toast("Persistent storage is not supported here");
      }
      break;
  }
});
document.addEventListener("change", (ev) => {
  let t = ev.target;
  if (t.name === "theme" && page === "Settings") {
    commit(
      { ...state, settings: { ...state.settings, theme: t.value } },
      "Appearance saved",
    );
    return;
  }
  if (t.name === "status") {
    let f = t.closest("form");
    f.querySelector("[data-food-fields]").innerHTML = foodFields(
      t.value,
      state.entries[f.dataset.date] || {},
    );
  }
  if (t.name === "date" && t.closest("#daily-log,#modal-log")) {
    let f = t.closest("form");
    if (t.value && t.value <= today()) {
      if (f.id === "daily-log") {
        editDate = t.value;
        render();
      } else $("#modal").innerHTML = logForm(t.value, true);
    }
  }
  if (t.id === "from" || t.id === "to") {
    if (t.id === "from") from = t.value;
    else to = t.value;
    if (from && to && from <= to) render();
  }
  if (t.name === "method" && page === "Estimator" && !t.closest("form"))
    commit(
      { ...state, settings: { ...state.settings, method: t.value } },
      "Estimator saved",
    );
});
document.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  let f = ev.target,
    fd = new FormData(f),
    obj = Object.fromEntries(fd),
    s = { ...state.settings };
  try {
    if (["daily-log", "modal-log"].includes(f.id)) {
      let date = obj.date;
      if (date > today()) throw Error("Future dates are not supported");
      let old = state.entries[date] || {};
      let merged = { ...old, ...obj };
      for (let k of Object.keys(fields))
        if (!fd.has(k) && !old[k]) delete merged[k];
      let entry = validateEntry(merged);
      if (f.id === "modal-log") $("#modal").close();
      await commit(
        { ...state, entries: { ...state.entries, [date]: entry } },
        "Daily log saved",
      );
      return;
    }
    if (f.id === "planner") {
      for (let k of ["weight", "tdee", "calories", "days", "rate"])
        if (obj[k] === "") throw Error("Complete all planning fields");
      let w = Number(obj.weight),
        t = Number(obj.tdee),
        c = Number(obj.calories),
        n = Number(obj.days),
        rate = Number(obj.rate);
      let rho = current()?.estimates[state.settings.method]?.rho ?? s.rho;
      let a = project(w, t, c, rho, s.projectionK, n),
        last = a.at(-1),
        target = t + (rho * rate) / 7;
      $("#projection-result").innerHTML =
        `<div class="ad-grid">${metric("Projected weight", fmt(last.weight, 2) + " kg")}${metric("Constant TDEE", fmt(last.linear, 2) + " kg")}${metric("Projected TDEE", kcal(t + s.projectionK * (last.weight - w)))}${metric("Calculated intake", target >= 0 ? kcal(target) : "Not feasible")}</div>${chart(
          a,
          [
            { name: "Weight-dependent TDEE", get: (r) => r.weight },
            { name: "Constant TDEE", get: (r) => r.linear, dash: true },
          ],
          { unit: "kg" },
        )}<small>Mathematical scenarios only. Very low intake or large changes may be unsafe; seek qualified guidance. No automatic calorie prescription.</small>`;
      return;
    }
    switch (f.id) {
      case "appearance":
        s.theme = obj.theme;
        break;
      case "initial":
        Object.assign(s, {
          initial: obj.initial,
          sex: obj.sex || null,
          manual: obj.manual === "" ? null : Number(obj.manual),
          age: obj.age === "" ? null : Number(obj.age),
          height: obj.height === "" ? null : Number(obj.height),
          activity: Number(obj.activity),
          initialWeight:
            obj.initialWeight === "" ? null : Number(obj.initialWeight),
        });
        break;
      case "optional":
        s.optional = fd.getAll("optional");
        break;
      case "advanced":
        Object.assign(s, {
          method: obj.method,
          rho: Number(obj.rho),
          response: Number(obj.response),
          projectionK: Number(obj.projectionK),
          windows: [0, 1, 2].map((i) => Number(obj["window" + i])),
        });
        break;
      case "reminder":
        s.backupDays = Number(obj.backupDays);
        break;
      default:
        return;
    }
    await commit(validateState({ ...state, settings: s }), "Settings saved");
  } catch (e) {
    toast(e.message);
  }
});
const analyticsToken = document
  .querySelector('meta[name="cloudflare-analytics-token"]')
  ?.content.trim();
if (analyticsToken) {
  const beacon = document.createElement("script");
  beacon.defer = true;
  beacon.src = "https://static.cloudflareinsights.com/beacon.min.js";
  beacon.setAttribute(
    "data-cf-beacon",
    JSON.stringify({ token: analyticsToken }),
  );
  document.head.append(beacon);
}
try {
  let stored = await load();
  if (stored) state = validateState(stored);
  render();
  if ("serviceWorker" in navigator)
    navigator.serviceWorker
      .register("./sw.js")
      .catch((e) => console.warn("Offline registration failed", e));
} catch (e) {
  $("#app").innerHTML =
    `<section class="panel"><h2>Could not open data</h2><p>${esc(e.message)}</p><p>Existing data has not been overwritten.</p><button onclick="location.reload()">Retry</button></section>`;
}
