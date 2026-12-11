# Pre-registration (DRAFT)

Status: **draft**. It will be frozen by **February 14, 2027** as the GitHub release `prereg-v2`, before the test period starts. The release's date and commit are the proof of when it was written. After that, this file does not change; anything added later is labeled exploratory.

Items marked **[decide]** are still open.

## 1. Questions
**Main:** Does publicly available information add predictive power beyond the closing moneyline in NCAA Division I men's basketball?

- **RQ1 (primary):** Does model V2, built only from public pre-game information, improve on the closing line when blended with it?
- **RQ2 (secondary):** Do 90%+ favorites win more often than the de-vigged closing line implies?
- **RQ3 (secondary):** Is the closing line more accurate than the opening line, and does V2 improve on the opening line?

## 2. Test period and sample
- Games tipping off from **Feb 15, 2027** through the end of the 2027 NCAA tournament (men's Division I, ESPN group 50).
- Included: games with a closing moneyline, a V2 forecast frozen before tipoff, and a final score.
- Excluded, decided in advance: closing lines whose two implied probabilities sum to ≤100% or >125%; lines from non-sportsbook sources (model projections, in-game prices); canceled and postponed games.

## 3. Forecasts
- **Market:** closing moneyline, margin removed with the Shin method. Proportional and power methods reported as robustness checks.
- **Model V2:** **[decide]** exact specification and settings. Chosen only on 2023–24 and 2024–25 with `analysis/model-lab.js`; checked on the 2025–26 holdout as listed in `journal/holdout-log.md`.
- **Blend:** log-odds average with market weight **[decide; V1 used 0.70]**.
- V1 (records only, k = 10, home edge 0.40) keeps running unchanged as a baseline.

## 4. Primary hypothesis and test
- H1: the blend (market + V2) has a lower Brier score than the market alone.
- Test: per-game paired difference in squared error (blend − market), two-sided, 5% level, with a 95% confidence interval.
- If the interval is entirely below zero, V2 adds information. If it includes zero or is above zero, it does not.

## 5. Secondary tests
- RQ2: for 90%+ favorites (Shin), observed win rate minus mean implied probability, with a z-test; also reported under proportional and power.
- RQ3: Brier of opening vs closing line (paired test); blend of opening line + V2 vs opening line alone.

## 6. What I expect, and why
Over 17,000 past games the closing line beat every model I tried. V2 should be a better standalone forecaster than V1, but I expect the closing line to already contain the same information, so H1 will most likely not be supported. If the favorite–longshot gap is real, it should be small under Shin and close to zero under power.

## 7. What could go wrong
- ESPN's odds feed changes format or stops listing a book mid-season (the pipeline opens a GitHub issue if a refresh fails).
- The sportsbook behind the closing line changes during the test period.
- Fewer games than expected (about 2,000–2,500 likely), making the intervals wide.

## 8. Holdout use
Every run of the 2025–26 holdout is listed in `journal/holdout-log.md` and will be copied here when this file is frozen.
