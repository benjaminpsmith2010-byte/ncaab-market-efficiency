// Tests B and C (pre-registered): live games from Jan 25, 2027 through the 2027-28 season (Test C added Dec 20, 2026). written Dec 20, 2026, before any test game. start date moved from Feb 15 on Dec 24, 2026, before any of those games.
// reads data/forecast-log.csv (copy it from Edge Desk: data/forecast-log.csv).
// H1: blend (0.80 closing market + 0.20 V2, log-odds) has a lower Brier score than the closing market.
// games before Jan 25 are the pilot and are reported separately, never pooled into the test.
//
// run: node analysis/test-b.js

const { readCSV, brier } = require('./lib');
const START = '2027-01-25';
// same exclusions as training: implied probabilities must sum to more than 100% and at most 125%
const implied = a => { a = +a; return a > 0 ? 100 / (a + 100) : -a / (-a + 100); };
const okLine = r => { const s = implied(r.close_away_ml) + implied(r.close_home_ml); return s > 1 && s <= 1.25; };
const rows = readCSV('forecast-log.csv').filter(r => r.league === 'ncaam' && r.home_win != null
  && r.p_v2_home != null && r.p_market_close_home != null && r.p_v2_blend_close_home != null
  && !/accuscore|numberfire|live odds/i.test(r.close_book || '') && okLine(r));

function test(label, R) {
  if (R.length < 2) { console.log(`${label}: ${R.length} games, nothing to test yet`); return; }
  const y = R.map(r => r.home_win), m = R.map(r => r.p_market_close_home), b = R.map(r => r.p_v2_blend_close_home), v = R.map(r => r.p_v2_home);
  const d = y.map((yi, i) => (m[i] - yi) ** 2 - (b[i] - yi) ** 2);   // positive = blend better
  const mean = d.reduce((a, x) => a + x, 0) / d.length, sd = Math.sqrt(d.reduce((a, x) => a + (x - mean) ** 2, 0) / (d.length - 1));
  const h = 1.96 * sd / Math.sqrt(d.length), z = mean / (sd / Math.sqrt(d.length));
  const f = x => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(5);
  console.log(`${label}: ${R.length} games`);
  console.log(`  Brier  market ${brier(m, y).toFixed(4)} · V2 ${brier(v, y).toFixed(4)} · blend ${brier(b, y).toFixed(4)}`);
  console.log(`  gain from blending (market − blend) ${f(mean)}, 95% CI [${f(mean - h)}, ${f(mean + h)}], z = ${z.toFixed(2)}`);
  console.log('  ' + (mean - h > 0 ? 'blend beats the market (H1 supported)' : mean + h < 0 ? 'blend is worse than the market' : 'cannot tell apart (inconclusive)'));
}
if (require.main === module) {
  test('pilot (before Jan 25, not part of the test)', rows.filter(r => r.tipoff_utc < START));
  test('TEST B (Jan 25, 2027 to the end of the 2026-27 season)', rows.filter(r => r.tipoff_utc >= START && r.tipoff_utc < '2027-07-01'));
  test('TEST C (all of 2027-28)', rows.filter(r => r.tipoff_utc >= '2027-07-01' && r.tipoff_utc < '2028-07-01'));
  test('B + C pooled', rows.filter(r => r.tipoff_utc >= START && r.tipoff_utc < '2028-07-01'));
}
module.exports = { testB: () => rows.filter(r => r.tipoff_utc >= START && r.tipoff_utc < '2027-07-01') };
