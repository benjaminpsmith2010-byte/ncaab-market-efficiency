// quick checks on the shared code. run: node test/analysis.test.js
const assert = require('assert'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const { implied, usableClose, blend, brier, readCSV } = require('../analysis/lib');
const { games, big, reversal, fairHome } = require('../analysis/line-moves');
const near = (a, b, e = 1e-9) => assert(Math.abs(a - b) < e, `${a} vs ${b}`);
near(implied('+150'), 0.4); near(implied(-150), 0.6); near(implied('+100'), 0.5);
const r = o => Object.assign({ close_away_ml: '+130', close_home_ml: '-150', close_book: 'DraftKings' }, o);
assert(usableClose(r())); assert(!usableClose(r({ close_home_ml: null }))); assert(!usableClose(r({ close_book: 'Draft Kings - Live Odds' })));
assert(!usableClose(r({ close_away_ml: '+150' })));                               // sums to exactly 100%
assert(!usableClose(r({ close_away_ml: '-200', close_home_ml: '-200' })));        // over 125%
near(blend(0.7, 0.7, 0.8), 0.7); near(brier([1, 0.5], [1, 0]), 0.125);
near(fairHome(r(), 'close'), 0.6 - (0.6 + 100 / 230 - 1) / 2);
const g = games([{ home_win: 1, open_home_ml: '-200', open_away_ml: '+170', close_home_ml: '+100', close_away_ml: '-120', tipoff_utc: '2027-01-02T00:00Z' }]);
assert(big(g).length === 1 && g[0].underdog && g[0].gap < -0.5); assert.strictEqual(g[0].day, '2027-01-01');
near(reversal([{ dp: 0.1, res: -0.05, day: 'a' }, { dp: -0.2, res: 0.1, day: 'b' }]).b, -0.5);
// pooling two parts gives the same answer as one list
const { tally, pool } = require('../analysis/primary'), xs = [0.1, -0.2, 0.05, 0.3, -0.1], whole = pool([tally(xs)]), halves = pool([tally(xs.slice(0, 2)), tally(xs.slice(2))]);
near(whole.mean, 0.03); near(whole.sd, Math.sqrt(0.1525 - 5 * 0.03 ** 2) / 2); near(whole.lo, halves.lo); near(whole.hi, halves.hi);
// secondary tests: the three margin methods agree with the script that made the published numbers, and spreads grade correctly
const S = require('../analysis/secondary'), q0 = [implied('+130'), implied('-150')], tot = q0[0] + q0[1];
near(S.METHODS.proportional(q0), q0[1] / tot); near(S.METHODS.shin(q0), fairHome(r(), 'close'));
near(S.METHODS.power(q0) + S.METHODS.power([q0[1], q0[0]]), 1, 1e-6);
assert.strictEqual(S.cover(8, -5, 10), 1); assert.strictEqual(S.cover(8, -5, 3), 0); assert.strictEqual(S.cover(2, -5, 3), 1); assert.strictEqual(S.cover(8, -5, 5), null);
// V2 is frozen: this is the file from Dec 20, 2026
assert.strictEqual(crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, '../model/v2.json'))).digest('hex'),
  '884e9b6bfd15d1f28d29948aa421d6ebe5f9a678cb7cc5263981a230af97f136');
// every season's file: no repeated games, scores agree with the winner
for (const f of ['history/ncaam-2024.csv', 'history/ncaam-2025.csv', 'history/ncaam-2026.csv', 'backfill.csv', 'forecast-log.csv']) {
  const x = readCSV(f); assert.strictEqual(new Set(x.map(y => y.game_id)).size, x.length, f);
  for (const y of x) if (y.home_win != null) assert.strictEqual(y.home_win, y.home_score > y.away_score ? 1 : 0, f + ' ' + y.game_id);
}
console.log('all checks passed');
