// model lab: try candidate V2 models on the TRAINING seasons only (2023-24 and 2024-25).
// 2025-26 is the holdout. it stays locked unless you pass --holdout, and every look is logged
// in journal/holdout-log.md so the pre-registration can say exactly how often it was used.
//
// run: node analysis/model-lab.js              (training seasons)
//      node analysis/model-lab.js --holdout    (one check on 2025-26, logged)
//
// every rating is built only from games played on EARLIER days, so nothing leaks from the future.

const fs = require('fs');
const path = require('path');
const { readCSV, logit, logistic, brier } = require('./lib');

const TRAIN = ['history/ncaam-2024.csv', 'history/ncaam-2025.csv'];   // 2023-24, 2024-25
const HOLDOUT = ['history/ncaam-2026.csv'];                           // 2025-26
const W = 0.7;                                                        // blend weight, same as V1

// ---- market probability: closing moneyline, shin de-vig, same filters as the site ----
const dec = a => { a = +a; return a > 0 ? 1 + a / 100 : 1 + 100 / -a; };
function shin(q) {
  const S = q[0] + q[1], at = z => q.map(x => (Math.sqrt(z * z + 4 * (1 - z) * x * x / S) - z) / (2 * (1 - z)));
  let lo = 0, hi = 0.5; for (let i = 0; i < 60; i++) { const z = (lo + hi) / 2; if (at(z)[0] + at(z)[1] > 1) lo = z; else hi = z; }
  return at((lo + hi) / 2);
}
function market(r) {
  if (r.close_away_ml == null || r.close_home_ml == null || /accuscore|numberfire|live odds/i.test(r.close_book || '')) return null;
  const q = [1 / dec(r.close_away_ml), 1 / dec(r.close_home_ml)], s = q[0] + q[1];
  return s > 1 && s <= 1.25 ? shin(q)[1] : null;
}

// ---- candidate models. each gets the season's games in order and returns p(home) per game ----
// games are processed one eastern-time day at a time: predict the whole day, then learn from it.
const day = r => new Date(Date.parse(r.tipoff_utc.replace(/Z$/, ':00Z')) - 5 * 3600e3).toISOString().slice(0, 10);
function byDay(games, predict, learn) {
  const out = new Map(); let i = 0;
  while (i < games.length) {
    const d = day(games[i]), batch = []; while (i < games.length && day(games[i]) === d) batch.push(games[i++]);
    batch.forEach(g => out.set(g.game_id, predict(g)));
    batch.forEach(learn);
  }
  return out;
}
const homeAdj = (g, pts) => g.neutral === true || g.neutral === 'true' ? 0 : pts;

const MODELS = {
  // V1, exactly as logged
  v1: () => games => new Map(games.map(g => [g.game_id, g.p_model_home])),

  // V1's record model with chosen settings (k phantom games at .500, home edge h in log-odds)
  record: ({ k, h }) => games => new Map(games.map(g => {
    const rec = x => String(x || '0-0').split('-').map(Number), [hw, hl] = rec(g.home_record), [aw, al] = rec(g.away_record);
    const rh = (hw + k / 2) / (hw + hl + k), ra = (aw + k / 2) / (aw + al + k);
    return [g.game_id, logistic(logit(rh) - logit(ra) + homeAdj(g, h))];
  })),

  // average scoring margin, pulled toward 0 with k phantom games, scaled to a probability
  margin: ({ k, scale, home }) => games => {
    const T = {}; const t = id => T[id] || (T[id] = { n: 0, m: 0 });
    const rating = id => t(id).m / (t(id).n + k);
    return byDay(games, g => logistic((rating(g.home_id) - rating(g.away_id) + homeAdj(g, home)) / scale),
      g => { const d = g.home_score - g.away_score; t(g.home_id).n++; t(g.home_id).m += d; t(g.away_id).n++; t(g.away_id).m -= d; });
  },

  // margin adjusted for opponents (simple iterative strength of schedule)
  sos: ({ k, scale, home, iters = 8 }) => games => {
    const played = [];
    let R = {};
    const refit = () => {
      const teams = {}; played.forEach(g => { (teams[g.home_id] = teams[g.home_id] || []).push([g.away_id, g.home_score - g.away_score - homeAdj(g, home)]);
        (teams[g.away_id] = teams[g.away_id] || []).push([g.home_id, g.away_score - g.home_score + homeAdj(g, home)]); });
      let r = {}; for (let it = 0; it < iters; it++) { const nr = {};
        for (const [id, list] of Object.entries(teams)) nr[id] = list.reduce((a, [opp, m]) => a + m + (r[opp] || 0), 0) / (list.length + k);
        r = nr; }
      R = r;
    };
    let last = null;
    return byDay(games, g => { const d = day(g); if (d !== last) { refit(); last = d; }
      return logistic(((R[g.home_id] || 0) - (R[g.away_id] || 0) + homeAdj(g, home)) / scale); }, g => played.push(g));
  },

  // elo with a margin-of-victory multiplier
  elo: ({ K, home, mov }) => games => {
    const E = {}; const e = id => E[id] ?? 1500;
    return byDay(games, g => 1 / (1 + 10 ** (-(e(g.home_id) - e(g.away_id) + homeAdj(g, home)) / 400)),
      g => { const p = 1 / (1 + 10 ** (-(e(g.home_id) - e(g.away_id) + homeAdj(g, home)) / 400)), y = g.home_score > g.away_score ? 1 : 0;
        const mult = mov ? Math.log(Math.abs(g.home_score - g.away_score) + 1) : 1, delta = K * mult * (y - p);
        E[g.home_id] = e(g.home_id) + delta; E[g.away_id] = e(g.away_id) - delta; });
  },
};

// the record model's k and h are FIT on the training seasons (grid search below), never on the holdout
const RECORD_GRID = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20].flatMap(k => Array.from({ length: 21 }, (_, i) => ({ k, h: Math.round(i * 5) / 100 })));
const GRID = [
  ['v1', {}],
  ['record', 'fit'],
  ...[3, 5, 10].flatMap(k => [8, 11].map(scale => ['margin', { k, scale, home: 3 }])),
  ...[3, 5].flatMap(k => [8, 11].map(scale => ['sos', { k, scale, home: 3 }])),
  ...[20, 32].flatMap(K => [false, true].map(mov => ['elo', { K, home: 70, mov }])),
];

// ---- scoring ----
function load(files) {
  const out = [];
  for (const f of files) out.push(readCSV(f).filter(g => g.home_score != null && g.away_score != null && g.home_win != null)
    .sort((a, b) => a.tipoff_utc.localeCompare(b.tipoff_utc)));
  return out;
}
const clip = p => Math.min(0.995, Math.max(0.005, p));
// rows = games with a usable closing line; preds[j] = model j's forecast
function rowsFor(seasons, grid) {
  const rows = [];
  for (const games of seasons) {
    const preds = grid.map(([name, p]) => MODELS[name](p)(games));
    games.forEach(g => { const m = market(g); if (m == null || g.p_model_home == null) return;
      rows.push({ y: g.home_win, m, preds: preds.map(P => clip(P.get(g.game_id))) }); });
  }
  return rows;
}
const blendB = (rows, j, w) => brier(rows.map(r => logistic(w * logit(r.m) + (1 - w) * logit(r.preds[j]))), rows.map(r => r.y));
const W_GRID = Array.from({ length: 11 }, (_, i) => 0.5 + i * 0.05);

function run(holdout) {
  const train = load(TRAIN);
  // 1. fit the record model's k and h on training games (all of them, line or not)
  const all = train.flat(), y = all.map(g => g.home_win);
  let fit = null;
  for (const p of RECORD_GRID) { const P = MODELS.record(p)(all), b = brier(all.map(g => clip(P.get(g.game_id))), y); if (!fit || b < fit.b) fit = { ...p, b }; }
  const grid = GRID.map(([n, p]) => p === 'fit' ? [n, { k: fit.k, h: fit.h }] : [n, p]);
  // 2. fit each model's blend weight on training rows
  const trainRows = rowsFor(train, grid);
  const wFit = grid.map((_, j) => W_GRID.reduce((best, w) => { const b = blendB(trainRows, j, w); return !best || b < best.b ? { w, b } : best; }, null).w);
  // 3. score on the target set (training again, or the holdout)
  const rows = holdout ? rowsFor(load(HOLDOUT), grid) : trainRows;
  const yy = rows.map(r => r.y), m = rows.map(r => r.m);
  const gainAt = (j, w) => { const d = rows.map((r, i) => (logistic(w * logit(r.m) + (1 - w) * logit(r.preds[j])) - r.y) ** 2 - (r.m - r.y) ** 2);
    const mean = d.reduce((a, x) => a + x, 0) / d.length, sd = Math.sqrt(d.reduce((a, x) => a + (x - mean) ** 2, 0) / (d.length - 1)), half = 1.96 * sd / Math.sqrt(d.length);
    return { gain: -mean, lo: -mean - half, hi: -mean + half }; };
  return { n: rows.length, market: brier(m, yy), fit, results: grid.map(([name, p], j) => ({
    name, params: p, model: brier(rows.map(r => r.preds[j]), yy), at70: gainAt(j, W), w: wFit[j], atFit: gainAt(j, wFit[j]) })) };
}

const holdout = process.argv.includes('--holdout');
const R = run(holdout);
const f = x => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(4);
console.log(`${holdout ? 'HOLDOUT 2025-26 (settings fit on 2023-25)' : 'TRAINING 2023-24 + 2024-25 (in-sample)'}: ${R.n.toLocaleString()} games with a usable closing line, market Brier ${R.market.toFixed(4)}`);
console.log(`record model fit on training: k=${R.fit.k}, h=${R.fit.h} (V1 uses k=10, h=0.40)\n`);
console.log('model'.padEnd(34) + 'model'.padStart(8) + '   gain @ w=0.70'.padEnd(32) + 'fit w   gain @ fit w        [+ = blend beats market]');
R.results.sort((a, b) => b.atFit.gain - a.atFit.gain).forEach(r => {
  const label = r.name + ' ' + Object.entries(r.params).map(([k, v]) => `${k}=${v}`).join(' ');
  console.log(label.padEnd(34) + r.model.toFixed(4).padStart(8) + `   ${f(r.at70.gain)} [${f(r.at70.lo)}, ${f(r.at70.hi)}]`.padEnd(32)
    + `${r.w.toFixed(2)}    ${f(r.atFit.gain)} [${f(r.atFit.lo)}, ${f(r.atFit.hi)}]`);
});
if (!holdout) console.log('\nnote: on training seasons the fitted weights are in-sample, so their gains are optimistic. the holdout is the real check.');
if (holdout) {
  const log = path.join(__dirname, '..', 'journal', 'holdout-log.md');
  if (!fs.existsSync(log)) fs.writeFileSync(log, '# Holdout log\n\nEvery time the 2025-26 holdout was scored. The pre-registration reports this list.\n\n');
  fs.appendFileSync(log, `- ${new Date().toISOString()} — holdout scored (${R.n} games)\n`);
  console.log('\nlogged in journal/holdout-log.md');
}
