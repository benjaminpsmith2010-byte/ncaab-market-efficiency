// which finished games have no closing moneyline, and does that matter for the live tests?
// looks only at whether a line exists, never at a forecast. run: node analysis/coverage.js
const { readCSV } = require('./lib');
const files = { '2023-24': 'history/ncaam-2024.csv', '2024-25': 'history/ncaam-2025.csv', '2025-26': 'history/ncaam-2026.csv' };
const none = r => r.close_away_ml == null || r.close_home_ml == null;
const seasons = Object.entries(files).map(([s, f]) => [s, readCSV(f).filter(r => r.home_win != null)]);
const n = new Map(); for (const r of seasons[2][1]) for (const id of [r.home_id, r.away_id]) n.set(String(id), (n.get(String(id)) || 0) + 1);
const d1 = r => [r.home_id, r.away_id].every(id => (n.get(String(id)) || 0) >= 20);   // 20+ games in 2025-26
console.log('Share of games with no closing moneyline');
console.log('season    Nov     Dec     Jan 1-24       Jan 25 on');
for (const [s, g] of seasons) {
  const part = f => { const x = g.filter(r => f(r.tipoff_utc.slice(5, 10))); return `${(100 * x.filter(none).length / x.length).toFixed(1)}%`.padEnd(8); };
  console.log(s.padEnd(10) + part(d => d[0] === '1' && d < '12') + part(d => d >= '12') + part(d => d < '01-25').padEnd(15) + part(d => d >= '01-25' && d < '07'));
}
const live = readCSV('forecast-log.csv').filter(r => r.home_win != null), m = live.filter(none), sp = m.filter(d1).map(r => Math.abs(r.close_home_spread));
console.log(`\nLive log: ${m.length} of ${live.length} finished games have no closing moneyline`);
console.log(`  against a non-Division I opponent: ${m.filter(r => !d1(r)).length}`);
console.log(`  both Division I: ${sp.length}, smallest spread ${sp.length ? Math.min(...sp) : '-'}`);
