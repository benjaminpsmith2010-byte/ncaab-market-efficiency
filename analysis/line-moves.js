// EXPLORATORY (Dec 21, 2026): when the moneyline moves a lot from open to close, does it move too far?
// The pattern was found by looking at games through Dec 10, 2026, so those games can't also test it.
// "New games" are live games from Dec 22, 2026 on. Market prices only: no V1 or V2 forecast is used.
// Plan and power: prereg/PREREGISTRATION.md, section 7. run: node analysis/line-moves.js
const { readCSV, logit, NOT_A_BOOK, implied } = require('./lib');
const CUT = 0.5;                       // log-odds
const START = '2026-12-22T05:00Z';     // midnight ET, Dec 22

// two-way Shin takes half the margin off each side
function fairHome(r, when) {
  const a = r[when + '_away_ml'], h = r[when + '_home_ml'];
  if (a == null || h == null) return null;
  const qa = implied(a), qh = implied(h), s = qa + qh;
  return s > 1 && s <= 1.25 ? qh - (s - 1) / 2 : null;
}
function games(rows) {
  const out = [];
  for (const r of rows) {
    if (r.home_win == null || NOT_A_BOOK.test(r.close_book || '')) continue;
    const o = fairHome(r, 'open'), c = fairHome(r, 'close'); if (o == null || c == null) continue;
    const move = logit(c) - logit(o), home = move > 0, p = home ? c : 1 - c;
    // from the side the line moved toward: result minus what the closing line implied
    out.push({ move, dp: c - o, res: r.home_win - c, gap: (home ? r.home_win : 1 - r.home_win) - p, v: p * (1 - p),
      underdog: (o >= 0.5) !== home, day: new Date(Date.parse(r.tipoff_utc.replace('Z', ':00Z')) - 5 * 36e5).toISOString().slice(0, 10) });
  }
  return out;
}
const big = g => g.filter(x => Math.abs(x.move) > CUT);
function report(name, g) {
  if (!g.length) return console.log(`${name.padEnd(30)} games=   0`);
  const sum = g.reduce((a, x) => a + x.gap, 0), se = Math.sqrt(g.reduce((a, x) => a + x.v, 0));
  console.log(`${name.padEnd(30)} games=${String(g.length).padStart(4)}  gap=${(100 * sum / g.length).toFixed(2).padStart(6)} pts  ±${(196 * se / g.length).toFixed(2)}  z=${(sum / se).toFixed(2)}`);
}
// share of the open-to-close move that the result takes back, every game (0 = none, -1 = all). errors clustered by day
function reversal(g) {
  const sxx = g.reduce((a, x) => a + x.dp * x.dp, 0), b = g.reduce((a, x) => a + x.dp * x.res, 0) / sxx, days = {};
  g.forEach(x => days[x.day] = (days[x.day] || 0) + x.dp * (x.res - b * x.dp));
  return { b, se: Math.sqrt(Object.values(days).reduce((a, s) => a + s * s, 0)) / sxx };
}
module.exports = { games, big, reversal, fairHome, START };

if (require.main === module) {
  const files = { '2023-24': 'history/ncaam-2024.csv', '2024-25': 'history/ncaam-2025.csv', '2025-26': 'history/ncaam-2026.csv', '2026-27 through Dec 10': 'backfill.csv' };
  let all = [];
  console.log(`Games where the pattern was found (moves over ${CUT} log-odds)`);
  for (const [s, f] of Object.entries(files)) { const g = games(readCSV(f)); report(s, big(g)); all = all.concat(g); }
  const B = big(all);
  report('All', B); report('  moved toward the underdog', B.filter(x => x.underdog)); report('  moved toward the favorite', B.filter(x => !x.underdog));
  console.log('\nOther cutoffs, same games');
  for (const c of [0.2, 0.3, 0.4, 0.6, 0.8]) report('  over ' + c, all.filter(x => Math.abs(x.move) > c));
  const v = reversal(all);
  console.log(`\nShare of the move reversed by the result, all ${all.length} games: ${v.b.toFixed(3)} (SE ${v.se.toFixed(3)}, clustered by day)`);
  const N = big(games(readCSV('forecast-log.csv').filter(r => r.league === 'ncaam' && r.tipoff_utc >= START)));
  console.log('\nNew games, from Dec 22, 2026');
  report('All', N); report('  moved toward the underdog', N.filter(x => x.underdog)); report('  moved toward the favorite', N.filter(x => !x.underdog));
}
