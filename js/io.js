import { num, defaults, methods } from "./engine.js";
const dateOK = (d) =>
  typeof d === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(Date.parse(d)).toISOString().slice(0, 10) === d &&
  d >= "1900-01-01" &&
  d <= "2100-12-31";
export const fields = {
  steps: ["Steps", 0, 200000, 1],
  waist: ["Waist (cm)", 20, 300, 0.1],
  bf: ["Body fat (%)", 2, 75, 0.1],
  protein: ["Protein (g)", 0, 1000, 1],
  carbs: ["Carbohydrates (g)", 0, 2000, 1],
  fat: ["Fat (g)", 0, 1000, 1],
  notes: ["Notes"],
};
export function validateEntry(e) {
  if (!e || !dateOK(e.date)) throw Error("Invalid date");
  let out = { date: e.date, status: e.status || "missing" };
  if (!["missing", "logged", "estimate", "range", "fast"].includes(out.status))
    throw Error("Invalid calorie status");
  function val(k, min, max, required = false) {
    let v = e[k];
    if (v === null || v === undefined || v === "") {
      if (required) throw Error(`${k} is required`);
      return;
    }
    v = Number(v);
    if (!num(v) || v < min || v > max) throw Error(`Invalid ${k}`);
    out[k] = v;
  }
  val("weight", 20, 500);
  if (["logged", "estimate"].includes(out.status))
    val("calories", 0, 30000, true);
  if (out.status === "fast") out.calories = 0;
  if (out.status === "range") {
    val("low", 0, 30000, true);
    val("high", out.low, 30000, true);
  }
  for (let [k, f] of Object.entries(fields))
    if (k !== "notes") val(k, f[1], f[2]);
  if (e.notes) out.notes = String(e.notes).slice(0, 10000);
  if (["Cutting", "Maintenance", "Bulking", "Unspecified"].includes(e.phase))
    out.phase = e.phase;
  return out;
}
export function validateState(data) {
  if (
    !data ||
    data.app !== "AdapTDEE" ||
    data.version !== 1 ||
    !data.entries ||
    typeof data.entries !== "object" ||
    Array.isArray(data.entries)
  )
    throw Error("Not a compatible AdapTDEE backup");
  let entries = {};
  for (let [d, e] of Object.entries(data.entries)) {
    if (!dateOK(d) || e.date !== d) throw Error("Invalid backup date");
    entries[d] = validateEntry(e);
  }
  let s = { ...defaults, ...data.settings };
  if (
    s.initial === "none" &&
    s.manual === 2300 &&
    s.age === 30 &&
    s.height === 175 &&
    s.sex === "male" &&
    s.activity === 1.4 &&
    s.initialWeight == null
  ) {
    Object.assign(s, {
      manual: null,
      age: null,
      height: null,
      sex: null,
      activity: 1.2,
    });
  }
  if (
    !Object.hasOwn(methods, s.method) ||
    !["auto", "light", "dark"].includes(s.theme) ||
    !["none", "manual", "formula"].includes(s.initial) ||
    ![null, "male", "female"].includes(s.sex) ||
    !Array.isArray(s.windows) ||
    s.windows.length !== 3 ||
    s.windows.some((n) => !Number.isInteger(n) || n < 7 || n > 365) ||
    !Array.isArray(s.optional) ||
    s.optional.some((k) => !Object.hasOwn(fields, k))
  )
    throw Error("Invalid settings");
  for (let [k, min, max] of [
    ["rho", 1000, 10000],
    ["response", 1, 100],
    ["activity", 1, 2.5],
    ["projectionK", 0, 100],
    ["backupDays", 0, 365],
  ])
    if (!num(s[k]) || s[k] < min || s[k] > max)
      throw Error("Invalid setting: " + k);
  for (let [k, min, max] of [
    ["manual", 500, 10000],
    ["age", 18, 100],
    ["height", 100, 250],
    ["initialWeight", 20, 500],
  ])
    if (s[k] !== null && (!num(s[k]) || s[k] < min || s[k] > max))
      throw Error("Invalid setting: " + k);
  if (s.initial === "manual" && s.manual === null)
    throw Error("Enter a manual TDEE");
  if (
    s.initial === "formula" &&
    [s.age, s.height, s.initialWeight, s.sex].some((v) => v === null)
  )
    throw Error(
      "Complete age, height, starting weight and sex for the formula",
    );
  return {
    app: "AdapTDEE",
    version: 1,
    entries,
    settings: s,
    lastBackup: typeof data.lastBackup === "string" ? data.lastBackup : null,
  };
}
const cols = [
  "date",
  "weight",
  "status",
  "calories",
  "low",
  "high",
  "steps",
  "waist",
  "bf",
  "protein",
  "carbs",
  "fat",
  "phase",
  "notes",
];
export function toCSV(entries) {
  return [
    cols.join(","),
    ...Object.values(entries)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((e) =>
        cols
          .map((k) => '"' + String(e[k] ?? "").replaceAll('"', '""') + '"')
          .join(","),
      ),
  ].join("\r\n");
}
function parseCSV(text) {
  let rows = [],
    row = [],
    field = "",
    q = false;
  for (let i = 0; i < text.length; i++) {
    let c = text[i];
    if (c === '"') {
      if (q && text[i + 1] === '"') {
        field += '"';
        i++;
      } else q = !q;
    } else if (c === "," && !q) {
      row.push(field);
      field = "";
    } else if ((c === "\n" || c === "\r") && !q) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (q) throw Error("Unclosed CSV quote");
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}
export function fromCSV(text) {
  let rows = parseCSV(text.replace(/^\uFEFF/, ""));
  let header = rows.shift()?.map((s) => s.trim().toLowerCase());
  if (!header?.includes("date")) throw Error("CSV needs a date column");
  let entries = {};
  for (let [i, row] of rows.entries()) {
    if (row.every((v) => !v.trim())) continue;
    let e = Object.fromEntries(header.map((k, j) => [k, row[j]?.trim() ?? ""]));
    if (!e.status)
      e.status =
        e.calories !== "" && e.calories !== undefined ? "logged" : "missing";
    try {
      entries[e.date] = validateEntry(e);
    } catch (err) {
      throw Error(`Row ${i + 2}: ${err.message}`);
    }
  }
  return entries;
}
