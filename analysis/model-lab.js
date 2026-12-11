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

const GRID = [
  ['v1', {}],
  ...[3, 5, 10].flatMap(k => [8, 11].map(scale => ['margin', { k, scale, home: 3 }])),
  ...[3, 5].flatMap(k => [8, 11].map(scale => ['sos', { k, scale, home: 3 }])),
  ...[20, 32].flatMap(K => [false, true].map(mov => ['elo', { K, home: 70, mov }])),
];

// ---- scoring ----
function evaluate(files) {
  const rows = [];
  for (const f of files) {
    const games = readCSV(f).filter(g => g.home_score != null && g.away_score != null && g.home_win != null)
      .sort((a, b) => a.tipoff_utc.localeCompare(b.tipoff_utc));
    const preds = GRID.map(([name, p]) => MODELS[name](p)(games));
    games.forEach(g => { const m = market(g); if (m == null || g.p_model_home == null) return;
      rows.push({ y: g.home_win, m, preds: preds.map(P => P.get(g.game_id)) }); });
  }
  const y = rows.map(r => r.y), m = rows.map(r => r.m), bm = brier(m, y);
  return { n: rows.length, market: bm, results: GRID.map(([name, p], j) => {
    const d = rows.map(r => Math.min(0.995, Math.max(0.005, r.preds[j])));
    const b = m.map((pm, i) => logistic(W * logit(pm) + (1 - W) * logit(d[i])));
    const diff = y.map((v, i) => (b[i] - v) ** 2 - (m[i] - v) ** 2), mean = diff.reduce((a, x) => a + x, 0) / diff.length;
    const sd = Math.sqrt(diff.reduce((a, x) => a + (x - mean) ** 2, 0) / (diff.length - 1)), half = 1.96 * sd / Math.sqrt(diff.length);
    return { name, params: p, model: brier(d, y), blend: brier(b, y), gain: -mean, lo: -mean - half, hi: -mean + half };
  }) };
}

const holdout = process.argv.includes('--holdout');
const R = evaluate(holdout ? HOLDOUT : TRAIN);
console.log(`${holdout ? 'HOLDOUT 2025-26' : 'TRAINING 2023-24 + 2024-25'}: ${R.n.toLocaleString()} games with a usable closing line, market Brier ${R.market.toFixed(4)}\n`);
console.log('model'.padEnd(34) + 'model'.padStart(8) + 'blend'.padStart(9) + '   gain vs market (95% CI)  [+ = blend beats market]');
R.results.sort((a, b) => b.gain - a.gain).forEach(r => {
  const label = r.name + ' ' + Object.entries(r.params).map(([k, v]) => `${k}=${v}`).join(' ');
  const f = x => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(4);
  console.log(label.padEnd(34) + r.model.toFixed(4).padStart(8) + r.blend.toFixed(4).padStart(9) + `   ${f(r.gain)} [${f(r.lo)}, ${f(r.hi)}]`);
});
if (holdout) {
  const log = path.join(__dirname, '..', 'journal', 'holdout-log.md');
  if (!fs.existsSync(log)) fs.writeFileSync(log, '# Holdout log\n\nEvery time the 2025-26 holdout was scored. The pre-registration reports this list.\n\n');
  fs.appendFileSync(log, `- ${new Date().toISOString()} — holdout scored (${R.n} games)\n`);
  console.log('\nlogged in journal/holdout-log.md');
}
