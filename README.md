# Does a record-based model know anything the betting market doesn't?

**A research project by Ben Smith, Georgetown Prep.** Men's college basketball (NCAA Division I), 2026-27 season.

## Question

Does a forecast built only from each team's win-loss record add information beyond the closing betting line? If blending the model into the market's price lowers forecast error on games the model was never fit to, the model carries information the market didn't price in. If it doesn't, that's evidence the closing line already reflects everything the model knows.

The project was suggested by Prof. Rick Borghesi (University of South Florida), building on Borghesi & Dare (2009).

## What's here

| folder | contents |
|---|---|
| `data/` | the data, copied twice a day from the collector in [Edge Desk](https://github.com/benjaminpsmith2010-byte/Edge-Desk). Column guide: `data/README.md` |
| `analysis/` | `score.js` (the main test), `calibration.js` (market calibration). Plain Node, no installs |
| `prereg/` | the pre-registration: the exact model, test and hypotheses, committed before the test period starts |
| `paper/` | the paper (LaTeX) |
| `journal/` | dated research journal: what was done, decided and why |

## Run it

```
node analysis/score.js        # main test
node analysis/calibration.js  # market calibration table
```

## Timeline

| date | milestone |
|---|---|
| Dec 2026 | data collection running; backfill of Nov 1 – Dec 8 games |
| Jan 24, 2027 | pre-registration frozen (V2 itself frozen Dec 20, 2026) |
| Jan 25 – early Apr 2027 | test period (games v2 has never seen) |
| May 4, 2027 | full draft |
| Jun 30, 2027 | final paper |

## How the data were made

Live forecasts are saved before tipoff, and the commit history of `data/` shows when. Backfilled games (Nov 1 – Dec 8) were rebuilt afterward from ESPN results and DraftKings closing lines, and are kept separate (`source = backfill`).

## AI use

This project uses AI (Claude) for code, analysis and study design. The paper is written by the author and includes a full AI statement. The question was suggested by Prof. Rick Borghesi.

## Past seasons
`data/history/` holds 2023-24, 2024-25 and 2025-26 (opening + closing lines, pre-game records, model forecast, result), rebuilt with Edge Desk's backfill script. `node analysis/history.js` scores every season and checks heavy favourites.

## Building V2
`node analysis/model-lab.js` scores candidate models (V1, scoring margin, margin adjusted for opponents, Elo with margin of victory) on the training seasons 2023-24 and 2024-25 only. Ratings use only games from earlier days. The 2025-26 holdout runs only with `--holdout`, and every run is logged in `journal/holdout-log.md`.

## Reproduce everything

```
node analysis/run-all.js
```

Reruns every analysis on the training data and saves the output to `results/`. About 2 minutes. The 2025–26 holdout is not touched; it is scored once, after the pre-registration is frozen (`node analysis/model-lab.js --holdout`, logged in `journal/holdout-log.md`).

## Key files
- `prereg/PREREGISTRATION.md` — the plan: frozen V2, three tests, one primary result
- `model/v2.json` — the frozen V2 model
- `analysis/test-a.js`, `analysis/test-b.js` — the pre-registered tests (A: one look at 2025–26 after the Jan 24 freeze; B and C: live games), written before any test game was scored
- `analysis/rq2-robust.js` — sub-question 3 robustness
- `analysis/coverage.js` — which games have no closing line
- `analysis/line-moves.js` — exploratory: do big line moves go too far?
- `prereg/PROPOSED-EDITS.md` — edits made to the plan on Dec 21, with reasons
- `analysis/primary.js`, `analysis/secondary.js` — the main result and the supporting tests on Test B (run once in April 2027)
- `analysis/primary-robust.js`, `analysis/dependence.js` — robustness: related games, one sportsbook at a time
- `test/analysis.test.js` — checks that run on every push
- `paper/main.tex` — paper outline (section prompts only)
- `docs/READING-GUIDE.md` — papers to read, in order
- `docs/ZENODO.md`, `docs/MENTOR.md` — next steps

## License
- **Code** (`analysis/`, `test/`, `.github/`): MIT, see `LICENSE`.
- **Data, model and results** (`data/`, `model/`, `results/`): CC BY 4.0, see `LICENSE-DATA`. Credit: Ben Smith, with a link to this repository. This covers the compiled dataset and the forecasts. Scores and odds originally come from ESPN and the sportsbooks it lists, and their own terms still apply to that source material.
- **Everything else**, including the paper (`paper/`) and the plans and notes (`prereg/`, `journal/`, `docs/`): all rights reserved for now.
