// PRIMARY RESULT (pre-registered): Tests A and B pooled. written Dec 21, 2026, before either was scored.
// run once, after the 2027 NCAA tournament and after test-a.js: node analysis/primary.js
// check the plumbing: node analysis/primary.js --dry-run   (uses the 2024-25 dry run in place of Test A)
const fs = require('fs'), path = require('path');
const { testB } = require('./test-b');

// each part = { n, sum, sumsq } of the per-game gain (market squared error minus blend squared error)
const tally = d => ({ n: d.length, sum: d.reduce((a, x) => a + x, 0), sumsq: d.reduce((a, x) => a + x * x, 0) });
function pool(parts) {
  const n = parts.reduce((a, p) => a + p.n, 0), mean = parts.reduce((a, p) => a + p.sum, 0) / n;
  const sd = Math.sqrt((parts.reduce((a, p) => a + p.sumsq, 0) - n * mean * mean) / (n - 1)), h = 1.96 * sd / Math.sqrt(n);
  return { n, mean, sd, lo: mean - h, hi: mean + h };
}
module.exports = { tally, pool };

if (require.main === module) {
  const dry = process.argv.includes('--dry-run'), f = path.join(__dirname, '..', 'results', dry ? 'test-a-dry.json' : 'test-a.json');
  if (!dry && new Date() < new Date('2027-04-08T00:00:00Z')) { console.log('refusing: Test B is not over yet (April 2027)'); process.exit(1); }
  if (!fs.existsSync(f)) { console.log('run analysis/test-a.js first'); process.exit(1); }
  const A = JSON.parse(fs.readFileSync(f, 'utf8'));
  const B = tally(testB().map(r => (r.p_market_close_home - r.home_win) ** 2 - (r.p_v2_blend_close_home - r.home_win) ** 2));
  const r = pool([A, B]), s = x => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(5);
  console.log(`${dry ? 'DRY RUN (not a test)' : 'PRIMARY RESULT · Tests A and B pooled'}: ${r.n} games (${A.n} + ${B.n})`);
  console.log(`  gain from blending (market − blend) ${s(r.mean)}, 95% CI [${s(r.lo)}, ${s(r.hi)}]`);
  console.log('  ' + (r.lo > 0 ? 'blend beats the market (H1 supported)' : r.hi < 0 ? 'blend is worse than the market' : 'cannot tell apart (inconclusive)'));
}
