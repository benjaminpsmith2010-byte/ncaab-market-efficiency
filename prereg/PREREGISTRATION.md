# Pre-registration (DRAFT)

Status: **draft**. It will be frozen by **January 24, 2027** as the GitHub release `prereg-v2`. The release's date and commit are the record of when it was written. Nothing in it changes after that; anything added later is labeled exploratory.


## 1. Questions
**Main:** Does publicly available information add predictive power beyond the closing betting line in NCAA Division I men's basketball?

- **RQ1 (primary):** Does a model built only from public pre-game information (V2) improve on the closing moneyline when blended with it?
- **RQ2 (secondary):** Do 90%+ favorites win more often than the de-vigged closing line implies, and does the answer depend on the de-vig method?
- **RQ3 (secondary):** Is the closing line more accurate than the opening line, and does V2 improve on the opening line?
- **Spread (secondary):** Does V2 pick the side that covers the closing point spread more than 50% of the time, and more than the 52.4% needed to overcome the sportsbook's margin?

## 2. Model V2 (frozen spec)
- Fit only on the training seasons 2023–24 and 2024–25 (10,037 games with a usable closing line). File: `model/v2.json`, produced by `analysis/v2-freeze.js` at commit **[commit hash at freeze]**.
- Inputs, all computed only from games on earlier days: Elo (K = 25, home edge 100, log margin-of-victory multiplier, 50% carried over from the previous season); opponent-adjusted offensive and defensive efficiency (points per 100 possessions) and tempo; four factors (effective field-goal %, turnover rate, offensive rebounding rate, free-throw rate); recent form (last 5 margins vs season average); rest days and back-to-backs; travel distance; share of season minutes from players who did not play in the team's previous game; neutral site; conference game; season record; an early-season term.
- Output: a logistic-regression win probability for the home team, and a linear margin forecast (points) for the spread test.
- **Blend:** logistic(0.80 × logit(market) + 0.20 × logit(V2)). The 0.80 was chosen on the training seasons.
- V1 (records only, k = 10, home edge 0.40) keeps running unchanged as a baseline.
- ESPN's published pre-game probability is **not** part of V2. It is analyzed separately as exploratory.

## 3. Three tests
**Test A — historical holdout: the 2025–26 season.** About 5,500 games with a usable closing line. What was and was not seen on this season, stated exactly: V1, fixed on Dec 9, 2026 and never tuned, was scored on 2025–26 as part of the baseline (its results are public on Edge Desk). Descriptive market statistics for 2025–26 (market Brier, calibration, favorite–longshot gap, spread cover rates) were looked at while building the dataset. No V2 candidate, and no model with fitted settings, was fit, compared or scored on 2025–26; V2's features were computed for 2025–26 games only to carry ratings forward into the live season, and were never compared with outcomes. Every scoring run of the holdout is logged in `journal/holdout-log.md`.

**Test B — live: Jan 25, 2027 (UTC) through the end of the 2027 NCAA tournament.** V2 forecasts are saved before tipoff by the Edge Desk pipeline (refreshes scheduled hourly since Dec 21, 2026; four a day before that) and frozen when the game starts: columns `p_v2_home` and `p_v2_blend_close_home` in `data/forecast-log.csv`, with every input in `data/v2-features.csv`. Live logging started Dec 20, 2026, using the same feature code as this repo (checked: identical features on all 12,535 training games). Games before Jan 25 are a pilot that tests the pipeline and are never pooled into Test B. The scoring script, `analysis/test-b.js`, was written before any test game was played.

**Test C — replication: the full 2027–28 season** (regular season and 2028 tournament). The same frozen V2, the same blend weight and the same rules, logged live by the same pipeline. Elo and ratings carry over from 2026–27 exactly as the model specifies; no weight is refit. Results from early-season games may be reported before the season ends (e.g., for an application deadline), but are labeled interim; the Test C result is the full season.

All three tests use exactly the frozen V2 and are reported whatever they show. Tests A and B pooled are the primary result (section 5). Tests B and C are also reported pooled, as the full live record of V2.

**Start date.** Changed on Dec 24, 2026 from Feb 15 to Jan 25, 2027, before any game from Jan 25 on was played, to add games to Test B and finish Test A earlier. Pilot results for V2 were visible on Edge Desk when the date was changed. They were not the reason for the change, no pilot game counts in Test B, and V2 did not change. The date does not move again.

**What can still change before the freeze.** V2 itself (features, weights, blend weight) does not change between Dec 20, 2026 and the freeze, whatever the pilot games show. Only this written plan can still be edited, and every edit after Dec 20 is listed in the journal with its reason.

**What the June 2027 paper reports.** Tests A and B, their pooled primary result, and the secondary tests on Test B games. Nothing in the paper waits for Test C. Test C and the line-move test are follow-ups that run on their own through 2027–28 and are reported separately afterward; the paper names them as planned follow-ups.

## 4. Sample rules (all three tests)
- Included: men's Division I games (ESPN group 50) with a closing moneyline, a V2 forecast and a final score.
- Excluded, decided in advance: closing lines whose two implied probabilities sum to ≤ 100% or > 125%; lines from non-sportsbook sources (model projections, in-game prices); canceled and postponed games.
- Games with no closing moneyline cannot be scored. In the past three seasons, 18–27% of November and December games had none, but only 14 of 7,418 games from January 25 on. In the live log so far, every such game was against a non-Division I team or had a spread over 30. This affects the pilot and the early part of Test C, and almost none of Test B (`analysis/coverage.js`).
- Market probability: closing moneyline with the margin removed by the Shin method; proportional and power methods reported as robustness checks.

## 5. Primary hypothesis and test
- **H1:** the blend has a lower Brier score than the market alone.
- Statistic: per-game paired difference in squared error (blend − market). Two-sided test at the 5% level with a 95% confidence interval.
- **Primary result: Tests A and B pooled**, computed once, after the 2027 NCAA tournament, whatever Test A shows (`analysis/primary.js`). This is the only test that decides H1.
- **Replication: Test C**, reported on its own with the same statistic, after the 2027–28 season.
- Supporting, never used on their own to claim H1: Test A alone, Test B alone, B and C pooled, and all three pooled.
- **Robustness checks on the primary result** (added Dec 22, 2026; `analysis/primary-robust.js`). Reported next to it; they do not decide H1. (1) The same gain with standard errors that let games sharing a team in the same season, or played on the same day, be correlated. (2) The same gain inside each sportsbook with at least 500 pooled games. If either one points to a different conclusion than the primary interval, the paper says so. On the seasons already seen, (1) widened intervals by about 2% at most and (2) changed no conclusion about V2 (`analysis/dependence.js`).
- Reading: if the interval is entirely below zero (blend better), V2 adds information; if it includes zero, the data cannot tell; if it is entirely above zero, the blend is worse.

## 6. Expected result and power
On the training seasons, the blend improved on the market by +0.00024 and +0.00013 (Brier), neither significant. The per-game difference has a standard deviation of about 0.019, so with 80% power at the 5% level the smallest detectable gain is about 0.0007 for Test A (about 5,500 games), 0.0011 for Test B (about 2,300; the past three seasons had 2,023 to 2,507 usable games from January 25 on), 0.0007 for Test C (about 5,500), 0.0006 for the primary result (A and B pooled, about 7,800), 0.0006 for B and C pooled, and 0.0005 for all three pooled. **A gain the size seen in training will most likely not be statistically detectable**, and I expect H1 to be unsupported or inconclusive. That outcome would still be informative: it bounds how much public information the closing line leaves out.

## 7. Secondary tests
All of these are computed on Test B games by `analysis/secondary.js`, written Dec 21, 2026, before any Test B game. They are supporting results and do not decide H1.

- **RQ2:** for 90%+ favorites, observed win rate minus mean implied probability, with a z-test, under Shin, power and proportional. Two robustness checks (added Dec 20, 2026; `analysis/rq2-robust.js`): (a) the same games under every method (favorites the proportional method puts at 90%+), and (b) a calibration slope using every game, a logistic regression of the favorite winning on logit(implied probability), where a slope above 1 means favorites are underpriced. On the seasons already seen (exploratory), the slopes are 1.17 (proportional), 1.07 (Shin; z = 2.6 against 1) and 0.99 (power). **Confirmatory test:** the same three analyses on Test B games, which no one has seen, repeated on Test C as a follow-up. With about 2,300 games, Test B has roughly a 60% chance of detecting a proportional slope as large as the 1.17 already seen, so an unclear result is quite possible. H2: under the power method the slope is not different from 1 (closing prices are calibrated once the margin is taken mostly from longshots), while under the proportional method it is above 1. Whether Shin leaves a slope above 1 is reported as is. (Comparing slopes across methods is not a test on its own: Shin and power always give favorites more probability than proportional does, so their slopes are lower by construction. The real question is which method produces calibrated probabilities.)
- **RQ3:** Brier of opening vs closing line (paired test); blend of opening line + V2 vs opening line alone.
- **Spread:** share of games where V2's favored side covers the closing spread (pushes excluded), with a 95% interval, against 50% and 52.4%. On training seasons this was 51.3% (50.3–52.3%).
- **Money:** $1 flat bets at the real closing moneyline when the blend beats break-even by 2+ points; ROI with a 95% interval.
- **Line moves (exploratory pattern, tested on new games):** when a moneyline moves more than 0.5 log-odds from open to close, does it move too far?
  - *Already seen.* In 744 such games through Dec 10, 2026, the side the line moved toward won 3.0 points less often than its Shin closing probability (z = −2.62). All of it came from the 311 games where the line moved toward the underdog (−7.0 points, z = −3.71); toward the favorite the gap was −0.2. About 30 patterns had been looked at first, and the underdog split came after that, so these figures are probably too large.
  - *Test.* The same calculation on live games from Dec 22, 2026, written down on Dec 21, before any of them was played. Main version: moves toward the underdog. Two-sided, 5% level, evaluated once, at the end of the 2027–28 season (`analysis/line-moves.js`). Edge Desk shows a running count, which is descriptive and does not change when the test is read.
  - *Power.* About 130 underdog-side games are expected. If the true gap is −7.0 points, the test finds it about two times in three; if it is half that, about one time in five.
  - This does not bear on H1 and is reported whatever it shows.

## 8. What could go wrong
- ESPN's feeds change format or stop listing a sportsbook (the pipeline opens a GitHub issue when a refresh fails).
- The sportsbook behind the closing line changes during the test period.
- A box score is missing for a game, so some V2 inputs fall back to their prior values.

## 9. Holdout use
Copied from `journal/holdout-log.md` at freeze time: **[none so far]**.
