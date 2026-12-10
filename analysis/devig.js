// does the heavy-favourite effect survive a better way of removing the bookmaker's margin (the "vig")?
// four standard methods, applied to the closing moneylines:
//   proportional  scale both implied probabilities down by the same factor (what Edge Desk uses)
//   additive      subtract half the margin from each side
//   power         raise both to the same power k so they add to 1 (takes more margin off longshots)
//   shin          Shin (1993): assumes some bettors have inside information; also takes more off longshots
// run: node analysis/devig.js
const { readCSV } = require('./lib');

const implied = a => { a = +a; return a > 0 ? 100 / (a + 100) : -a / (-a + 100); };
const solve = (f, lo, hi) => { for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; } return (lo + hi) / 2; };

const METHODS = {
  proportional: q => { const s = q[0] + q[1]; return q.map(x => x / s); },
  additive:     q => { const e = (q[0] + q[1] - 1) / 2; return q.map(x => x - e); },
  power:        q => { const k = solve(k => q[0] ** k + q[1] ** k - 1, 1, 10); return q.map(x => x ** k); },
  shin:         q => {
    const S = q[0] + q[1];
    const p = z => q.map(x => (Math.sqrt(z * z + 4 * (1 - z) * x * x / S) - z) / (2 * (1 - z)));
    const z = solve(z => p(z)[0] + p(z)[1] - 1, 0, 0.5);
    return p(z);
  },
};

const files = { '2023-24': 'history/ncaam-2024.csv', '2024-25': 'history/ncaam-2025.csv', '2025-26': 'history/ncaam-2026.csv', '2026-27 (so far)': 'backfill.csv' };
const games = [];
for (const [season, f] of Object.entries(files))
  for (const r of readCSV(f))
    if (r.close_away_ml != null && r.close_home_ml != null && r.home_win != null) {
      const q = [implied(r.close_away_ml), implied(r.close_home_ml)];
      if (q[0] + q[1] > 1 && q[0] + q[1] < 1.25) games.push({ season, q, home_win: r.home_win }); // skip broken lines
    }

const pct = x => (100 * x).toFixed(1) + '%';
function check(g, method, lo = 0.9, hi = 1) {
  const fav = g.map(x => { const p = METHODS[method](x.q)[1]; return p >= 0.5 ? [p, x.home_win] : [1 - p, 1 - x.home_win]; })
               .filter(([p]) => p >= lo && p < hi);
  const exp = fav.reduce((a, [p]) => a + p, 0) / fav.length, act = fav.reduce((a, [, w]) => a + w, 0) / fav.length;
  const se = Math.sqrt(fav.reduce((a, [p]) => a + p * (1 - p), 0)) / fav.length;
  return { n: fav.length, exp, act, z: (act - exp) / se };
}
function brier(g, method) { return g.reduce((a, x) => a + (METHODS[method](x.q)[1] - x.home_win) ** 2, 0) / g.length; }

console.log(`${games.length} games with closing moneylines\n`);
console.log('Heavy favourites (90%+ by each method), all seasons:');
for (const m of Object.keys(METHODS)) { const c = check(games, m);
  console.log(`  ${m.padEnd(13)} n=${String(c.n).padStart(4)}  expected ${pct(c.exp)}  won ${pct(c.act)}  gap ${(100 * (c.act - c.exp)).toFixed(1)} pts  z=${c.z.toFixed(2)}  | Brier ${brier(games, m).toFixed(5)}`); }

console.log('\nBy season (shin / power):');
for (const s of Object.keys(files)) { const g = games.filter(x => x.season === s);
  const a = check(g, 'shin'), b = check(g, 'power');
  console.log(`  ${s.padEnd(17)} shin: ${pct(a.exp)} -> ${pct(a.act)} (z=${a.z.toFixed(2)})   power: ${pct(b.exp)} -> ${pct(b.act)} (z=${b.z.toFixed(2)})`); }

console.log('\nCalibration by favourite probability, shin method, all seasons:');
for (const [lo, hi] of [[0.5, 0.6], [0.6, 0.7], [0.7, 0.8], [0.8, 0.9], [0.9, 0.95], [0.95, 1]]) { const c = check(games, 'shin', lo, hi);
  console.log(`  ${pct(lo)}-${pct(hi)}  n=${String(c.n).padStart(5)}  expected ${pct(c.exp)}  won ${pct(c.act)}  z=${c.z.toFixed(2)}`); }
