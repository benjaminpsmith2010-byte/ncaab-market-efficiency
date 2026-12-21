# Edits to the pre-registration, Dec 21, 2026

**All four are now in the draft plan.** Written with AI help; Ben asked Claude to choose the best options and apply them. Any of them can still be changed before the freeze on February 14, 2027, except that the line-move test is only "written in advance" for games played after Dec 21. V2, its weights and the 0.80 blend do not change in any of them. The proposals are kept below as they were written.

## 1. Fix wording that is out of date (sections 3 and 4)
- Section 3 says "four refreshes a day." Refreshes have been scheduled hourly since Dec 21, because GitHub was starting them 3 to 5 hours late.
- Section 4 is titled "both tests." There are now three.

## 2. Say which games have no closing line (section 4)
Proposed sentence: "In the past three seasons, 18–27% of November and December games had no closing moneyline, but only 6 of 4,423 games from February 15 on. Missing lines are games against non-Division I teams and games with spreads over 30, so they affect the pilot and the early part of Test C, and almost none of Test B."
Source: `analysis/coverage.js`.

## 3. Name one primary result (section 5)
Tests A, B, C and the pooled test each get a 5% test of H1, which gives four chances at a false positive. Options:
- (a) make the pooled A+B+C result the single primary test and the others supporting, or
- (b) keep all four and use a Holm correction.

**Chosen: neither. Tests A and B pooled are the primary result, and Test C is a separate replication.** It is ready in April 2027, before the paper and fall applications, and it can detect a gain of about 0.0006, against 0.0005 for all three pooled. Keeping C separate also makes it a clean replication.

The reasoning on the original options: option (a) has the most power, but it isn't final until spring 2028. If a result is needed for applications in fall 2027, Tests A and B would be reported then as interim.

## 4. Add the line-move question as exploratory (new part of section 7)
**Question.** When a moneyline moves a lot between open and close, does it move too far?

**What was already seen.** In 744 games through Dec 10, 2026 with moves over 0.5 log-odds, the side the line moved toward won 3.0 points less often than its closing price implied (z = −2.62; 95% interval clustered by day, −5.4 to −0.8). It came entirely from the 311 games where the line moved toward the underdog (−7.0 points, z = −3.71). Where it moved toward the favorite there was no gap (−0.2). About 30 patterns were looked at before this one, and the underdog split came after that, so these numbers are probably too big.

**Proposed test.** The same calculation, cutoff 0.5, on live games from Dec 22, 2026. Main version: moves toward the underdog. Two-sided, 5% level, evaluated once, at the end of the 2027–28 season.

**Power.** Past seasons had 19 to 41 underdog-side moves from Dec 22 on, and about 90 in a full season. That gives roughly 130 by spring 2028. If the true gap is −7.0 points, the test finds it about two times in three. If it is half that, about one time in five. This season alone can't answer the question.

**Why it's worth asking.** Moskowitz (2021) finds that moves from open to close partly reverse in professional sports. Across all 17,041 games here, the result takes back about 9% of the move (SE 9%), which can't be told apart from zero. College basketball isn't in his sample.
