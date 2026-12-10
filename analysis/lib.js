// shared helpers for the analysis. no dependencies: node analysis/<script>.js
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, '..', 'data');

// minimal CSV reader (handles quoted fields). numbers and true/false are converted, empty = null
function readCSV(file) {
  const text = fs.readFileSync(path.join(DATA, file), 'utf8').trim();
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  row.push(cell); rows.push(row);
  const head = rows.shift();
  const conv = v => v === '' ? null : v === 'true' ? true : v === 'false' ? false : /^-?\d+(\.\d+)?$/.test(v) ? +v : v;
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, conv(r[i] ?? '')])));
}

const logit = p => Math.log(p / (1 - p));
const logistic = x => 1 / (1 + Math.exp(-x));
// market weight w, in log-odds (same formula as Edge Desk)
const blend = (pm, pd, w) => logistic(w * logit(pm) + (1 - w) * logit(pd));
const brier = (ps, ys) => ps.reduce((a, p, i) => a + (p - ys[i]) ** 2, 0) / ps.length;
const logloss = (ps, ys) => -ps.reduce((a, p, i) => a + Math.log(ys[i] ? p : 1 - p), 0) / ps.length;
const ok = p => p != null && p > 0 && p < 1;

// every game: backfill first, then live games not already in it
function allGames() {
  const back = readCSV('backfill.csv'), live = readCSV('forecast-log.csv');
  const seen = new Set(back.map(r => String(r.game_id)));
  return { back, live, all: back.concat(live.filter(r => !seen.has(String(r.game_id)))) };
}

module.exports = { readCSV, logit, logistic, blend, brier, logloss, ok, allGames };
