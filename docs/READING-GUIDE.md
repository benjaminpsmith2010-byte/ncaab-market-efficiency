# Reading guide

These are the papers the project builds on, in the order I'd read them. Each note says what the paper is about, why it matters for this project, and what to look for while you read. Read the papers themselves. These notes are a map, not a substitute, and every claim in the paper has to come from your own reading.

## 1. Paul and Weinbach (2005), "Market efficiency and NCAA college basketball gambling," *Journal of Economics and Finance* 29(3)

This is the classic starting point for college basketball betting markets. Using point spreads from the late 1990s and early 2000s, the authors could not reject the idea that the market is efficient overall, but they found that big favorites won more often than the odds implied. It matters because it is the result your RQ2 talks back to, and because it shows what a standard efficiency test looks like. While reading, notice that they use point spreads and simple betting-strategy tests rather than probabilities and Brier scores, which is one way your approach differs.

## 2. Berkowitz, Depken and Gandar (2017), "A favorite-longshot bias in fixed-odds betting markets: Evidence from college basketball and college football," *Quarterly Review of Economics and Finance* 63

This is the closest published paper to your RQ2, so it is the most important one to read carefully. It uses moneylines, the same kind of odds you use, and finds a favorite–longshot bias in college basketball. Look closely at how they turn odds into probabilities. If they use the simple proportional method, your finding that the bias mostly disappears under Shin or power speaks directly to their result. Write down their sample years, their sportsbooks and their exact test, because your paper will need to compare against them line by line.

## 3. Berkowitz, Depken and Gandar, UNC Charlotte working paper 2016-006 (on choosing how to convert odds into probabilities)

The same authors wrote a working paper on how a favorite–longshot bias should affect the method used to turn odds into probabilities. That means the general idea behind RQ2, that the method matters, is already in the literature. Your contribution therefore has to be stated carefully: a direct comparison of the three methods on modern legal-era college basketball data, with the size of the bias under each method and a test on later data. Read this before you claim anything is new, and cite it.

## 4. Štrumbelj (2014), "On determining probability forecasts from betting odds," *International Journal of Forecasting* 30(4)

This paper compares ways of removing the bookmaker's margin across several sports and finds that Shin's method gives the most accurate probabilities overall. It is your main justification for using Shin as the primary method. Note which sports and markets it covered; college basketball moneylines were probably not among them, which is part of why your result adds something.

## 5. Clarke, Kovalchik and Ingram (2017), "Adjusting bookmaker's odds to allow for overround," *American Journal of Sports Science* 5(6)

A short, readable paper introducing the power method you use as your second robustness check. It explains in plain terms why bookmakers usually take more of their margin from long shots than from favorites, which is the intuition behind why the proportional method can create a fake bias. This is the easiest paper on the list; read it early.

## 6. Shin (1993), "Measuring the incidence of insider trading in a market for state-contingent claims," *Economic Journal* 103(420)

The original paper behind the Shin method. The math is harder, so focus on the idea: if some bettors know more than everyone else, the bookmaker protects himself by making long shots worse value, and the method works backward from the odds to undo that. For a two-team game the result is simple: it is the same as taking half the margin off each side. Hegarty and Whelan (2024, UCD working paper) argue the model describes modern markets poorly, which is worth knowing if anyone asks whether Shin's "insider share" means anything.

## 7. Brier (1950) and Murphy (1973)

Brier introduced the score you use to grade forecasts; Murphy showed how to split it into reliability (are the probabilities honest?) and resolution (does the forecast tell games apart?). You only need the main idea of each, but you should be able to explain both in one sentence without notes.

## 8. Borghesi and Dare (2009), *Finance Research Letters* 6(3)

Rick's paper with Bill Dare, which he sent you. It uses closing spreads and totals together to work out how many points the market expected each team to score, and tests whether point shaving explains favorites winning without covering. Read it before you write to Rick in January. It is also the paper to attempt a small replication of, as you told Professor Sinclair you would.

## 9. Berkowitz, Depken and Gandar (2015), "Information and accuracy in pricing," *Journal of Financial Markets* 25

Tests whether college basketball lines get more accurate when more betting markets exist for the same game. Useful background for RQ3 (what the market learns), and another example of how economists frame betting markets as information markets.

## 10. Snowberg and Wolfers (2010), "Explaining the favorite–long shot bias: Is it risk-love or misperceptions?," *Journal of Political Economy* 118(4)

The best-known paper on why the favorite–longshot bias exists at all. Read the introduction and conclusion. It gives you the "why it matters" framing for RQ2: if the bias is partly an artifact of how probabilities are computed, the debate about its causes has to account for that.

## 11. Borghesi (2015), "Informed traders and balanced books," *Journal of Prediction Markets* 9(2)

Another paper by Rick, and the closest one to the line-move question. According to its abstract, it uses prices from a betting exchange to study how NBA and NFL contracts move before the game, and finds that those moves predict later contract values. That points the other way from the pattern in your data, where big moves toward underdogs look too large. Read it before you email him, and look for how he measures a price move and what he compares it with.

## 12. Moskowitz (2021), "Asset pricing and sports betting," *Journal of Finance* 76(6)

The best-known paper on whether betting lines move too far. It covers professional leagues, not college basketball. In a 2013-era working version, about half of the open-to-close move in NBA spreads and totals was reversed by the game's result. The same measure in your moneyline data is about 9%, with too much noise to rule out zero. Look for how he separates overreaction from plain noise in prices.

## 13. Krieger and Fodor (2013), "Price movements and the prevalence of informed traders," *Journal of Economics and Business* 68

Line moves in college basketball specifically. The abstract says moves are more likely to reflect real information in low-profile games, the ones with no power-conference team. That gives you a split you could decide on in advance: do big moves overshoot more in high-profile games?

## What this reading changes

After this reading, the honest way to describe RQ2 is: earlier work found a favorite–longshot bias in college basketball moneylines, and other work has argued that the method used to remove the margin matters; this project measures how much of the bias survives each method on 2023–2027 data and checks it on later games. That is a modest but real contribution, and it is much safer than claiming a discovery.
