// V2, the rich version: every pre-game signal I can build from public data, tested honestly.
// training seasons only (2023-24, 2024-25), cross-season validation: fit on one, score on the other.
// the 2025-26 holdout is never read here.
//
// features, all computed only from games on EARLIER days:
//   elo (margin of victory, season carryover) · opponent-adjusted offensive/defensive efficiency
//   (points per 100 possessions, KenPom-style) and tempo · four factors (shooting, turnovers,
//   offensive rebounding, free throws) · recent form · rest and back-to-backs · travel distance
//   · minutes missing from the last game (an injury proxy) · neutral site, conference game
//   · season record · ESPN's own pre-game win probability
//
// run: node analysis/v2-rich.js

const fs = require('fs');
const path = require('path');
const { readCSV, logit, logistic, brier } = require('./lib');

const TRAIN = ['ncaam-2024', 'ncaam-2025'];
const clip = p => Math.min(0.995, Math.max(0.005, p));
const day = t => new Date(Date.parse(t.replace(/Z$/, ':00Z')) - 5 * 3600e3).toISOString().slice(0, 10);
const dnum = d => Date.parse(d + 'T12:00:00Z') / 864e5;

// ---- market (closing moneyline, shin), same filters as the site ----
const dec = a => { a = +a; return a > 0 ? 1 + a / 100 : 1 + 100 / -a; };
function shin(q) {
  const S = q[0] + q[1], at = z => q.map(x => (Math.sqrt(z * z + 4 * (1 - z) * x * x / S) - z) / (2 * (1 - z)));
  let lo = 0, hi = 0.5; for (let i = 0; i < 60; i++) { const z = (lo + hi) / 2; if (at(z)[0] + at(z)[1] > 1) lo = z; else hi = z; }
  return at((lo + hi) / 2)[1];
}
function market(r) {
  if (r.close_away_ml == null || r.close_home_ml == null || /accuscore|numberfire|live odds/i.test(r.close_book || '')) return null;
  const q = [1 / dec(r.close_away_ml), 1 / dec(r.close_home_ml)], s = q[0] + q[1];
  return s > 1 && s <= 1.25 ? shin(q) : null;
}

// ---- venues -> coordinates (data/venues.csv, built once from city/state) ----
const VEN = {};
for (const v of readCSV('venues.csv')) VEN[v.venue_id] = v;
const km = (a, b) => { if (!a || !b) return null; const R = 6371, r = x => x * Math.PI / 180, dl = r(b.lat - a.lat), dg = r(b.lon - a.lon);
  return 2 * R * Math.asin(Math.sqrt(Math.sin(dl / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dg / 2) ** 2)); };

// ---- load ----
function load(name) {
  const box = new Map(readCSV(`history/box-${name}.csv`).map(b => [String(b.game_id), b]));
  const pl = new Map();
  for (const p of readCSV(`history/players-${name}.csv`)) { const k = String(p.game_id); (pl.get(k) || pl.set(k, []).get(k)).push(p); }
  const games = readCSV(`history/${name}.csv`).filter(g => g.home_score != null && g.away_score != null && g.home_win != null)
    .map(g => ({ ...g, game_id: String(g.game_id), box: box.get(String(g.game_id)), players: pl.get(String(g.game_id)) || [] }))
    .sort((a, b) => a.tipoff_utc.localeCompare(b.tipoff_utc));
  return games;
}

// ---- the season walk: features before each game, then learn from the day's results ----
const ELO = { K: 25, home: 100, carry: 0.5 };
const SHRINK = 4;                // phantom games toward the prior in the efficiency ratings
const FF_SHRINK = 5;             // phantom games for the four factors
function walk(seasons) {
  const rows = [];
  let eloPrev = {}, effPrev = {}, homeVenue = {};
  seasons.forEach((games, si) => {
    const elo = {}; for (const id in eloPrev) elo[id] = 1500 + ELO.carry * (eloPrev[id] - 1500);
    const log = [], T = {}, t = id => T[id] || (T[id] = { n: 0, last: null, margins: [], ff: { efgN: 0, efgD: 0, tov: 0, poss: 0, oreb: 0, orebD: 0, fta: 0, fga: 0 }, mins: {}, lastPlayed: null, w: 0, l: 0 });
    let R = { off: {}, def: {}, tempo: {}, avg: 100, avgT: 68 }, lastFitDay = null;
    const fit = () => {   // opponent-adjusted efficiency from all games so far this season
      if (!log.length) return;
      const avg = log.reduce((a, g) => a + g.o, 0) / log.length, avgT = log.reduce((a, g) => a + g.poss, 0) / log.length;
      const off = {}, def = {}, by = {};
      log.forEach(g => (by[g.team] = by[g.team] || []).push(g));
      for (let it = 0; it < 12; it++) {
        const no = {}, nd = {};
        for (const id in by) {
          const L = by[id], p = effPrev[id] || { off: 0, def: 0 };
          no[id] = (L.reduce((a, g) => a + g.o - avg + (def[g.opp] || 0) - g.h, 0) + SHRINK * 0.6 * p.off) / (L.length + SHRINK);
          nd[id] = (L.reduce((a, g) => a + avg + (off[g.opp] || 0) - g.d + g.h, 0) + SHRINK * 0.6 * p.def) / (L.length + SHRINK);
        }
        Object.assign(off, no); Object.assign(def, nd);
      }
      const tempo = {}; for (const id in by) tempo[id] = (by[id].reduce((a, g) => a + g.poss, 0) + SHRINK * avgT) / (by[id].length + SHRINK);
      R = { off, def, tempo, avg, avgT };
    };
    let i = 0;
    while (i < games.length) {
      const d = day(games[i].tipoff_utc), batch = []; while (i < games.length && day(games[i].tipoff_utc) === d) batch.push(games[i++]);
      if (d !== lastFitDay) { fit(); lastFitDay = d; }
      for (const g of batch) {
        const H = t(g.home_id), A = t(g.away_id), neu = g.neutral === true || g.neutral === 'true' || (g.box && +g.box.neutral === 1);
        const eH = elo[g.home_id] ?? 1500, eA = elo[g.away_id] ?? 1500;
        const oH = R.off[g.home_id] ?? (effPrev[g.home_id]?.off || 0) * 0.6, dH = R.def[g.home_id] ?? (effPrev[g.home_id]?.def || 0) * 0.6;
        const oA = R.off[g.away_id] ?? (effPrev[g.away_id]?.off || 0) * 0.6, dA = R.def[g.away_id] ?? (effPrev[g.away_id]?.def || 0) * 0.6;
        const tempo = ((R.tempo[g.home_id] ?? R.avgT) + (R.tempo[g.away_id] ?? R.avgT)) / 2;
        const effMargin = ((oH - dA) - (oA - dH)) * tempo / 100;
        const ff = (X) => { const f = X.ff, n = X.n; return {
          efg: (f.efgN + FF_SHRINK * 0.5 * 50) / (f.efgD + FF_SHRINK * 50), tov: (f.tov + FF_SHRINK * 0.18 * 68) / (f.poss + FF_SHRINK * 68),
          oreb: (f.oreb + FF_SHRINK * 0.3 * 35) / (f.orebD + FF_SHRINK * 35), ftr: (f.fta + FF_SHRINK * 0.32 * 55) / (f.fga + FF_SHRINK * 55) }; };
        const fH = ff(H), fA = ff(A);
        const form = X => X.margins.length ? X.margins.slice(-5).reduce((a, b) => a + b, 0) / X.margins.slice(-5).length - X.margins.reduce((a, b) => a + b, 0) / X.margins.length : 0;
        const rest = X => X.last == null ? 7 : Math.min(7, dnum(d) - X.last);
        // minutes missing: share of this season's minutes from players who sat out the team's last game
        const missing = X => { const tot = Object.values(X.mins).reduce((a, b) => a + b, 0); if (!tot || !X.lastPlayed) return 0;
          return Object.entries(X.mins).filter(([id]) => !X.lastPlayed.has(id)).reduce((a, [, m]) => a + m, 0) / tot; };
        const v = g.box && VEN[g.box.venue_id], hv = homeVenue[g.home_id] && VEN[topVenue(homeVenue[g.home_id])], av = homeVenue[g.away_id] && VEN[topVenue(homeVenue[g.away_id])];
        const travA = km(av, v), travH = km(hv, v);
        const rec = X => (X.w + 2) / (X.w + X.l + 4);
        const espn = g.box && g.box.espn_pregame_home != null && g.box.espn_pregame_home !== '' ? clip(+g.box.espn_pregame_home) : null;
        rows.push({ si, y: g.home_win, m: market(g), v1: g.p_model_home, espn, gamesMin: Math.min(H.n, A.n), game_id: g.game_id, tipoff: g.tipoff_utc,
          margin: g.home_score - g.away_score, spread: g.close_home_spread, ml: [g.close_away_ml, g.close_home_ml], book: g.close_book,
          f: { elo: (eH - eA + (neu ? 0 : ELO.home)) / 400, eff: effMargin / 10, home: neu ? 0 : 1, conf: g.box && +g.box.conf_game ? 1 : 0,
            efg: (fH.efg - fA.efg) * 10, tov: (fA.tov - fH.tov) * 10, oreb: (fH.oreb - fA.oreb) * 10, ftr: (fH.ftr - fA.ftr) * 10,
            form: (form(H) - form(A)) / 10, rest: (rest(H) - rest(A)) / 7, b2b: (rest(H) <= 1 ? 1 : 0) - (rest(A) <= 1 ? 1 : 0),
            travel: ((travA ?? 0) - (travH ?? 0)) / 1000, missing: missing(H) - missing(A), rec: logit(rec(H)) - logit(rec(A)),
            early: Math.max(0, 1 - Math.min(H.n, A.n) / 10) * ((eH - eA) / 400) } });
      }
      // learn from the day's games
      for (const g of batch) {
        const H = t(g.home_id), A = t(g.away_id), neu = g.neutral === true || g.neutral === 'true' || (g.box && +g.box.neutral === 1), mH = g.home_score - g.away_score;
        const eH = elo[g.home_id] ?? 1500, eA = elo[g.away_id] ?? 1500, p = 1 / (1 + 10 ** (-(eH - eA + (neu ? 0 : ELO.home)) / 400));
        const delta = ELO.K * Math.log(Math.abs(mH) + 1) * (g.home_win - p); elo[g.home_id] = eH + delta; elo[g.away_id] = eA - delta;
        [[H, mH, g.home_id], [A, -mH, g.away_id]].forEach(([X, m]) => { X.n++; X.last = dnum(d); X.margins.push(m); });
        if (g.home_win) { H.w++; A.l++; } else { A.w++; H.l++; }
        if (!neu && g.box && g.box.venue_id) { const hv = homeVenue[g.home_id] = homeVenue[g.home_id] || {}; hv[g.box.venue_id] = (hv[g.box.venue_id] || 0) + 1; }
        const b = g.box; if (b && b.home_fga) {
          const poss = s => b[s + '_fga'] - b[s + '_oreb'] + b[s + '_tov'] + 0.475 * b[s + '_fta'];
          const pH = poss('home'), pA = poss('away'), P = (pH + pA) / 2, hadj = neu ? 0 : 1.4;
          log.push({ team: g.home_id, opp: g.away_id, o: 100 * g.home_score / P, d: 100 * g.away_score / P, poss: P, h: hadj });
          log.push({ team: g.away_id, opp: g.home_id, o: 100 * g.away_score / P, d: 100 * g.home_score / P, poss: P, h: -hadj });
          [['home', 'away', H], ['away', 'home', A]].forEach(([s, o, X]) => { const f = X.ff;
            f.efgN += b[s + '_fgm'] + 0.5 * b[s + '_fg3m']; f.efgD += b[s + '_fga']; f.tov += b[s + '_tov']; f.poss += P;
            f.oreb += b[s + '_oreb']; f.orebD += b[s + '_oreb'] + b[o + '_dreb']; f.fta += b[s + '_fta']; f.fga += b[s + '_fga']; });
        }
        // minutes
        const byTeam = {}; g.players.forEach(p => (byTeam[p.team_id] = byTeam[p.team_id] || []).push(p));
        [[H, g.home_id], [A, g.away_id]].forEach(([X, id]) => { const L = byTeam[id]; if (!L) return;
          X.lastPlayed = new Set(L.filter(p => !+p.dnp && +p.min > 0).map(p => String(p.athlete_id)));
          L.forEach(p => { const mn = +p.min || 0; if (mn > 0) X.mins[p.athlete_id] = (X.mins[p.athlete_id] || 0) + mn; }); });
      }
    }
    eloPrev = elo; effPrev = {}; for (const id in R.off) effPrev[id] = { off: R.off[id], def: R.def[id] };
  });
  return rows;
}
function topVenue(c) { return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; }

// ---- ridge logistic regression (standardized features, gradient descent) ----
function fitLR(X, y, lambda = 1e-3, iters = 800, lr = 0.3) {
  const k = X[0].length, mu = new Array(k).fill(0), sd = new Array(k).fill(1);
  for (let j = 1; j < k; j++) { mu[j] = X.reduce((a, x) => a + x[j], 0) / X.length; sd[j] = Math.sqrt(X.reduce((a, x) => a + (x[j] - mu[j]) ** 2, 0) / X.length) || 1; }
  const Z = X.map(x => x.map((v, j) => j ? (v - mu[j]) / sd[j] : 1)), w = new Array(k).fill(0);
  for (let it = 0; it < iters; it++) {
    const g = new Array(k).fill(0);
    Z.forEach((z, i) => { const p = logistic(z.reduce((a, v, j) => a + v * w[j], 0)); z.forEach((v, j) => { g[j] += (p - y[i]) * v; }); });
    for (let j = 0; j < k; j++) w[j] -= lr * (g[j] / Z.length + (j ? lambda * w[j] : 0));
  }
  return { predict: x => logistic(x.reduce((a, v, j) => a + (j ? (v - mu[j]) / sd[j] : 1) * w[j], 0)), w, mu, sd };
}

const FEATS = ['elo', 'eff', 'home', 'conf', 'efg', 'tov', 'oreb', 'ftr', 'form', 'rest', 'b2b', 'travel', 'missing', 'rec', 'early'];
module.exports = { load, walk, fitLR, market, clip, FEATS, ELO };

if (require.main === module) {
// ---- run ----
const rows = walk(TRAIN.map(load)).filter(r => r.m != null && r.v1 != null);
const S = [rows.filter(r => r.si === 0), rows.filter(r => r.si === 1)];
const withEspn = r => r.espn != null;
console.log(`training seasons, ${rows.length} games with a usable closing line (${rows.filter(withEspn).length} with ESPN's pre-game probability)\n`);

const fmtG = (a, b, y) => { const d = y.map((v, i) => (a[i] - v) ** 2 - (b[i] - v) ** 2), m = d.reduce((s, x) => s + x, 0) / d.length,
  sd = Math.sqrt(d.reduce((s, x) => s + (x - m) ** 2, 0) / (d.length - 1)), h = 1.96 * sd / Math.sqrt(d.length);
  const f = x => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(5); return `${f(-m)} [${f(-m - h)}, ${f(-m + h)}]`; };

function crossSeason(label, featsOf, useMarket, filter = () => true) {
  const out = [];
  for (const [tr, te] of [[0, 1], [1, 0]]) {
    const A = S[tr].filter(filter), B = S[te].filter(filter);
    const X = r => [1, ...(useMarket ? [logit(clip(r.m))] : []), ...featsOf(r)];
    const M = fitLR(A.map(X), A.map(r => r.y));
    const p = B.map(r => M.predict(X(r))), y = B.map(r => r.y), m = B.map(r => r.m);
    out.push({ te, n: B.length, model: brier(p, y), market: brier(m, y), gain: fmtG(p, m, y), w: M.w });
  }
  console.log(label.padEnd(42) + out.map(o => `${o.te ? '24-25' : '23-24'}: ${o.model.toFixed(4)} (mkt ${o.market.toFixed(4)}) gain ${o.gain}`).join('   '));
  return out;
}

console.log('standalone models (no market), Brier on the season they were NOT fit on:');
crossSeason('  V1-style record only', r => [r.f.rec, r.f.home], false);
crossSeason('  Elo', r => [r.f.elo], false);
crossSeason('  adjusted efficiency', r => [r.f.eff, r.f.home], false);
crossSeason('  all public features', r => FEATS.map(k => r.f[k]), false);
crossSeason('  ESPN pre-game probability', r => [logit(r.espn)], false, withEspn);
crossSeason('  all features + ESPN', r => [...FEATS.map(k => r.f[k]), logit(r.espn)], false, withEspn);

console.log('\nmarket + public information (the real test; gain = beats the closing line out of sample):');
crossSeason('  market + all features', r => FEATS.map(k => r.f[k]), true);
const last = crossSeason('  market + all features + ESPN', r => [...FEATS.map(k => r.f[k]), logit(r.espn)], true, withEspn);
crossSeason('  market + ESPN only', r => [logit(r.espn)], true, withEspn);
console.log('\nweights in "market + all features + ESPN" (standardized; fit on 2024-25):');
const names = ['intercept', 'market', ...FEATS, 'espn'];
console.log('  ' + last[1].w.map((w, j) => `${names[j]} ${w >= 0 ? '+' : ''}${w.toFixed(3)}`).join(' · '));

// ---- the pre-registerable version: a public-only model (no market inside), blended with the market ----
// model fit on one season; blend weight w fit on that same season; both applied to the other season.
console.log('\npublic model blended with the market at a fitted weight (V2 candidate), out of sample:');
for (const [label, featsOf, filter] of [['  all features', r => FEATS.map(k => r.f[k]), () => true], ['  all features + ESPN', r => [...FEATS.map(k => r.f[k]), logit(r.espn)], withEspn]]) {
  const out = [];
  for (const [tr, te] of [[0, 1], [1, 0]]) {
    const A = S[tr].filter(filter), B = S[te].filter(filter), X = r => [1, ...featsOf(r)], M = fitLR(A.map(X), A.map(r => r.y));
    const bl = (rr, w) => rr.map(r => logistic(w * logit(clip(r.m)) + (1 - w) * logit(clip(M.predict(X(r))))));
    let best = null; for (let w = 0.5; w <= 1.0001; w += 0.01) { const s = brier(bl(A, w), A.map(r => r.y)); if (!best || s < best.s) best = { w, s }; }
    const p = bl(B, best.w), y = B.map(r => r.y), m = B.map(r => r.m);
    out.push(`${te ? '24-25' : '23-24'}: w=${best.w.toFixed(2)} gain ${fmtG(p, m, y)}`);
  }
  console.log(label.padEnd(42) + out.join('   '));
}

// ---- blends: three-way (market, V2, ESPN) and an ensemble of models, weights fit on one season, scored on the other ----
console.log('\nblends (weights in log-odds, fit on one season, scored on the other):');
{
  const models = [
    ['elo', r => [r.f.elo]],
    ['eff', r => [r.f.eff, r.f.home]],
    ['v2', r => FEATS.map(k => r.f[k])],
  ];
  const preds = {};   // preds[te][name] = array over S[te] (fit on the other season)
  for (const [tr, te] of [[0, 1], [1, 0]]) {
    preds[te] = {};
    for (const [nm, fo] of models) { const X = r => [1, ...fo(r)], M = fitLR(S[tr].map(X), S[tr].map(r => r.y)); preds[te][nm] = S[te].map(r => clip(M.predict(X(r)))); preds['fit' + tr] = preds['fit' + tr] || {}; preds['fit' + tr][nm] = S[tr].map(r => clip(M.predict(X(r)))); }
  }
  const L = p => logit(clip(p));
  // generic weight search over a simplex grid
  function search(comps, step = 0.02) {
    const out = [];
    for (const [tr, te] of [[0, 1], [1, 0]]) {
      const ok = i => comps.every(c => c.get(tr, i, true) != null), okT = i => comps.every(c => c.get(te, i, false) != null);
      const idxA = S[tr].map((_, i) => i).filter(ok), idxB = S[te].map((_, i) => i).filter(okT);
      const combo = (s, idx, w, fit) => idx.map(i => logistic(comps.reduce((a, c, j) => a + w[j] * L(c.get(s, i, fit)), 0)));
      let best = null; const k = comps.length;
      const rec = (j, left, w) => { if (j === k - 1) { const ww = [...w, left]; const sc = brier(combo(tr, idxA, ww, true), idxA.map(i => S[tr][i].y)); if (!best || sc < best.s) best = { w: ww, s: sc }; return; }
        for (let x = 0; x <= left + 1e-9; x += step) rec(j + 1, left - x, [...w, x]); };
      rec(0, 1, []);
      const p = combo(te, idxB, best.w, false), y = idxB.map(i => S[te][i].y), m = idxB.map(i => S[te][i].m);
      out.push(`${te ? '24-25' : '23-24'}: w=[${best.w.map(x => x.toFixed(2)).join(', ')}] gain ${fmtG(p, m, y)}`);
    }
    return out.join('   ');
  }
  const mk = { get: (s, i) => S[s][i].m }, es = { get: (s, i) => S[s][i].espn };
  const md = nm => ({ get: (s, i, fit) => fit ? preds['fit' + s][nm][i] : preds[s][nm][i] });
  console.log('  market + V2'.padEnd(42) + search([mk, md('v2')]));
  console.log('  market + ESPN'.padEnd(42) + search([mk, es]));
  console.log('  market + V2 + ESPN'.padEnd(42) + search([mk, md('v2'), es]));
  console.log('  market + Elo + efficiency + V2'.padEnd(42) + search([mk, md('elo'), md('eff'), md('v2')], 0.05));
  console.log('  market + Elo + eff + V2 + ESPN'.padEnd(42) + search([mk, md('elo'), md('eff'), md('v2'), es], 0.05));
}

}
