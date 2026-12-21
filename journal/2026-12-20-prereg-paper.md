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

## Audit (Dec 20–21)
- Power numbers corrected using the training per-game sd (0.019): 80%-power detectable gain ≈ 0.0007 (A), 0.0011 (B), 0.0007 (C), 0.0006 (B+C), 0.0005 (all).
- Sub-question 3 robustness (rq2-robust.js): same games under every method gives +2.5 / +0.9 / −0.3 pts; calibration slopes 1.17 / 1.07 (z 2.6) / 0.99. So Shin removes ~60% of the bias, not "most"; power leaves prices calibrated. Cross-method slope comparison is partly mechanical, so H2 tests calibration under each method instead.
- Wrote test-a.js (frozen V2, one look after Feb 14, logged; refuses earlier or twice). Ran only --dry-run on 2024-25.
- Live tests now apply the same line-sum exclusion as training (test-b.js, Edge Desk summary).
- Prereg now states exactly what was seen on 2025-26: the V1 baseline was scored there; no V2 candidate or fitted model was.
- run-all briefly re-ran v2-freeze, which rewrote model/v2.json's date field (weights identical). Restored the Dec 20 file 24 seconds later (commits 295aeff → b01b1b7); v2-freeze now only verifies the frozen file reproduces exactly.
