// numbers for the V2 tab on Edge Desk: training seasons only, each game scored by a model fit on
// the OTHER training season (cross-season), same method as v2-markets.js. the 2025-26 holdout is
// never read. writes ../edge-desk/data/v2-training.json (or the path given as the first argument).
//
// run: node analysis/v2-site.js [out.json]

const fs = require('fs');
const path = require('path');
const { logit, logistic, brier } = require('./lib');
const { load, walk, fitLR, clip, FEATS } = require('./v2-rich');

const OUT = process.argv[2] || path.join(__dirname, '..', '..', 'edge-desk', 'data', 'v2-training.json');
const LABEL = ['2023-24', '2024-25'];
const r4 = x => Math.round(x * 1e4) / 1e4, r5 = x => Math.round(x * 1e5) / 1e5;
const rows = walk(['ncaam-2024', 'ncaam-2025'].map(load)).filter(r => r.m != null);
const S = [rows.filter(r => r.si === 0), rows.filter(r => r.si === 1)];
const X = r => [1, ...FEATS.map(k => r.f[k])];
function fitOLS(Xs, y, lambda = 1e-2) {
  const k = Xs[0].length, A = Array.from({ length: k }, () => new Array(k).fill(0)), b = new Array(k).fill(0);
  Xs.forEach((x, i) => { for (let a = 0; a < k; a++) { b[a] += x[a] * y[i]; for (let c = 0; c < k; c++) A[a][c] += x[a] * x[c]; } });
  for (let a = 1; a < k; a++) A[a][a] += lambda * Xs.length;
  for (let i = 0; i < k; i++) { let p = i; for (let r = i + 1; r < k; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = 0; r < k; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c < k; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; } }
  return b.map((v, i) => v / A[i][i]);
}
const P = [], W = [];
for (const [tr, te] of [[0, 1], [1, 0]]) {
  const A = S[tr], M = fitLR(A.map(X), A.map(r => r.y));
  const Z = x => x.map((v, j) => j ? (v - M.mu[j]) / M.sd[j] : 1), mw = fitOLS(A.map(r => Z(X(r))), A.map(r => r.margin));
  let best = null; for (let w = 0.5; w <= 1.0001; w += 0.01) { const s = brier(A.map(r => logistic(w * logit(clip(r.m)) + (1 - w) * logit(clip(M.predict(X(r)))))), A.map(r => r.y)); if (!best || s < best.s) best = { w: Math.round(w * 100) / 100, s }; }
  W[te] = best.w;
  S[te].forEach(r => { const p = clip(M.predict(X(r))); P.push({ te, r, y: r.y, m: r.m, v2: p, blend: logistic(best.w * logit(clip(r.m)) + (1 - best.w) * logit(p)), margin: Z(X(r)).reduce((a, v, j) => a + v * mw[j], 0) }); });
}
function gain(L) {   // market error minus blend error; positive = blend better
  const d = L.map(x => (x.m - x.y) ** 2 - (x.blend - x.y) ** 2), m = d.reduce((a, b) => a + b, 0) / d.length;
  const sd = Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / (d.length - 1)), h = 1.96 * sd / Math.sqrt(d.length);
  return { diff: r5(m), lo: r5(m - h), hi: r5(m + h) };
}
const score = L => ({ n: L.length, market: r4(brier(L.map(x => x.m), L.map(x => x.y))), v2: r4(brier(L.map(x => x.v2), L.map(x => x.y))),
  blend: r4(brier(L.map(x => x.blend), L.map(x => x.y))), gain: gain(L) });

// weekly (monday of the eastern-time week)
const etDay = t => new Date(Date.parse(t.replace(/Z$/, ':00Z')) - 5 * 3600e3);
const monday = t => { const d = etDay(t); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const wk = new Map();
for (const x of P) { const k = x.te + '|' + monday(x.r.tipoff); (wk.get(k) || wk.set(k, []).get(k)).push(x); }
const weekly = [...wk.entries()].map(([k, L]) => { const [te, week] = k.split('|'); return { season: LABEL[te], week, ...score(L) }; })
  .filter(w => w.n >= 30).sort((a, b) => a.season.localeCompare(b.season) || a.week.localeCompare(b.week)).map(({ gain, ...w }) => w);

// calibration of each forecast, from its own favorite's point of view
function cal(key) {
  const B = [0.5, 0.6, 0.7, 0.8, 0.9, 1.0001];
  return B.slice(0, -1).map((lo, i) => { const L = P.filter(x => { const f = Math.max(x[key], 1 - x[key]); return f >= lo && f < B[i + 1]; });
    return { lo, hi: Math.min(1, B[i + 1]), n: L.length, expected: r4(L.reduce((a, x) => a + Math.max(x[key], 1 - x[key]), 0) / L.length),
      won: r4(L.filter(x => (x[key] >= 0.5) === (x.y === 1)).length / L.length) }; }).filter(b => b.n);
}
// error by how far V2 and the market disagree
const gaps = [[0, 0.05], [0.05, 0.10], [0.10, 0.15], [0.15, 0.20], [0.20, null]].map(([lo, hi]) => {
  const L = P.filter(x => { const g = Math.abs(x.v2 - x.m); return g >= lo && (hi == null || g < hi); });
  const s = score(L); return { lo, hi, n: s.n, market: s.market, v2: s.v2, blend: s.blend };
});
// point spread
const BE = 110 / 210;
const spread = [0, 2, 4, 6, 8].map(th => { let w = 0, n = 0;
  for (const { r, margin } of P) { if (r.spread == null || r.spread === '') continue; const edge = margin + +r.spread; if (Math.abs(edge) < th) continue;
    const ats = r.margin + +r.spread; if (ats === 0) continue; n++; if ((ats > 0) === (edge > 0)) w++; }
  const p = w / n, se = Math.sqrt(p * (1 - p) / n); return { th, n, wins: w, rate: r4(p), lo: r4(p - 1.96 * se), hi: r4(p + 1.96 * se) }; });
const SP = P.filter(x => x.r.spread != null && x.r.spread !== '');
const rmse = f => Math.sqrt(SP.reduce((a, x) => a + f(x) ** 2, 0) / SP.length);
// money
const dec = a => { a = +a; return a > 0 ? 1 + a / 100 : 1 + 100 / -a; };
const money = [['V2 alone', 'v2'], ['V2 blend', 'blend']].map(([label, key]) => { let n = 0, units = 0, sq = 0;
  for (const x of P) { const d = x.r.ml.map(dec), p = x[key], e = [(1 - p) - 1 / d[0], p - 1 / d[1]], s = e[1] > e[0] ? 1 : 0; if (e[s] < 0.02) continue;
    const ret = (s === 1) === (x.y === 1) ? d[s] - 1 : -1; n++; units += ret; sq += ret * ret; }
  const m = units / n, sd = Math.sqrt((sq - n * m * m) / (n - 1)); return { label, bets: n, profit: Math.round(units * 100) / 100, roi: r4(m), half: r4(1.96 * sd / Math.sqrt(n)) }; });

const model = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'model', 'v2.json'), 'utf8'));
const out = {
  built_utc: new Date().toISOString().slice(0, 16) + 'Z',
  method: 'cross-season: each training season scored by a model (and blend weight) fit on the other. 2025-26 not used.',
  seasons: [0, 1].map(te => ({ label: LABEL[te], fit_on: LABEL[1 - te], w: W[te], ...score(P.filter(x => x.te === te)) })),
  pooled: score(P),
  weekly, calibration: { market: cal('m'), v2: cal('v2'), blend: cal('blend') }, by_gap: gaps,
  spread: { thresholds: spread, break_even: r4(BE), rmse_v2: Math.round(rmse(x => x.r.margin - x.margin) * 100) / 100, rmse_spread: Math.round(rmse(x => x.r.margin + +x.r.spread) * 100) / 100 },
  money,
  model: { frozen_on: model.frozen_on, games: model.games, blend_market_weight: model.blend_market_weight, elo: model.elo,
    weights: model.features.map((f, j) => ({ feature: f, w: r4(model.weights[j + 1]) })), intercept: r4(model.weights[0]) },
};
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`wrote ${OUT}: ${out.pooled.n} games, market ${out.pooled.market}, V2 ${out.pooled.v2}, blend ${out.pooled.blend}, gain ${out.pooled.gain.diff} [${out.pooled.gain.lo}, ${out.pooled.gain.hi}], ${weekly.length} weeks`);
console.log(JSON.stringify(out.seasons.map(s => [s.label, s.n, s.market, s.v2, s.blend, s.w, s.gain])), JSON.stringify(spread[0]), JSON.stringify(money));
