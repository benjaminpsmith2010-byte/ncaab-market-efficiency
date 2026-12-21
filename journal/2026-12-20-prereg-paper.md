# 2026-12-20 — pre-registration rewrite, paper outline, replication

- Rewrote the pre-registration around two tests: (A) the untouched 2025-26 season, scored once; (B) live games from Feb 15, 2027. V2 spec points to model/v2.json; blend 0.80 market.
- Power note: a gain the size seen in training (+0.0001 to +0.0002 Brier) won't be detectable. Expected result: inconclusive. Still useful as a bound.
- Reading guide written. Important: Berkowitz, Depken & Gandar (2017) already found a favorite-longshot bias in college basketball moneylines, and their working paper discusses how method choice matters. RQ2 must be framed as measuring how much of the bias survives each method on recent data, not as a discovery.
- Paper outline rewritten as prompts only. Added 10 references.
- analysis/run-all.js reruns everything (no holdout) in ~2 min.

## Later: V2 live on Edge Desk
- Copied the V2 feature code into Edge Desk (scripts/v2.js). Checked: identical features to analysis/v2-rich.js on all 12,535 training games; the "upcoming game" path matches the historical path exactly on 326 games across 4 test days.
- Each refresh now collects box scores for newly finished games, then forecasts every upcoming game. First run: 71 games forecast; 463 box scores added.
- analysis/test-b.js written now, before any test game. Pilot (before Feb 15) reported separately.

- Added Test C (Dec 20): frozen V2 on all of 2027-28, pre-registered before any 2027-28 game. Power: B+C pooled detects ~0.0005.
