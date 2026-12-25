// reruns every analysis in the project, in order, and saves each one's output to results/.
// the 2025-26 holdout is NOT run here; it is run once, after the pre-registration is frozen,
// with: node analysis/model-lab.js --holdout (logged in journal/holdout-log.md).
//
// run: node analysis/run-all.js

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const steps = [
  ['score', 'analysis/score.js'],             // live log + this season: Brier, paired test
  ['calibration', 'analysis/calibration.js'], // calibration table
  ['history', 'analysis/history.js'],         // all seasons, market vs V1
  ['devig', 'analysis/devig.js'],             // RQ2: three de-vig methods
  ['model-lab', 'analysis/model-lab.js'],     // V2 candidates, training seasons
  ['v2-search', 'analysis/v2-search.js'],     // Elo grid
  ['v2-rich', 'analysis/v2-rich.js'],         // full V2, cross-season, blends
  ['v2-freeze', 'analysis/v2-freeze.js'],     // writes model/v2.json
  ['v2-markets', 'analysis/v2-markets.js'],   // spread and money tests
  ['rq2-robust', 'analysis/rq2-robust.js'],   // sub-question 3: same games, calibration slopes
  ['coverage', 'analysis/coverage.js'],       // which games have no closing line
  ['line-moves', 'analysis/line-moves.js'],   // exploratory: do big moves go too far?
  ['dependence', 'analysis/dependence.js'],   // related games + one sportsbook at a time
  ['test-a-dry', 'analysis/test-a.js --dry-run'], // Test A plumbing on a training season (the real run is once, after the Jan 24 freeze)
  ['primary-dry', 'analysis/primary.js --dry-run'],
];
const root = path.join(__dirname, '..'), out = path.join(root, 'results');
fs.mkdirSync(out, { recursive: true });
for (const [name, file] of steps) {
  process.stdout.write(`${name.padEnd(12)} `);
  const t = Date.now();
  try {
    const text = execFileSync('node', file.split(' '), { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 });
    fs.writeFileSync(path.join(out, name + '.txt'), text);
    console.log(`ok (${((Date.now() - t) / 1000).toFixed(0)}s) -> results/${name}.txt`);
  } catch (e) {
    console.log('FAILED'); console.log(e.stdout || e.message); process.exitCode = 1;
  }
}
