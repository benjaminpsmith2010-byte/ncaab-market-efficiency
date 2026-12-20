# 2026-12-20 — pre-registration rewrite, paper outline, replication

- Rewrote the pre-registration around two tests: (A) the untouched 2025-26 season, scored once; (B) live games from Feb 15, 2027. V2 spec points to model/v2.json; blend 0.80 market.
- Power note: a gain the size seen in training (+0.0001 to +0.0002 Brier) won't be detectable. Expected result: inconclusive. Still useful as a bound.
- Reading guide written. Important: Berkowitz, Depken & Gandar (2017) already found a favorite-longshot bias in college basketball moneylines, and their working paper discusses how method choice matters. RQ2 must be framed as measuring how much of the bias survives each method on recent data, not as a discovery.
- Paper outline rewritten as prompts only. Added 10 references.
- analysis/run-all.js reruns everything (no holdout) in ~2 min.
