import test from "node:test";
import assert from "node:assert/strict";
import {
  analyze,
  defaults,
  dateAdd,
  intake,
  compositionDensity,
  project,
} from "../js/engine.js";
import { toCSV, fromCSV, validateEntry, validateState } from "../js/io.js";
const start = "2026-01-01";
function simulation({
  n = 120,
  noise = false,
  missing = false,
  change = false,
  body = false,
} = {}) {
  let entries = {},
    w = 80;
  for (let i = 0; i < n; i++) {
    let d = dateAdd(start, i),
      t = change && i >= 60 ? 2600 : 2300,
      c = i % 7 === 0 ? 3000 : i % 7 === 1 ? 1500 : 2100;
    let e = {
      date: d,
      status: "logged",
      calories: c,
      weight:
        w + (noise ? 0.35 * Math.sin(i * 2.7) + 0.4 * Math.sin(i * 0.65) : 0),
    };
    if (missing && i % 8 === 0) delete e.weight;
    if (missing && i % 13 === 0) {
      e.status = "missing";
      delete e.calories;
    }
    if (body && i % 15 === 0 && e.weight) e.bf = 25;
    entries[d] = e;
    w += (c - t) / 7700;
  }
  return entries;
}
test("constant TDEE with variable intake, all estimators", () => {
  let a = analyze(simulation(), defaults, dateAdd(start, 119)).at(-1);
  for (let k of ["adaptive", "ma", "r14", "r28", "r56"]) {
    console.log(k, a.estimates[k].v);
    assert.ok(Math.abs(a.estimates[k].v - 2300) < 100, k);
  }
});
test("noise and missing observations", () => {
  let a = analyze(
    simulation({ noise: true, missing: true }),
    defaults,
    dateAdd(start, 119),
  ).at(-1);
  console.log("noisy", a.estimates.adaptive.v);
  assert.ok(Math.abs(a.estimates.adaptive.v - 2300) < 250);
  assert.ok(Number.isFinite(a.estimates.adaptive.sd));
});
test("changing TDEE", () => {
  let a = analyze(
    simulation({ change: true, noise: true }),
    defaults,
    dateAdd(start, 119),
  ).at(-1);
  console.log("change", a.estimates.adaptive.v);
  assert.ok(a.estimates.adaptive.v > 2450 && a.estimates.adaptive.v < 2750);
});
test("composition uses sparse paired values, expires and falls back", () => {
  let e = simulation({ body: true });
  let a = analyze(e, defaults, dateAdd(start, 119));
  assert.match(a.at(-1).estimates.composition.source, /Forbes/);
  assert.notEqual(a.at(-1).estimates.composition.rho, 7700);
  let b = analyze(e, defaults, dateAdd(start, 190));
  assert.equal(b.at(-1).estimates.composition.rho, 7700);
  assert.ok(compositionDensity(20) > compositionDensity(10));
});
test("fasting, missing, range", () => {
  assert.equal(intake({ status: "fast" }).v, 0);
  assert.equal(intake({ status: "missing" }), null);
  assert.equal(intake({ status: "range", low: 2000, high: 3000 }).v, 2500);
  assert.throws(() =>
    validateEntry({ date: start, status: "range", low: 3000, high: 2000 }),
  );
});
test("CSV preserves quoted text and zero intake", () => {
  let e = {
    [start]: {
      date: start,
      status: "fast",
      calories: 0,
      weight: 75,
      notes: 'hello, "world"\nsecond line',
    },
  };
  assert.deepEqual(fromCSV(toCSV(e)), e);
});
test("prior and empty data", () => {
  assert.deepEqual(analyze({}, defaults, start), []);
  let a = analyze({ [start]: { date: start, weight: 75 } }, defaults, start);
  assert.equal(a[0].estimates.adaptive.v, null);
  assert.equal(
    analyze(
      { [start]: { date: start, weight: 75 } },
      { ...defaults, initial: "manual", manual: 2500 },
      start,
    )[0].estimates.adaptive.v,
    2500,
  );
});
test("projection identity and direction", () => {
  assert.equal(project(75, 2300, 2300, 7700, 22, 90).at(-1).weight, 75);
  assert.ok(project(75, 2300, 2100, 7700, 22, 90).at(-1).weight < 75);
  assert.equal(
    project(75, 2300, 2100, 7700, 0, 90).at(-1).weight,
    project(75, 2300, 2100, 7700, 0, 90).at(-1).linear,
  );
});
test("backup validation", () => {
  assert.throws(() => validateState({ app: "UltraGYM" }));
  assert.equal(
    validateState({
      app: "AdapTDEE",
      version: 1,
      entries: {},
      settings: defaults,
    }).settings.rho,
    7700,
  );
});
test("incorrect initial estimate is progressively overridden", () => {
  let a = analyze(
    simulation(),
    { ...defaults, initial: "manual", manual: 3000 },
    dateAdd(start, 119),
  );
  assert.equal(a[0].estimates.adaptive.v, 3000);
  assert.ok(Math.abs(a.at(-1).estimates.adaptive.v - 2300) < 100);
});
test("blank initial defaults and sedentary activity; legacy data-only migration preserves records", () => {
  let data = {
    app: "AdapTDEE",
    version: 1,
    entries: { [start]: { date: start, status: "fast", weight: 75 } },
    settings: {
      ...defaults,
      manual: 2300,
      age: 30,
      height: 175,
      sex: "male",
      activity: 1.4,
    },
  };
  let s = validateState(data);
  assert.equal(s.settings.manual, null);
  assert.equal(s.settings.age, null);
  assert.equal(s.settings.height, null);
  assert.equal(s.settings.sex, null);
  assert.equal(s.settings.activity, 1.2);
  assert.equal(s.entries[start].calories, 0);
  assert.throws(() =>
    validateState({ ...data, settings: { ...defaults, initial: "formula" } }),
  );
  assert.throws(() =>
    validateState({ ...data, settings: { ...defaults, initial: "manual" } }),
  );
  assert.equal(
    validateState({
      ...data,
      settings: { ...defaults, initial: "manual", manual: 2500 },
    }).settings.manual,
    2500,
  );
});
test("data-only starts after two weigh-ins with intervening intake", () => {
  let next = dateAdd(start, 1),
    e = {
      [start]: { weight: 75, status: "logged", calories: 2100 },
      [next]: { weight: 75, status: "missing" },
    };
  let a = analyze(e, defaults, next);
  assert.equal(a[0].estimates.adaptive.v, null);
  assert.equal(a[1].estimates.adaptive.v, 2100);
  assert.ok(a[1].estimates.adaptive.sd > 800);
  assert.equal(a[1].estimates.composition.v, 2100);
});
test("two weights without preceding calories cannot initialize", () => {
  let next = dateAdd(start, 1),
    e = {
      [start]: { weight: 75 },
      [next]: { weight: 74, status: "logged", calories: 2100 },
    };
  assert.equal(analyze(e, defaults, next).at(-1).estimates.adaptive.v, null);
});
test("early fluctuations are regularized and fasting is valid", () => {
  let next = dateAdd(start, 1),
    e = { [start]: { weight: 75, status: "fast" }, [next]: { weight: 74.5 } };
  let a = analyze(e, defaults, next).at(-1).estimates.adaptive;
  assert.ok(Number.isFinite(a.v));
  assert.ok(a.v < 1000);
  assert.ok(a.sd > 800);
});
test("missing weigh-ins with complete calories can initialize", () => {
  let next = dateAdd(start, 3),
    e = {
      [start]: { weight: 75, status: "logged", calories: 2100 },
      [dateAdd(start, 1)]: { status: "range", low: 2000, high: 2200 },
      [dateAdd(start, 2)]: { status: "estimate", calories: 2100 },
      [next]: { weight: 75 },
    };
  assert.equal(analyze(e, defaults, next).at(-1).estimates.adaptive.v, 2100);
});
