// main test: does adding my model to the market's price lower forecast error?
// run: node analysis/score.js [since yyyy-mm-dd]
// each test uses only games with both forecasts and a final score, so all
// forecasts are graded on the same games.
const { blend, brier, logloss, ok, allGames, usableClose } = require('./lib.js');
const W = 0.70; // market weight in the blend (fixed in advance)

function evaluate(rows, mkt, mdl, since) {
  const g = rows.filter(r => r.home_win != null && usableClose(r) && ok(r[mkt]) && ok(r[mdl]) && (!since || r.tipoff_utc >= since));
  const out = { n: g.length };
  if (g.length < 2) return out;
  const ys = g.map(r => r.home_win), pm = g.map(r => r[mkt]), pd = g.map(r => r[mdl]);
  const bl = w => pm.map((p, i) => blend(p, pd[i], w));
  const pb = bl(W);
  Object.assign(out, { market: brier(pm, ys), model: brier(pd, ys), blend: brier(pb, ys),
    llMarket: logloss(pm, ys), llModel: logloss(pd, ys), llBlend: logloss(pb, ys) });
  let best = { w: 1, b: out.market };
  for (let w = 0; w <= 1.0001; w += 0.05) { const b = brier(bl(w), ys); if (b < best.b) best = { w: +w.toFixed(2), b }; }
  out.bestW = best.w;
  // paired test: per-game squared error of market minus blend
  const d = ys.map((y, i) => (pm[i] - y) ** 2 - (pb[i] - y) ** 2);
  const m = d.reduce((a, b) => a + b, 0) / d.length;
  const sd = Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / (d.length - 1));
  Object.assign(out, { gain: m, se: sd / Math.sqrt(d.length), lo: m - 1.96 * sd / Math.sqrt(d.length), hi: m + 1.96 * sd / Math.sqrt(d.length) });
  out.t = out.se > 0 ? m / out.se : 0;
  return out;
}

function report(name, s) {
  const f = x => x.toFixed(4);
  console.log(`\n${name}: ${s.n} games`);
  if (s.n < 2) return console.log('  not enough games yet');
  console.log(`  Brier     market ${f(s.market)}   model ${f(s.model)}   blend ${f(s.blend)}`);
  console.log(`  log loss  market ${f(s.llMarket)}   model ${f(s.llModel)}   blend ${f(s.llBlend)}`);
  console.log(`  gain from blending (market error − blend error, negative = blend worse): ${f(s.gain)} (95% CI ${f(s.lo)} to ${f(s.hi)}, t = ${s.t.toFixed(2)})`);
  console.log(`  best market weight in hindsight: ${s.bestW}`);
}

if (require.main === module) {
  const since = process.argv[2];
  const { back, live, all } = allGames();
  report('LIVE (saved before tipoff), closing market', evaluate(live, 'p_market_close_home', 'p_model_home', since));
  report('BACKFILL (rebuilt after the fact), closing market', evaluate(back, 'p_market_close_home', 'p_model_home', since));
  report('ALL GAMES, closing market', evaluate(all, 'p_market_close_home', 'p_model_home', since));
}
module.exports = { evaluate };
