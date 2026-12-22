# 2026-12-22 — home/away flips at neutral-site games (data fix)

Work done by Claude at Ben's request. Ben said yes to fixing it as long as it fixes a real problem in the research.

## What was wrong
- At some neutral-site games, ESPN switches which team it calls home between the pre-game slate and the final result. The live log kept the pre-game teams (and the forecasts made for them) but stored the final score and the opening and closing lines the other way round. So the market, the model and V2 were being scored against the wrong winner in those games.
- Example: Auburn vs Middle Tennessee, Dec 15 (Rocket City Classic). Auburn won 87–64, but the log had the home team, Auburn, losing.
- Edge Desk's box score file had the same flip for these games, so their team stats were filed under the wrong team. Those stats feed V2's ratings for later games.

## How it was checked
- Truth used: each player's points, which ESPN files under his own team id. A game counts as flipped only if both teams' player totals equal the stored score reversed.
- **11 of 537 finished live games were flipped, Dec 12–22, all at neutral sites** (about 1 in 6 of the 62 neutral-site live games). One more game couldn't be checked. Auburn–Middle Tennessee was also checked against a published result.
- Backfill (Nov 1 – Dec 9) and the three past seasons: no flips. They are built from one read after the game, so names, scores and lines always agree.

## What changed (Edge Desk commit da5617b)
- `scripts/forecast-log.js`: results are now matched to each row by team id. A reversed result is flipped back: scores, opening and closing moneylines, and the sign of the home spread.
- `scripts/boxscores.js`: box stats go to each side by team id. ESPN's pre-game home win % is flipped when ESPN's home team is the row's away team.
- `scripts/fix-neutral-flips.js`: one-off repair of the 11 games in `forecast-log` and `box-ncaam-2027`. A test for the flip was added.
- `data/forecast-log.csv` here was copied from Edge Desk right away so the two repos agree. The twice-daily sync would have brought it over anyway.

## What did not change
- V2 (`model/v2.json`), its blend weight and every saved pre-game forecast, including the V2 forecasts for Tulsa–San Francisco, Santa Clara–Boise State and Texas Tech–Duke. Those three were made with ratings that used a few wrong box scores. They stay as saved because they are the record of what was forecast before tipoff. All three are pilot games, and none are in Test A or Test B.
- Snapshots, records, the rebuilt seasons, the pre-registration and all scoring scripts.

## Why it matters
- Conference tournaments and the NCAA tournament are played at neutral sites, so most Test B games are exposed to this. It is fixed before Feb 15.

## Next
- Ben: mention in the Data section that results are matched to teams by team id, and that 11 pilot games were corrected on Dec 22.
- Watch the first neutral-site games after this fix to confirm the flip check works on new results.
