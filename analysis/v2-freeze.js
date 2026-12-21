// fits the final V2 on BOTH training seasons (2023-24 + 2024-25) and writes model/v2.json:
// the feature list, standardization, logistic weights, the blend weight, and a linear margin model
// (points) used for the point-spread test. nothing from 2025-26 is read.
//
// run: node analysis/v2-freeze.js

const fs = require('fs');
const path = require('path');
const { logit, logistic, brier } = require('./lib');
const { load, walk, fitLR, clip, FEATS, ELO } = require('./v2-rich');

const rows = walk(['ncaam-2024', 'ncaam-2025'].map(load)).filter(r => r.m != null);
const X = r => [1, ...FEATS.map(k => r.f[k])];

// 1. win-probability model
const M = fitLR(rows.map(X), rows.map(r => r.y));
// 2. blend weight with the market, chosen on the same training games
let best = null;
for (let w = 0.5; w <= 1.0001; w += 0.01) {
  const s = brier(rows.map(r => logistic(w * logit(clip(r.m)) + (1 - w) * logit(clip(M.predict(X(r)))))), rows.map(r => r.y));
  if (!best || s < best.s) best = { w: Math.round(w * 100) / 100, s };
}
// 3. linear margin model (ordinary least squares, standardized features) for spread tests
function fitOLS(Xs, y, lambda = 1e-2) {
  const k = Xs[0].length, A = Array.from({ length: k }, () => new Array(k).fill(0)), b = new Array(k).fill(0);
  Xs.forEach((x, i) => { for (let a = 0; a < k; a++) { b[a] += x[a] * y[i]; for (let c = 0; c < k; c++) A[a][c] += x[a] * x[c]; } });
  for (let a = 1; a < k; a++) A[a][a] += lambda * Xs.length;
  // gaussian elimination
  for (let i = 0; i < k; i++) { let p = i; for (let r = i + 1; r < k; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = 0; r < k; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c < k; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; } }
  return b.map((v, i) => v / A[i][i]);
}
const Z = x => x.map((v, j) => j ? (v - M.mu[j]) / M.sd[j] : 1);
const marginW = fitOLS(rows.map(r => Z(X(r))), rows.map(r => r.margin));

const out = {
  frozen_on: new Date().toISOString().slice(0, 10),
  trained_on: ['2023-24', '2024-25'], games: rows.length,
  elo: ELO, features: FEATS, mu: M.mu, sd: M.sd, weights: M.w, margin_weights: marginW,
  blend_market_weight: best.w,
  note: 'p_v2 = logistic(sum(w_j * z_j)), z = standardized features (z_0 = 1). blend = logistic(w*logit(market) + (1-w)*logit(p_v2)). margin_v2 = sum(margin_w_j * z_j) points, home minus away.',
};
// model/v2.json is FROZEN (Dec 20, 2026). this script no longer overwrites it: it refits and checks the
// frozen file reproduces exactly (every weight equal). pass --write only to create it from scratch.
const FROZEN = path.join(__dirname, '..', 'model', 'v2.json');
if (process.argv.includes('--write') && !fs.existsSync(FROZEN)) { fs.mkdirSync(path.dirname(FROZEN), { recursive: true }); fs.writeFileSync(FROZEN, JSON.stringify(out, null, 1)); }
else {
  const f = JSON.parse(fs.readFileSync(FROZEN, 'utf8')), same = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-12);
  const ok = same(f.weights, out.weights) && same(f.mu, out.mu) && same(f.sd, out.sd) && same(f.margin_weights, out.margin_weights) && f.blend_market_weight === out.blend_market_weight;
  console.log(ok ? `reproduces the frozen model/v2.json exactly (frozen ${f.frozen_on})` : 'DOES NOT match the frozen model/v2.json');
  if (!ok) process.exitCode = 1;
}
console.log(`V2 fit on ${rows.length} training games. blend weight (market) = ${best.w}.`);
console.log('weights: ' + ['intercept', ...FEATS].map((n, j) => `${n} ${M.w[j] >= 0 ? '+' : ''}${M.w[j].toFixed(3)}`).join(' · '));
