export const methods = {
  adaptive: "Adaptive",
  composition: "Body composition aware (experimental)",
  ma: "7-day moving averages",
  r14: "14-day regression",
  r28: "28-day regression",
  r56: "56-day regression",
};
export const defaults = {
  theme: "auto",
  method: "adaptive",
  initial: "none",
  manual: null,
  age: null,
  height: null,
  sex: null,
  initialWeight: null,
  activity: 1.2,
  rho: 7700,
  response: 15,
  windows: [14, 28, 56],
  optional: ["steps", "waist", "bf", "notes"],
  projectionK: 22,
  backupDays: 7,
};
export const mean = (a) =>
  a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
export const num = (v) => typeof v === "number" && Number.isFinite(v);
export const dateAdd = (d, n) =>
  new Date(Date.parse(d + "T00:00:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);
export const daysBetween = (a, b) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export function prior(s) {
  if (s.initial === "manual" && num(s.manual)) return s.manual;
  if (
    s.initial === "formula" &&
    s.initialWeight > 0 &&
    num(s.height) &&
    num(s.age) &&
    ["male", "female"].includes(s.sex)
  )
    return (
      (10 * s.initialWeight +
        6.25 * s.height -
        5 * s.age +
        (s.sex === "male" ? 5 : -161)) *
      s.activity
    );
  return null;
}
export function intake(e) {
  if (!e) return null;
  if (e.status === "fast") return { v: 0, sd: 0 };
  if (e.status === "range" && num(e.low) && num(e.high))
    return { v: (e.low + e.high) / 2, sd: (e.high - e.low) / Math.sqrt(12) };
  if (["logged", "estimate"].includes(e.status) && num(e.calories))
    return {
      v: e.calories,
      sd:
        e.status === "estimate"
          ? Math.max(150, e.calories * 0.25)
          : Math.max(50, e.calories * 0.08),
    };
  return null;
}
export const compositionDensity = (f) => (9400 * f + 1800 * 10.4) / (f + 10.4);
function regression(points) {
  if (points.length < 2) return null;
  let x = mean(points.map((p) => p.x)),
    y = mean(points.map((p) => p.y)),
    den = points.reduce((s, p) => s + (p.x - x) ** 2, 0);
  if (!den) return null;
  let b = points.reduce((s, p) => s + (p.x - x) * (p.y - y), 0) / den;
  return {
    b,
    se:
      points.length > 2
        ? Math.sqrt(
            points.reduce((s, p) => s + (p.y - y - b * (p.x - x)) ** 2, 0) /
              (points.length - 2) /
              den,
          )
        : null,
  };
}
function windowEstimate(rows, i, n, rho, ma = false) {
  let a = rows.slice(Math.max(0, i - n + 1), i + 1);
  if (a.length < n) return null;
  let c = a.slice(0, -1).map((r) => r.food);
  let coverage = c.filter(Boolean).length / c.length;
  if (coverage < 0.85) return null;
  let v = mean(c.filter(Boolean).map((x) => x.v));
  let p = a.flatMap((r, j) => (num(r.weight) ? [{ x: j, y: r.weight }] : []));
  if (p.length < Math.ceil(n * 0.5) || p.at(-1).x - p[0].x < n * 0.7)
    return null;
  let slope, se;
  if (ma) {
    let first = p.filter((x) => x.x < 7),
      last = p.filter((x) => x.x >= 7);
    if (first.length < 4 || last.length < 4) return null;
    let x1 = mean(first.map((x) => x.x)),
      x2 = mean(last.map((x) => x.x));
    slope =
      (mean(last.map((x) => x.y)) - mean(first.map((x) => x.y))) / (x2 - x1); // align intake to average observation centers, with fractional day weights
    let total = 0,
      sum = 0,
      known = 0;
    for (let j = 0; j < c.length; j++) {
      let w = Math.max(0, Math.min(j + 1, x2) - Math.max(j, x1));
      total += w;
      if (c[j]) {
        sum += w * c[j].v;
        known += w;
      }
    }
    if (known / total < 0.85) return null;
    v = sum / known;
    se = null;
  } else {
    let fit = regression(p);
    slope = fit.b;
    se = fit.se; // regression slope corresponds to triangular-ish intake weights; exact OLS influence per daily intake
    let xm = mean(p.map((q) => q.x)),
      den = p.reduce((s, q) => s + (q.x - xm) ** 2, 0),
      sum = 0,
      known = 0,
      total = 0;
    for (let j = 0; j < c.length; j++) {
      let w =
        p.filter((q) => q.x > j).reduce((s, q) => s + (q.x - xm), 0) / den;
      total += w;
      if (c[j]) {
        sum += w * c[j].v;
        known += w;
      }
    }
    if (known / total < 0.85) return null;
    v = sum / known;
  }
  return {
    v: v - rho * slope,
    sd: se === null ? null : Math.hypot(rho * se, 100),
    coverage,
  };
}
// Linear state-space filter: tissue weight, TDEE, transient water weight. Morning weight precedes same-day intake.
function filter(rows, s, body) {
  let x = null,
    P = null,
    lastBF = null,
    bfSamples = [],
    recent = [],
    lastPhase = null,
    missingRun = 0,
    observed = 0,
    lastWeight = null,
    anchor = null;
  return rows.map((r, i) => {
    if (num(r.bf) && num(r.weight)) {
      bfSamples.push({ i, f: (r.weight * r.bf) / 100 });
      lastBF = i;
    }
    bfSamples = bfSamples.filter((q) => i - q.i <= 60);
    let f = mean(bfSamples.map((q) => q.f));
    let rho = body && f !== null ? compositionDensity(f) : s.rho;
    let source =
      body && f !== null ? "Forbes · recent fat mass" : "Fixed density";
    if (!x) {
      const initial = prior(s);
      let seed = null,
        seedSD = 600;
      if (num(r.weight) && initial !== null) seed = initial;
      else if (num(r.weight)) {
        if (anchor !== null) {
          const span = i - anchor.i,
            foods = rows.slice(anchor.i, i).map((q) => q.food);
          if (span > 0 && foods.every(Boolean)) {
            const avg = mean(foods.map((q) => q.v));
            const noise = Math.hypot(
              (rho * 0.9) / span,
              Math.sqrt(foods.reduce((sum, q) => sum + q.sd ** 2, 0)) / span,
            );
            const gain = 900 ** 2 / (900 ** 2 + noise ** 2);
            // Weak, intake-centered regularization avoids interpreting a one-day water fluctuation as tissue.
            seed = avg - (gain * rho * (r.weight - anchor.w)) / span;
            seedSD = Math.max(350, Math.sqrt((1 - gain) * 900 ** 2));
          }
        }
        if (seed === null) anchor = { i, w: r.weight };
      }
      if (seed === null)
        return {
          v: initial,
          sd: initial === null ? null : 600,
          trend: mean(
            rows
              .slice(Math.max(0, i - 6), i + 1)
              .filter((q) => num(q.weight))
              .map((q) => q.weight),
          ),
          rho,
          source,
          observed,
          stage:
            initial !== null
              ? "prior"
              : anchor === null
                ? "weight"
                : "interval",
        };
      x = [r.weight, seed, 0];
      P = [
        [0.25, 0, 0],
        [0, seedSD ** 2, 0],
        [0, 0, 0.5],
      ];
      observed = rows.slice(0, i + 1).filter((q) => num(q.weight)).length;
      lastWeight = i;
      lastPhase = r.phase;
      recent = rows
        .slice(Math.max(0, i - 28), i)
        .map((q) => q.food)
        .filter(Boolean);
      return {
        v: x[1],
        sd: Math.hypot(seedSD, body && f !== null ? 150 : 100),
        trend: x[0],
        water: 0,
        rho,
        source,
        observed,
        stage: initial !== null ? "prior" : "data",
        bfAge: lastBF === null ? null : i - lastBF,
      };
    }
    if (i > 0 && lastWeight !== null) {
      let prev = rows[i - 1],
        food = prev.food;
      let recentMean = mean(recent.map((q) => q.v));
      let c = food?.v ?? recentMean ?? x[1];
      let sd = food?.sd ?? Math.max(600, Math.abs(c) * 0.4);
      missingRun = food ? 0 : missingRun + 1;
      let A = [
        [1, -1 / rho, 0],
        [0, 1, 0],
        [0, 0, 0.78],
      ];
      x = [x[0] + (c - x[1]) / rho, x[1], x[2] * 0.78];
      let Q = [
        (sd / rho) ** 2 + 0.0001,
        s.response ** 2 * (r.phase !== lastPhase ? 4 : 1),
        0.12,
      ];
      P = A.map((row, j) =>
        A.map(
          (col, k) =>
            row.reduce(
              (sum, a, l) =>
                sum + a * P[l].reduce((t, b, m) => t + b * col[m], 0),
              0,
            ) + (j === k ? Q[j] : 0),
        ),
      );
      if (food) recent.push(food);
      if (recent.length > 28) recent.shift();
    }
    if (num(r.weight)) {
      let H = [1, 0, 1],
        ph = P.map((row) => row[0] + row[2]),
        res = r.weight - x[0] - x[2],
        R = 0.12 + Math.max(0, Math.abs(res) - 1) ** 2;
      let S = ph[0] + ph[2] + R;
      let K = ph.map((v) => v / S);
      let recentCoverage =
        rows.slice(Math.max(0, i - 14), i).filter((q) => q.food).length /
        Math.max(1, Math.min(i, 14));
      if (missingRun > 2 || recentCoverage < 0.7) K[1] = 0;
      x = x.map((v, j) => v + K[j] * res); // Joseph covariance update for modified gain
      let M = H.map((_, j) => H.map((h, k) => (j === k ? 1 : 0) - K[j] * h));
      P = M.map((row, j) =>
        M.map(
          (col, k) =>
            row.reduce(
              (sum, a, l) =>
                sum + a * P[l].reduce((t, b, m) => t + b * col[m], 0),
              0,
            ) +
            K[j] * R * K[k],
        ),
      );
      observed++;
      lastWeight = i;
    }
    lastPhase = r.phase;
    return {
      v: x[1],
      stage: prior(s) !== null && observed < 2 ? "prior" : "data",
      sd: Math.hypot(
        Math.sqrt(Math.max(0, P[1][1])),
        body && f !== null ? 150 : 100,
      ),
      trend: x[0],
      water: x[2],
      rho,
      source,
      observed,
      bfAge: lastBF === null ? null : i - lastBF,
    };
  });
}
export function analyze(entries, s, today) {
  let dates = Object.keys(entries)
    .filter((d) => d <= today)
    .sort();
  if (!dates.length) return [];
  let rows = [];
  for (let d = dates[0]; d <= today; d = dateAdd(d, 1)) {
    let e = entries[d] || {};
    rows.push({
      ...e,
      date: d,
      food: intake(e),
      phase: e.phase || rows.at(-1)?.phase || "Unspecified",
    });
  }
  let a = filter(rows, s, false),
    b = filter(rows, s, true);
  return rows.map((r, i) => {
    let recent = rows.slice(Math.max(0, i - 27), i + 1),
      w = recent.filter((q) => num(q.weight)).length,
      c = recent.filter((q) => q.food).length,
      est = recent.filter((q) =>
        ["range", "estimate"].includes(q.status),
      ).length;
    let quality =
      recent.length < 14
        ? "Preliminary"
        : recent.length < 28 || w < 14 || c < 24 || est > 7
          ? "Developing"
          : "Good";
    if (c / recent.length < 0.7 || w / recent.length < 0.35)
      quality = "Limited";
    let ma = mean(
      rows
        .slice(Math.max(0, i - 6), i + 1)
        .filter((q) => num(q.weight))
        .map((q) => q.weight),
    );
    return {
      ...r,
      ma,
      trend: a[i].trend,
      water: a[i].water,
      quality,
      coverage: { w, c, est, n: recent.length },
      estimates: {
        adaptive: a[i],
        composition: b[i],
        ma: windowEstimate(rows, i, 14, s.rho, true),
        ...Object.fromEntries(
          ["r14", "r28", "r56"].map((k, j) => [
            k,
            windowEstimate(rows, i, s.windows[j], s.rho),
          ]),
        ),
      },
    };
  });
}
export function project(w, t, c, rho, k, days) {
  let delta = c - t;
  return Array.from({ length: days + 1 }, (_, i) => ({
    day: i,
    linear: w + (delta * i) / rho,
    weight:
      w +
      (k === 0
        ? (delta * i) / rho
        : (delta / k) * (1 - Math.exp((-k * i) / rho))),
  }));
}
