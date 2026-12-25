// Test A (pre-registered): the frozen V2 (model/v2.json) scored ONCE on the 2025-26 holdout season.
// written Dec 20, 2026, before the freeze and before any V2 forecast was scored on 2025-26.
//
// Elo and ratings carry over from 2024-25 exactly as the model specifies; nothing is refit.
// the market = closing moneyline, Shin, same exclusions as everywhere else. blend = model's weight (0.80).
//
// run (only after the pre-registration release, once):
//   node analysis/test-a.js --the-one-look      -> scores 2025-26 and appends the result to journal/holdout-log.md
// check the plumbing without touching the holdout:
//   node analysis/test-a.js --dry-run            -> same code on 2024-25 (a TRAINING season, so in-sample)
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { logit, logistic, brier } = require('./lib');
const { load, walk, clip } = require('./v2-rich');

const V2 = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'model', 'v2.json'), 'utf8'));
const LOG = path.join(__dirname, '..', 'journal', 'holdout-log.md');
const real = process.argv.includes('--the-one-look'), dry = process.argv.includes('--dry-run');
if (real === dry) { console.log('pass exactly one of --the-one-look or --dry-run'); process.exit(1); }
if (real) {
  if (new Date() < new Date('2027-01-24T00:00:00Z')) { console.log('refusing: the pre-registration is not frozen yet (Jan 24, 2027)'); process.exit(1); }
  if (/TEST A/.test(fs.readFileSync(LOG, 'utf8'))) { console.log('refusing: Test A has already been run (see journal/holdout-log.md)'); process.exit(1); }
}
const seasons = real ? ['ncaam-2024', 'ncaam-2025', 'ncaam-2026'] : ['ncaam-2024', 'ncaam-2025'];
const target = seasons.length - 1;
const z = f => [1, ...V2.features.map((k, j) => (f[k] - V2.mu[j + 1]) / V2.sd[j + 1])];
const pV2 = f => logistic(z(f).reduce((a, v, j) => a + v * V2.weights[j], 0));
const rows = walk(seasons.map(load)).filter(r => r.si === target && r.m != null);
const y = rows.map(r => r.y), m = rows.map(r => r.m), v = rows.map(r => pV2(r.f));
const b = rows.map((r, i) => logistic(V2.blend_market_weight * logit(clip(r.m)) + (1 - V2.blend_market_weight) * logit(clip(v[i]))));
const d = y.map((yi, i) => (m[i] - yi) ** 2 - (b[i] - yi) ** 2);
const mean = d.reduce((a, x) => a + x, 0) / d.length, sd = Math.sqrt(d.reduce((a, x) => a + (x - mean) ** 2, 0) / (d.length - 1)), h = 1.96 * sd / Math.sqrt(d.length);
const f = x => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(5);
const verdict = mean - h > 0 ? 'blend beats the market (H1 supported)' : mean + h < 0 ? 'blend is worse than the market' : 'cannot tell apart (inconclusive)';
const out = `${real ? 'TEST A · 2025-26 holdout' : 'DRY RUN · 2024-25 (training season, in-sample; not a test)'}: ${rows.length} games
  Brier  market ${brier(m, y).toFixed(4)} · V2 ${brier(v, y).toFixed(4)} · blend ${brier(b, y).toFixed(4)}
  gain from blending (market − blend) ${f(mean)}, 95% CI [${f(mean - h)}, ${f(mean + h)}]
  ${verdict}`;
console.log(out);
// what analysis/primary.js needs to pool this with Test B
fs.writeFileSync(path.join(__dirname, '..', 'results', real ? 'test-a.json' : 'test-a-dry.json'),
  JSON.stringify({ n: d.length, sum: d.reduce((a, x) => a + x, 0), sumsq: d.reduce((a, x) => a + x * x, 0) }) + '\n');
// per-game results for analysis/primary-robust.js (added Dec 22, 2026; the scoring above did not change)
const { bookOf, day } = require('./dependence'), info = new Map(require('./lib').readCSV(`history/${seasons[target]}.csv`).map(r => [String(r.game_id), r]));
fs.writeFileSync(path.join(__dirname, '..', 'results', real ? 'test-a-games.json' : 'test-a-dry-games.json'),
  JSON.stringify(rows.map((r, i) => { const g = info.get(String(r.game_id)); return { d: d[i], season: g.season, home_id: g.home_id, away_id: g.away_id, day: day(g.tipoff_utc), book: bookOf(g.close_book) }; })) + '\n');
if (real) {
  const commit = execSync('git rev-parse --short HEAD').toString().trim();
  fs.appendFileSync(LOG, `\n## TEST A — ${new Date().toISOString().slice(0, 16)}Z, commit ${commit}\n\nCommand: node analysis/test-a.js --the-one-look\n\n\`\`\`\n${out}\n\`\`\`\n`);
}
