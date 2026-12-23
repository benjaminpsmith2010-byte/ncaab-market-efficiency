// robustness checks on the primary result (Tests A and B pooled). written Dec 22, 2026, before either was scored.
// they do not decide H1; the interval in primary.js does.
//   (1) the same gain with standard errors that let games sharing a team that season, or played the same day, be correlated
//   (2) the same gain inside each sportsbook with at least 500 pooled games
// run once, after primary.js: node analysis/primary-robust.js      plumbing check: --dry-run
const fs = require('fs'), path = require('path');
const { testB } = require('./test-b');
const { meat, bookOf, day } = require('./dependence');
const dry = process.argv.includes('--dry-run'), f = path.join(__dirname, '..', 'results', dry ? 'test-a-dry-games.json' : 'test-a-games.json');
if (!dry && new Date() < new Date('2027-04-08T00:00:00Z')) { console.log('refusing: Test B is not over yet (April 2027)'); process.exit(1); }
if (!fs.existsSync(f)) { console.log('run analysis/test-a.js first'); process.exit(1); }
const G = JSON.parse(fs.readFileSync(f, 'utf8')).concat(testB().map(r => ({ season: r.season, home_id: r.home_id, away_id: r.away_id, day: day(r.tipoff_utc), book: bookOf(r.close_book),
  d: (r.p_market_close_home - r.home_win) ** 2 - (r.p_v2_blend_close_home - r.home_win) ** 2 })));
const s = x => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(5);
function line(label, L) { const n = L.length, m = L.reduce((a, g) => a + g.d, 0) / n, M = meat(L, L.map(g => g.d - m)), ci = v => `[${s(m - 1.96 * Math.sqrt(v) / n)}, ${s(m + 1.96 * Math.sqrt(v) / n)}]`;
  console.log(`  ${label}: ${n} games, gain ${s(m)}, 95% CI ${ci(M.both)} (treating games as independent ${ci(M.plain)})`); }
console.log(dry ? 'DRY RUN (not a test)' : 'ROBUSTNESS · Tests A and B pooled. positive = blend better. intervals allow related games');
line('all games', G);
for (const b of [...new Set(G.map(g => g.book))].sort()) { const L = G.filter(g => g.book === b); if (L.length >= 500) line(b, L); }
