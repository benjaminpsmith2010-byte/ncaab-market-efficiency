# 2026-12-22 — related games and one-sportsbook checks

Work done by Claude, after Ben shared an outside AI review of the project summary. Exploratory, on seasons already seen. V2 was not scored on 2025-26.

- **Related games.** Standard errors that let any two games sharing a team in the same season, or played on the same day, be correlated are 0% to 2% larger than the plain ones (largest single version: 5%, same day, V2 training). No conclusion changes. Clustering by season is not possible in a useful way: there are only four seasons.
- **One sportsbook at a time.** V1's blend is worse than the market at all four books (not significant at Caesars, 1,155 games). V2's blend can't be told apart from the market at any book. The proportional slope is above 1 at every book, clearly at DraftKings and ESPN BET, not clearly at Betfair or Caesars. The power slope is not different from 1 at any book. **Shin's leftover bias is clear only at DraftKings** (1.11, z = 2.9; ESPN BET 1.08, z = 1.8; Betfair 1.00; Caesars 1.05).
- Script: `analysis/dependence.js`. Output: `results/dependence.txt`.
- **Open for Ben:** add both checks to the pre-registration before Feb 14 as robustness checks on the main result.

## Later the same day: plan edits (Ben approved adding the two checks)
1. Both checks are now in section 5 as robustness checks on the primary result. `analysis/primary-robust.js` runs them by itself after the primary result. `test-a.js` now also saves per-game results so they can be calculated; its scoring did not change (dry run identical).
2. **Correction: Test B is about 1,400 games, not 2,250.** The earlier figure was an unchecked estimate. Past seasons had 1,309, 1,494 and 1,344 usable games from February 15 on. Smallest detectable gain for Test B alone goes from 0.0011 to 0.0014; for the primary result (about 6,900 games) it stays about 0.0006. The favorite-bias confirmation on Test B now has about a 40% chance of detecting a slope of 1.17, not 60%.
No Test A or B game had been scored. V2 did not change.
