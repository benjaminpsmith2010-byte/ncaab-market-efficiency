// sub-question 3 robustness (added Dec 20, 2026, before the pre-registration freeze). exploratory on
// the seasons already seen; pre-registered as confirmatory on Test B + C games.
//   (a) the SAME games under every method: favorites the proportional method puts at 90%+
//   (b) a method-free test that uses every game: logistic regression of the favorite winning on
//       logit(p_favorite). slope > 1 = favorites underpriced (favorite-longshot bias); slope = 1 = calibrated
// run: node analysis/rq2-robust.js
const { readCSV, logit } = require('./lib');
const NOT_A_BOOK = /accuscore|numberfire|live odds/i;
const implied = a => { a = +a; return a > 0 ? 100 / (a + 100) : -a / (-a + 100); };
const solve = (f, lo, hi) => { for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; } return (lo + hi) / 2; };
const M = {
  proportional: q => { const s = q[0] + q[1]; return q.map(x => x / s); },
  power: q => { const k = solve(k => q[0] ** k + q[1] ** k - 1, 1, 10); return q.map(x => x ** k); },
  shin: q => { const S = q[0] + q[1], p = z => q.map(x => (Math.sqrt(z * z + 4 * (1 - z) * x * x / S) - z) / (2 * (1 - z)));
    return p(solve(z => p(z)[0] + p(z)[1] - 1, 0, 0.5)); },
};
const files = ['history/ncaam-2024.csv', 'history/ncaam-2025.csv', 'history/ncaam-2026.csv', 'backfill.csv'];
const G = [];
for (const f of files) for (const r of readCSV(f)) {
  if (r.close_away_ml == null || r.close_home_ml == null || r.home_win == null || NOT_A_BOOK.test(r.close_book || '')) continue;
  const q = [implied(r.close_away_ml), implied(r.close_home_ml)]; if (!(q[0] + q[1] > 1 && q[0] + q[1] <= 1.25)) continue;
  const hp = M.proportional(q)[1], favHome = hp >= 0.5;
  G.push({ q, favHome, won: favHome ? r.home_win : 1 - r.home_win });
}
const fp = (g, m) => { const p = M[m](g.q)[1]; return g.favHome ? p : 1 - p; };
console.log(`${G.length} games\n(a) same games for every method: proportional favorite at 90%+`);
const S = G.filter(g => fp(g, 'proportional') >= 0.9);
for (const m of Object.keys(M)) {
  const e = S.reduce((a, g) => a + fp(g, m), 0) / S.length, w = S.reduce((a, g) => a + g.won, 0) / S.length;
  const se = Math.sqrt(S.reduce((a, g) => a + fp(g, m) * (1 - fp(g, m)), 0)) / S.length;
  console.log(`  ${m.padEnd(13)} n=${S.length} implied ${(100 * e).toFixed(1)}% won ${(100 * w).toFixed(1)}% gap ${(100 * (w - e)).toFixed(1)} pts z=${((w - e) / se).toFixed(2)}`);
}
console.log('(b) calibration slope, all games: P(favorite wins) = logistic(a + b * logit(p_fav))');
for (const m of Object.keys(M)) {
  const x = G.map(g => logit(Math.min(0.999, fp(g, m)))), y = G.map(g => g.won);
  let a = 0, b = 1;   // Newton-Raphson
  for (let it = 0; it < 50; it++) {
    let ga = 0, gb = 0, haa = 0, hab = 0, hbb = 0;
    x.forEach((xi, i) => { const p = 1 / (1 + Math.exp(-(a + b * xi))), w = p * (1 - p); ga += y[i] - p; gb += (y[i] - p) * xi; haa += w; hab += w * xi; hbb += w * xi * xi; });
    const det = haa * hbb - hab * hab; a += (hbb * ga - hab * gb) / det; b += (haa * gb - hab * ga) / det;
    if (it === 49) { const seB = Math.sqrt(haa / det), seA = Math.sqrt(hbb / det);
      console.log(`  ${m.padEnd(13)} slope b = ${b.toFixed(3)} (SE ${seB.toFixed(3)}, z for b=1: ${((b - 1) / seB).toFixed(2)})   intercept a = ${a.toFixed(3)} (SE ${seA.toFixed(3)})`); }
  }
}
