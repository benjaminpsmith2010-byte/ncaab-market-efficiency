# 2026-12-22 — related games and one-sportsbook checks

Work done by Claude, after Ben shared an outside AI review of the project summary. Exploratory, on seasons already seen. V2 was not scored on 2025-26.

- **Related games.** Standard errors that let any two games sharing a team in the same season, or played on the same day, be correlated are 0% to 2% larger than the plain ones (largest single version: 5%, same day, V2 training). No conclusion changes. Clustering by season is not possible in a useful way: there are only four seasons.
- **One sportsbook at a time.** V1's blend is worse than the market at all four books (not significant at Caesars, 1,155 games). V2's blend can't be told apart from the market at any book. The proportional slope is above 1 at every book, clearly at DraftKings and ESPN BET, not clearly at Betfair or Caesars. The power slope is not different from 1 at any book. **Shin's leftover bias is clear only at DraftKings** (1.11, z = 2.9; ESPN BET 1.08, z = 1.8; Betfair 1.00; Caesars 1.05).
- Script: `analysis/dependence.js`. Output: `results/dependence.txt`.
- **Open for Ben:** add both checks to the pre-registration before Feb 14 as robustness checks on the main result.
