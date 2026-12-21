// past seasons (2023-24 to 2025-26) plus this season's backfill: market vs model, and the
// heavy-favourite check (do 90%+ favourites win more often than the de-vigged closing line says?)
// run: node analysis/history.js
const { readCSV, brier, ok, usableClose } = require('./lib');
const files = ['history/ncaam-2024.csv', 'history/ncaam-2025.csv', 'history/ncaam-2026.csv', 'backfill.csv'];
const pct = x => (100 * x).toFixed(1) + '%';
let all = [];
for (const f of files) {
  const g = readCSV(f).filter(r => ok(r.p_market_close_home) && ok(r.p_model_home) && r.home_win != null && usableClose(r));
  all = all.concat(g);
  report(f, g);
}
report('ALL SEASONS', all);

function report(name, g) {
  const y = g.map(r => r.home_win), m = g.map(r => r.p_market_close_home), d = g.map(r => r.p_model_home);
  // heavy favourites, from the favourite's side
  const fav = g.map(r => r.p_market_close_home >= 0.5 ? [r.p_market_close_home, r.home_win] : [1 - r.p_market_close_home, 1 - r.home_win])
               .filter(([p]) => p >= 0.9);
  const exp = fav.reduce((a, [p]) => a + p, 0) / fav.length, act = fav.reduce((a, [, w]) => a + w, 0) / fav.length;
  const se = Math.sqrt(exp * (1 - exp) / fav.length);
  console.log(`${name.padEnd(22)} games=${g.length}  Brier market=${brier(m, y).toFixed(4)} model=${brier(d, y).toFixed(4)}  `
    + `90%+ favourites: n=${fav.length} expected ${pct(exp)} won ${pct(act)} (z=${((act - exp) / se).toFixed(2)})`);
}
