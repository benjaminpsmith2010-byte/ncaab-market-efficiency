// money tests. part 1 (all seasons, market only): is the point spread itself biased?
// part 2 (training seasons, cross-season): can V2 beat the spread or the moneyline after the vig?
// V2 predictions for each season come from a model fit on the OTHER training season. no holdout.
//
// run: node analysis/v2-markets.js

const { readCSV, logit, logistic, brier } = require('./lib');
const { load, walk, fitLR, clip, FEATS } = require('./v2-rich');

const BE = 110 / 210;   // break-even win rate at standard -110 spread pricing: 52.38%
const pct = x => (100 * x).toFixed(1) + '%';
function rate(wins, n) { const p = wins / n, se = Math.sqrt(p * (1 - p) / n); return `${pct(p)} of ${n.toLocaleString()} (95% CI ${pct(p - 1.96 * se)}–${pct(p + 1.96 * se)})`; }

// ---------- part 1: the spread market, every season ----------
console.log('PART 1 · the closing point spread (all seasons, no model)\n');
for (const [label, f] of [['2023-24', 'history/ncaam-2024.csv'], ['2024-25', 'history/ncaam-2025.csv'], ['2025-26', 'history/ncaam-2026.csv'], ['2026-27*', 'backfill.csv']]) {
  const g = readCSV(f).filter(r => r.home_score != null && r.close_home_spread != null && r.close_home_spread !== '');
  let home = 0, n = 0, fav = 0, nf = 0, dog20 = 0, n20 = 0;
  for (const r of g) {
    const ats = (r.home_score - r.away_score) + +r.close_home_spread; if (ats === 0) continue;   // push
    n++; if (ats > 0) home++;
    if (+r.close_home_spread !== 0) { nf++; const homeFav = +r.close_home_spread < 0; if ((ats > 0) === homeFav) fav++;
      if (Math.abs(+r.close_home_spread) >= 20) { n20++; if ((ats > 0) !== homeFav) dog20++; } }
  }
  console.log(`  ${label.padEnd(9)} home covers ${rate(home, n)} · favorite covers ${rate(fav, nf)} · 20+ pt underdogs cover ${rate(dog20, n20)}`);
}
console.log('  (* season to date. 50% = unbiased; a strategy needs 52.4% to beat the vig)\n');

// ---------- part 2: V2 against the market, training seasons ----------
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
const preds = [[], []];
for (const [tr, te] of [[0, 1], [1, 0]]) {
  const A = S[tr], M = fitLR(A.map(X), A.map(r => r.y));
  const Z = x => x.map((v, j) => j ? (v - M.mu[j]) / M.sd[j] : 1), mw = fitOLS(A.map(r => Z(X(r))), A.map(r => r.margin));
  let best = null; for (let w = 0.5; w <= 1.0001; w += 0.01) { const s = brier(A.map(r => logistic(w * logit(clip(r.m)) + (1 - w) * logit(clip(M.predict(X(r)))))), A.map(r => r.y)); if (!best || s < best.s) best = { w, s }; }
  S[te].forEach(r => { const p = clip(M.predict(X(r))); preds[te].push({ r, p, blend: logistic(best.w * logit(clip(r.m)) + (1 - best.w) * logit(p)), margin: Z(X(r)).reduce((a, v, j) => a + v * mw[j], 0) }); });
}
const P = [...preds[0], ...preds[1]];

console.log('PART 2 · V2 against the market (training seasons, each scored by a model fit on the other)\n');
console.log('  against the closing spread (bet the side V2 favors when it disagrees by at least X points):');
for (const th of [0, 2, 4, 6, 8]) {
  let w = 0, n = 0;
  for (const { r, margin } of P) { if (r.spread == null || r.spread === '') continue; const edge = margin + +r.spread; if (Math.abs(edge) < th) continue;
    const ats = r.margin + +r.spread; if (ats === 0) continue; n++; if ((ats > 0) === (edge > 0)) w++; }
  console.log(`    disagree ≥ ${String(th).padStart(1)} pts: wins ${rate(w, n)}  ${w / n > BE ? '← above break-even' : ''}`);
}
const v2sd = Math.sqrt(P.filter(x => x.r.spread != null && x.r.spread !== '').reduce((a, { r, margin }) => a + (r.margin - margin) ** 2, 0) / P.length);
const mksd = Math.sqrt(P.filter(x => x.r.spread != null && x.r.spread !== '').reduce((a, { r }) => a + (r.margin + +r.spread) ** 2, 0) / P.length);
console.log(`  margin error (RMSE): V2 ${v2sd.toFixed(2)} pts vs closing spread ${mksd.toFixed(2)} pts\n`);

console.log('  moneyline, $1 flat at the real closing price when the forecast beats break-even by 2+ pts:');
const dec = a => { a = +a; return a > 0 ? 1 + a / 100 : 1 + 100 / -a; };
for (const [label, key] of [['V2 alone', 'p'], ['V2 blend (≈80% market)', 'blend']]) {
  let n = 0, units = 0, sq = 0;
  for (const x of P) { const d = x.r.ml.map(dec), p = x[key], e = [(1 - p) - 1 / d[0], p - 1 / d[1]], s = e[1] > e[0] ? 1 : 0; if (e[s] < 0.02) continue;
    const won = (s === 1) === (x.r.y === 1), ret = won ? d[s] - 1 : -1; n++; units += ret; sq += ret * ret; }
  const m = units / n, sd = Math.sqrt((sq - n * m * m) / (n - 1));
  console.log(`    ${label.padEnd(24)} ${n.toLocaleString()} bets · profit ${units >= 0 ? '+' : '−'}$${Math.abs(units).toFixed(0)} · ROI ${(m * 100).toFixed(1)}% ±${(196 * sd / Math.sqrt(n)).toFixed(1)}%`);
}
