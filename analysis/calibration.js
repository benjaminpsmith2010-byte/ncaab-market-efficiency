// calibration table: group games by the closing market's probability and compare
// with how often the home team actually won. (descriptive only; a starting point
// for the favorite-longshot question)
// run: node analysis/calibration.js
const { ok, allGames, usableClose } = require('./lib.js');
const g = allGames().all.filter(r => r.home_win != null && ok(r.p_market_close_home) && usableClose(r));
console.log(`${g.length} games with a closing line and a result\n`);
console.log('market says   games   home won   avg market');
for (let lo = 0; lo < 1; lo += 0.1) {
  const b = g.filter(r => r.p_market_close_home >= lo && r.p_market_close_home < lo + 0.1);
  if (!b.length) continue;
  const won = b.reduce((a, r) => a + r.home_win, 0) / b.length, avg = b.reduce((a, r) => a + r.p_market_close_home, 0) / b.length;
  console.log(`${(lo * 100).toFixed(0).padStart(3)}-${((lo + 0.1) * 100).toFixed(0).padEnd(4)}%  ${String(b.length).padStart(6)}   ${(won * 100).toFixed(1).padStart(6)}%    ${(avg * 100).toFixed(1).padStart(6)}%`);
}
