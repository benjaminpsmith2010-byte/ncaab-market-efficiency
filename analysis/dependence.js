// robustness checks on seasons already seen (exploratory). never scores V2 on the 2025-26 holdout.
//   (1) do related games make the intervals too narrow? standard errors that allow any two games
//       sharing a team in the same season, or played on the same day, to be correlated
//   (2) do the results hold inside one sportsbook?
// run: node analysis/dependence.js
const { readCSV, logit, logistic, usableClose, implied, allGames } = require('./lib');
const { load, walk, fitLR, clip, FEATS } = require('./v2-rich');

const day = t => new Date(Date.parse(t.replace(/Z$/, ':00Z')) - 5 * 3600e3).toISOString().slice(0, 10);
const bookOf = b => (b || '').replace(/\s/g, '').replace(/Sportsbook$/i, '');   // "Draft Kings" = "DraftKings"
// sum of s_i*s_j over all pairs that share a team-season or a day (each pair once, own terms included)
function meat(G, s) {
  const sumsq = keyf => { const m = new Map(); G.forEach((g, i) => { for (const k of [].concat(keyf(g))) m.set(k, (m.get(k) || 0) + s[i]); }); return [...m.values()].reduce((a, x) => a + x * x, 0); };
  const H = g => g.season + '|' + g.home_id, A = g => g.season + '|' + g.away_id, pair = g => [H(g), A(g)].sort().join('~'), D = g => g.day;
  const team = sumsq(g => [H(g), A(g)]) - sumsq(pair);
  const both = sumsq(g => [H(g) + D(g), A(g) + D(g)]) - sumsq(g => pair(g) + D(g));
  return { plain: s.reduce((a, x) => a + x * x, 0), team, day: sumsq(D), both: team + sumsq(D) - both };
}
function meanTest(label, G, d, k = 5, unit = 1) {
  const n = d.length, m = d.reduce((a, x) => a + x, 0) / n, M = meat(G, d.map(x => x - m)), se = v => Math.sqrt(v) / n;
  const f = x => (x >= 0 ? '+' : '−') + Math.abs(x * unit).toFixed(k);
  console.log(`  ${label}: n=${n}, mean ${f(m)}`);
  for (const [name, v] of [['independent games', M.plain], ['sharing a team', M.team], ['same day', M.day], ['team or day', M.both]])
    console.log(`     ${name.padEnd(18)} 95% CI [${f(m - 1.96 * se(v))}, ${f(m + 1.96 * se(v))}]  z=${(m / se(v)).toFixed(2)}  (SE x${(Math.sqrt(v / M.plain)).toFixed(2)})`);
}
const solve = (f, lo, hi) => { for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; } return (lo + hi) / 2; };
const DEVIG = {
  proportional: q => q.map(x => x / (q[0] + q[1])),
  shin: q => { const e = (q[0] + q[1] - 1) / 2; return [q[0] - e, q[1] - e]; },   // two-way Shin = equal amount off each side
  power: q => { const k = solve(k => q[0] ** k + q[1] ** k - 1, 1, 10); return q.map(x => x ** k); },
};
function slope(G, m, robust) {
  const X = G.map(g => { const p = DEVIG[m](g.q)[1]; return logit(Math.min(0.999, Math.max(p, 1 - p))); });
  const Y = G.map(g => (DEVIG[m](g.q)[1] >= 0.5 ? g.home_win : 1 - g.home_win));
  let a = 0, b = 1, h;
  for (let it = 0; it < 40; it++) { let ga = 0, gb = 0, aa = 0, ab = 0, bb = 0;
    X.forEach((x, i) => { const p = logistic(a + b * x), w = p * (1 - p); ga += Y[i] - p; gb += (Y[i] - p) * x; aa += w; ab += w * x; bb += w * x * x; });
    const D = aa * bb - ab * ab; a += (bb * ga - ab * gb) / D; b += (aa * gb - ab * ga) / D; h = { aa, ab, D }; }
  const infl = X.map((x, i) => (h.aa * x - h.ab) / h.D * (Y[i] - logistic(a + b * x)));   // each game's influence on b
  const M = meat(G, infl); return { b, plain: Math.sqrt(M.plain), both: Math.sqrt(M.both) };
}

module.exports = { meat, bookOf, day };
if (require.main !== module) return;

const past = ['ncaam-2024', 'ncaam-2025', 'ncaam-2026'].flatMap(n => readCSV(`history/${n}.csv`));
const G = past.concat(allGames().all).filter(r => r.league === 'ncaam' && r.home_win != null && usableClose(r) && r.p_market_close_home != null)
  .map(r => ({ ...r, day: day(r.tipoff_utc), book: bookOf(r.close_book), q: [implied(r.close_away_ml), implied(r.close_home_ml)] }));
const err = (p, r) => (p - r.home_win) ** 2;

console.log(`(1) RELATED GAMES · ${G.length} games\n\nV1 blend minus market, Brier (positive = blend worse)`);
const V1 = G.filter(r => r.p_blend_close_home != null);
meanTest('all seasons', V1, V1.map(r => err(r.p_blend_close_home, r) - err(r.p_market_close_home, r)));
console.log('\nopening minus closing line, Brier (positive = closing better)');
const OC = G.filter(r => r.p_market_open_home != null);
meanTest('all seasons', OC, OC.map(r => err(r.p_market_open_home, r) - err(r.p_market_close_home, r)));

const id = new Map(past.map(r => [String(r.game_id), r]));
const rows = walk(['ncaam-2024', 'ncaam-2025'].map(load)).filter(r => r.m != null), S = [0, 1].map(k => rows.filter(r => r.si === k));
const X = r => [1, ...FEATS.map(k => r.f[k])], T = [], W = [0.75, 0.80];   // cross-season weights from v2-site.js
for (const te of [0, 1]) { const M = fitLR(S[1 - te].map(X), S[1 - te].map(r => r.y));
  for (const r of S[te]) { const g = id.get(String(r.game_id)); T.push({ ...g, day: day(g.tipoff_utc), d: (logistic(W[te] * logit(clip(r.m)) + (1 - W[te]) * logit(clip(M.predict(X(r))))) - r.y) ** 2 - (r.m - r.y) ** 2 }); } }
console.log('\nV2 blend minus market, Brier, training seasons (negative = blend better)');
meanTest('2023-24 and 2024-25', T, T.map(r => r.d));

console.log('\n90%+ favorites, actual minus implied win rate (points)');
for (const m of Object.keys(DEVIG)) { const F = G.map(g => ({ g, p: DEVIG[m](g.q)[1] })).filter(x => Math.max(x.p, 1 - x.p) >= 0.9);
  meanTest(m, F.map(x => x.g), F.map(x => (x.p >= 0.5 ? x.g.home_win : 1 - x.g.home_win) - Math.max(x.p, 1 - x.p)), 2, 100); }
console.log('\ncalibration slope (1 = honest prices)');
for (const m of Object.keys(DEVIG)) { const r = slope(G, m); console.log(`  ${m.padEnd(13)} ${r.b.toFixed(3)}  z against 1: independent ${((r.b - 1) / r.plain).toFixed(2)}, team or day ${((r.b - 1) / r.both).toFixed(2)}`); }

console.log('\n(2) ONE SPORTSBOOK AT A TIME');
const books = [...new Set(G.map(g => g.book))].map(b => [b, G.filter(g => g.book === b)]).filter(x => x[1].length > 1000).sort((a, b) => b[1].length - a[1].length);
for (const [b, L] of books) {
  const v = L.filter(r => r.p_blend_close_home != null), d = v.map(r => err(r.p_blend_close_home, r) - err(r.p_market_close_home, r)), o = L.filter(r => r.p_market_open_home != null), e = o.map(r => err(r.p_market_open_home, r) - err(r.p_market_close_home, r));
  const ci = (g, x) => { const n = x.length, m = x.reduce((a, y) => a + y, 0) / n, h = 1.96 * Math.sqrt(meat(g, x.map(y => y - m)).both) / n; return `${m.toFixed(5)} [${(m - h).toFixed(5)}, ${(m + h).toFixed(5)}]`; };
  console.log(`  ${b} · ${L.length} games · ${[...new Set(L.map(r => r.season))].join(', ')}`);
  console.log(`     V1 blend − market ${ci(v, d)} · open − close ${ci(o, e)}`);
  const t = T.filter(r => bookOf(r.close_book) === b); if (t.length > 500) console.log(`     V2 blend − market (training, ${t.length}) ${ci(t, t.map(r => r.d))}`);
  console.log('     slopes ' + Object.keys(DEVIG).map(m => { const r = slope(L, m); return `${m} ${r.b.toFixed(2)} (z ${((r.b - 1) / r.both).toFixed(1)})`; }).join(' · '));
}
