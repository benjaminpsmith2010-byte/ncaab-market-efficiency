// SECONDARY TESTS on Test B games (pre-registration section 7). written Dec 21, 2026, before any Test B game.
// run once with analysis/primary.js, after the 2027 final: node analysis/secondary.js
// check the plumbing on the pilot games (Dec 20 to Jan 24, never part of a test): node analysis/secondary.js --pilot
const fs = require('fs'), path = require('path');
const { readCSV, logit, blend, brier, ok, implied, usableClose, NOT_A_BOOK } = require('./lib');
const START = '2027-01-25', END = '2027-07-01', pilot = process.argv.includes('--pilot');
const W = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'model', 'v2.json'), 'utf8')).blend_market_weight;

const mean = x => x.reduce((a, b) => a + b, 0) / x.length;
const ci = d => { const m = mean(d), h = 1.96 * Math.sqrt(d.reduce((a, x) => a + (x - m) ** 2, 0) / (d.length - 1) / d.length); return [m, m - h, m + h]; };
const solve = (f, lo, hi) => { for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; } return (lo + hi) / 2; };
// home win chance from [away, home] implied probabilities
const METHODS = {
  proportional: q => q[1] / (q[0] + q[1]),
  shin: q => q[1] - (q[0] + q[1] - 1) / 2,                                  // two-way Shin = half the margin off each side
  power: q => q[1] ** solve(k => q[0] ** k + q[1] ** k - 1, 1, 10),
};
const favorite = (p, w) => p >= 0.5 ? [p, w] : [1 - p, 1 - w];
function slope(fav) {   // logistic regression of the favorite winning on logit(implied chance)
  let a = 0, b = 1, det = 1, haa = 0;
  for (let it = 0; it < 50; it++) {
    let ga = 0, gb = 0, hab = 0, hbb = 0; haa = 0;
    for (const [p, w] of fav) { const x = logit(Math.min(0.999, p)), e = 1 / (1 + Math.exp(-(a + b * x))), v = e * (1 - e); ga += w - e; gb += (w - e) * x; haa += v; hab += v * x; hbb += v * x * x; }
    det = haa * hbb - hab * hab; a += (hbb * ga - hab * gb) / det; b += (haa * gb - hab * ga) / det;
  }
  return [b, Math.sqrt(haa / det)];
}
// did V2's side cover the closing spread? null = push or no pick
function cover(margin, spread, result) { const edge = margin + spread, out = result + spread; return !edge || !out ? null : (edge > 0) === (out > 0) ? 1 : 0; }
module.exports = { METHODS, slope, cover };
if (require.main !== module) return;
if (!pilot && new Date() < new Date('2027-04-08T00:00:00Z')) { console.log('refusing: Test B is not over yet (April 2027)'); process.exit(1); }

const rows = readCSV('forecast-log.csv').filter(r => r.league === 'ncaam' && r.home_win != null && usableClose(r)
  && (pilot ? r.tipoff_utc < START && r.p_v2_home != null : r.tipoff_utc >= START && r.tipoff_utc < END));
const s = (x, k = 4) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(k), pc = x => (100 * x).toFixed(1);
console.log(`${pilot ? 'PILOT (not a test)' : 'SECONDARY TESTS · Test B'}: ${rows.length} games with a usable closing line`);
const q = r => [implied(r.close_away_ml), implied(r.close_home_ml)];

console.log('\nRQ2 · favorites at 90%+, by method');
const heavy = rows.filter(r => { const p = METHODS.proportional(q(r)); return Math.max(p, 1 - p) >= 0.9; });
for (const [name, f] of Object.entries(METHODS)) {
  const line = (label, F) => { if (F.length < 2) return console.log(`  ${name.padEnd(13)}${label.padEnd(12)} n=${F.length}`);
    const e = mean(F.map(x => x[0])), w = mean(F.map(x => x[1])), se = Math.sqrt(F.reduce((a, [p]) => a + p * (1 - p), 0)) / F.length;
    console.log(`  ${name.padEnd(13)}${label.padEnd(12)} n=${F.length}  implied ${pc(e)}%  won ${pc(w)}%  gap ${s(100 * (w - e), 1)} pts  z=${((w - e) / se).toFixed(2)}`); };
  line('own 90%+', rows.map(r => favorite(f(q(r)), r.home_win)).filter(([p]) => p >= 0.9)); line('same games', heavy.map(r => favorite(f(q(r)), r.home_win)));
}
if (rows.length >= 200) { console.log('\nRQ2 · calibration slope, every game (above 1 = favorites underpriced)');
  for (const [name, f] of Object.entries(METHODS)) { const [b, se] = slope(rows.map(r => favorite(f(q(r)), r.home_win))); console.log(`  ${name.padEnd(13)} ${b.toFixed(3)}  95% CI [${(b - 1.96 * se).toFixed(3)}, ${(b + 1.96 * se).toFixed(3)}]`); } }

console.log('\nRQ3 · opening vs closing line');
const o = rows.filter(r => { if (r.open_away_ml == null || r.open_home_ml == null) return false; const t = implied(r.open_away_ml) + implied(r.open_home_ml); return t > 1 && t <= 1.25 && ok(r.p_v2_home); });
if (o.length > 1) {
  const y = o.map(r => r.home_win), po = o.map(r => METHODS.shin([implied(r.open_away_ml), implied(r.open_home_ml)])), pcl = o.map(r => METHODS.shin(q(r))), pb = o.map((r, i) => blend(po[i], r.p_v2_home, W));
  const gain = (a, b) => ci(y.map((v, i) => (a[i] - v) ** 2 - (b[i] - v) ** 2)), show = (l, [m, lo, hi]) => console.log(`  ${l.padEnd(34)} ${s(m)}  95% CI [${s(lo)}, ${s(hi)}]`);
  console.log(`  ${o.length} games. Brier: open ${brier(po, y).toFixed(4)}, close ${brier(pcl, y).toFixed(4)}, open + V2 ${brier(pb, y).toFixed(4)}`);
  show('closing better than opening by', gain(po, pcl)); show('open + V2 better than opening by', gain(po, pb));
}

console.log('\nSpread · V2\'s side');
const c = rows.filter(r => r.margin_v2_home != null && r.close_home_spread != null).map(r => cover(r.margin_v2_home, r.close_home_spread, r.home_score - r.away_score)).filter(x => x != null);
if (c.length > 1) { const [m, lo, hi] = ci(c); console.log(`  covered ${pc(m)}% of ${c.length}  95% CI [${pc(lo)}, ${pc(hi)}]  (break-even 52.4%)`); }

console.log('\nMoney · $1 on the blend\'s side when it beats break-even by 2+ points');
const bets = []; for (const r of rows) { if (!ok(r.p_v2_blend_close_home)) continue; const [a, h] = q(r), p = r.p_v2_blend_close_home, eh = p - h, ea = 1 - p - a;
  if (Math.max(eh, ea) < 0.02) continue; const home = eh >= ea, won = home ? r.home_win : 1 - r.home_win; bets.push(won ? 1 / (home ? h : a) - 1 : -1); }
if (bets.length > 1) { const [m, lo, hi] = ci(bets); console.log(`  ${bets.length} bets, return ${pc(m)}%  95% CI [${pc(lo)}, ${pc(hi)}]`); } else console.log(`  ${bets.length} bets`);
