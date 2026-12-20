// V2 search: tune an Elo model (with margin of victory, season carryover and rest days) on the
// TRAINING seasons only, scored honestly by cross-season validation:
//   fit on 2023-24 -> score on 2024-25, and fit on 2024-25 -> score on 2023-24.
// the 2025-26 holdout is never read here.
//
// run: node analysis/v2-search.js

const { readCSV, logit, logistic, brier } = require('./lib');

const SEASONS = ['history/ncaam-2024.csv', 'history/ncaam-2025.csv'];   // 2023-24, 2024-25

// ---- market (closing moneyline, shin), same filters as the site ----
const dec = a => { a = +a; return a > 0 ? 1 + a / 100 : 1 + 100 / -a; };
function shin(q) {
  const S = q[0] + q[1], at = z => q.map(x => (Math.sqrt(z * z + 4 * (1 - z) * x * x / S) - z) / (2 * (1 - z)));
  let lo = 0, hi = 0.5; for (let i = 0; i < 60; i++) { const z = (lo + hi) / 2; if (at(z)[0] + at(z)[1] > 1) lo = z; else hi = z; }
  return at((lo + hi) / 2)[1];
}
function market(r) {
  if (r.close_away_ml == null || r.close_home_ml == null || /accuscore|numberfire|live odds/i.test(r.close_book || '')) return null;
  const q = [1 / dec(r.close_away_ml), 1 / dec(r.close_home_ml)], s = q[0] + q[1];
  return s > 1 && s <= 1.25 ? shin(q) : null;
}
const clip = p => Math.min(0.995, Math.max(0.005, p));
const neutral = g => g.neutral === true || g.neutral === 'true';
const dayOf = g => new Date(Date.parse(g.tipoff_utc.replace(/Z$/, ':00Z')) - 5 * 3600e3).toISOString().slice(0, 10);
const dnum = d => Date.parse(d + 'T12:00:00Z') / 864e5;

const seasons = SEASONS.map(f => readCSV(f).filter(g => g.home_score != null && g.away_score != null && g.home_win != null)
  .sort((a, b) => a.tipoff_utc.localeCompare(b.tipoff_utc)));

// ---- elo over both seasons in order; returns per game: elo diff (incl. home), rest days, season index ----
// carry = share of last season's rating kept (0 = everyone restarts at 1500)
function runElo({ K, home, mov, carry }) {
  const E = {}, last = {}, out = new Map();
  seasons.forEach((games, si) => {
    if (si > 0) for (const id in E) E[id] = 1500 + carry * (E[id] - 1500);
    if (si > 0) for (const id in last) delete last[id];
    let i = 0;
    while (i < games.length) {
      const d = dayOf(games[i]), batch = []; while (i < games.length && dayOf(games[i]) === d) batch.push(games[i++]);
      for (const g of batch) {
        const h = neutral(g) ? 0 : home, diff = (E[g.home_id] ?? 1500) - (E[g.away_id] ?? 1500) + h;
        const rest = id => last[id] == null ? 7 : Math.min(7, dnum(d) - last[id]);
        out.set(g.game_id, { si, diff, restH: rest(g.home_id), restA: rest(g.away_id), n: Math.min(g._n ?? 0, 0) });
      }
      for (const g of batch) {
        const h = neutral(g) ? 0 : home, diff = (E[g.home_id] ?? 1500) - (E[g.away_id] ?? 1500) + h;
        const p = 1 / (1 + 10 ** (-diff / 400)), y = g.home_score > g.away_score ? 1 : 0, margin = Math.abs(g.home_score - g.away_score);
        // margin multiplier; the 538-style version shrinks it when the favourite wins big, to curb autocorrelation
        const mult = mov === 'none' ? 1 : mov === 'log' ? Math.log(margin + 1)
          : Math.log(margin + 1) * 2.2 / ((y ? diff : -diff) * 0.001 + 2.2);
        const delta = K * mult * (y - p);
        E[g.home_id] = (E[g.home_id] ?? 1500) + delta; E[g.away_id] = (E[g.away_id] ?? 1500) - delta;
        last[g.home_id] = dnum(d); last[g.away_id] = dnum(d);
      }
    }
  });
  return out;
}

// ---- rows with a usable closing line ----
function rows(feat) {
  const R = [[], []];
  seasons.forEach((games, si) => games.forEach(g => { const m = market(g), f = feat.get(g.game_id); if (m == null || !f) return;
    R[si].push({ y: g.home_win, m, eloP: 1 / (1 + 10 ** (-f.diff / 400)), diff: f.diff, rest: f.restH - f.restA }); }));
  return R;
}

// ---- a small logistic regression (gradient descent) for the rest-days adjustment ----
function fitLogit(X, y, iters = 400, lr = 0.5) {
  const k = X[0].length, w = new Array(k).fill(0);
  for (let it = 0; it < iters; it++) {
    const g = new Array(k).fill(0);
    X.forEach((x, i) => { const p = logistic(x.reduce((a, v, j) => a + v * w[j], 0)); x.forEach((v, j) => { g[j] += (p - y[i]) * v; }); });
    for (let j = 0; j < k; j++) w[j] -= lr * g[j] / X.length;
  }
  return w;
}

const W_GRID = Array.from({ length: 51 }, (_, i) => 0.5 + i * 0.01);
const blendP = (m, p, w) => logistic(w * logit(m) + (1 - w) * logit(clip(p)));
function bestW(R, key) { return W_GRID.reduce((b, w) => { const s = brier(R.map(r => blendP(r.m, r[key], w)), R.map(r => r.y)); return !b || s < b.s ? { w, s } : b; }, null).w; }
function gain(R, key, w) {
  const d = R.map(r => (blendP(r.m, r[key], w) - r.y) ** 2 - (r.m - r.y) ** 2), mean = d.reduce((a, x) => a + x, 0) / d.length;
  const sd = Math.sqrt(d.reduce((a, x) => a + (x - mean) ** 2, 0) / (d.length - 1));
  return { g: -mean, se: sd / Math.sqrt(d.length) };
}

// ---- grid ----
const GRID = [];
for (const K of [15, 20, 25, 32, 40]) for (const home of [60, 80, 100, 120]) for (const mov of ['none', 'log', '538']) for (const carry of [0, 0.5, 0.75])
  GRID.push({ K, home, mov, carry });

const results = [];
for (const p of GRID) {
  const R = rows(runElo(p));
  // standalone brier on season 2 (season 1 starts cold, so judge settings on the second season)
  const b2 = brier(R[1].map(r => r.eloP), R[1].map(r => r.y));
  results.push({ p, b2, R });
}
results.sort((a, b) => a.b2 - b.b2);

console.log(`training seasons only; ${results[0].R[0].length + results[0].R[1].length} games with a usable closing line\n`);
console.log('top Elo settings by standalone Brier on 2024-25 (settings chosen on that season, so treat as in-sample):');
results.slice(0, 8).forEach(r => console.log(`  K=${r.p.K} home=${r.p.home} mov=${r.p.mov} carry=${r.p.carry}  Brier ${r.b2.toFixed(4)}`));

// honest check for the best settings: cross-season blend weight and rest adjustment
const best = results[0], [S1, S2] = best.R;
const mB = (R) => brier(R.map(r => r.m), R.map(r => r.y));
console.log(`\nbest settings: K=${best.p.K} home=${best.p.home} mov=${best.p.mov} carry=${best.p.carry}`);
console.log(`market Brier: 2023-24 ${mB(S1).toFixed(4)} · 2024-25 ${mB(S2).toFixed(4)}`);
console.log(`Elo Brier:    2023-24 ${brier(S1.map(r => r.eloP), S1.map(r => r.y)).toFixed(4)} · 2024-25 ${brier(S2.map(r => r.eloP), S2.map(r => r.y)).toFixed(4)}`);

// rest-days adjustment, fit on one season and applied to the other
const addRest = (train, test) => { const w = fitLogit(train.map(r => [1, logit(clip(r.eloP)), r.rest / 7]), train.map(r => r.y));
  test.forEach(r => { r.eloRest = logistic(w[0] + w[1] * logit(clip(r.eloP)) + w[2] * r.rest / 7); }); return w; };
const w12 = addRest(S1, S2), w21 = addRest(S2, S1);
console.log(`rest adjustment (fit 23-24): intercept ${w12[0].toFixed(3)}, elo scale ${w12[1].toFixed(3)}, rest ${w12[2].toFixed(3)} per 7 days`);

for (const key of ['eloP', 'eloRest']) {
  const wa = bestW(S1, key), wb = bestW(S2, key), ga = gain(S2, key, wa), gb = gain(S1, key, wb);
  const fmt = x => (x.g >= 0 ? '+' : '−') + Math.abs(x.g).toFixed(5) + ' ±' + (1.96 * x.se).toFixed(5);
  console.log(`${key.padEnd(8)} cross-season blend: w fit on 23-24 = ${wa.toFixed(2)} → gain on 24-25 ${fmt(ga)} | w fit on 24-25 = ${wb.toFixed(2)} → gain on 23-24 ${fmt(gb)}`);
}
