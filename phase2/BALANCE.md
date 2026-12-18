# Bot balance

Ten three-round matches per run. Same bot planner as the keeper, Rust rules, rotating styles, fixed pairing seeds, sequential seat batches. Rollup ordering and VRF will vary.

## Original

| Match | Winner | Style | Score | Eliminated |
|---|---|---|---|---|
| 1 | Taiwan | Builder | 4250 | None |
| 2 | Taiwan | Trader | 3740 | None |
| 3 | Taiwan | Hoarder | 4660 | India, Saudi Arabia |
| 4 | Taiwan | Builder | 4750 | None |
| 5 | Taiwan | Trader | 3970 | Brazil |
| 6 | Japan | Builder | 4920 | None |
| 7 | Taiwan | Builder | 5170 | USA |
| 8 | Japan | Hoarder | 4680 | None |
| 9 | Japan | Builder | 4550 | None |
| 10 | Taiwan | Builder | 4810 | None |

## Cap the last chip purchase at 100

Chip producers won 10/10 while bots kept bidding up the liquidation value of their inventories. Limit bot purchases for Tech to 100 per chip. No changes to human prices or program rules. The revised sample had no eliminations versus four in the original. Energy producers still have an advantage in this small sample.

| Match | Winner | Style | Score | Eliminated |
|---|---|---|---|---|
| 1 | USA | Hoarder | 4255 | None |
| 2 | Saudi Arabia | Trader | 3601 | None |
| 3 | USA | Trader | 3970 | None |
| 4 | USA | Hoarder | 4005 | None |
| 5 | USA | Builder | 3029 | None |
| 6 | USA | Trader | 3570 | None |
| 7 | Taiwan | Builder | 3320 | None |
| 8 | Japan | Hoarder | 3930 | None |
| 9 | Japan | Builder | 3415 | None |
| 10 | USA | Hoarder | 4000 | None |

## Final planner

The live run exposed contention when several bots bought at once. Count earlier planned buys when reserving cash and submit purchases in order. Of the 90, 100, 110 and 120 chip caps checked on these seeds, 110 spread wins across six nations and all three styles. This is a tuning sample, not an independent estimate of win rates. No one was eliminated in these ten runs. The separate initial live bot match eliminated Brazil and Japan won.

| Match | Winner | Style | Score | Eliminated |
|---|---|---|---|---|
| 1 | USA | Hoarder | 3530 | None |
| 2 | Saudi Arabia | Trader | 3501 | None |
| 3 | USA | Trader | 3415 | None |
| 4 | USA | Hoarder | 3280 | None |
| 5 | China | Hoarder | 3555 | None |
| 6 | Japan | Builder | 3465 | None |
| 7 | Taiwan | Builder | 3320 | None |
| 8 | India | Trader | 4045 | None |
| 9 | Japan | Builder | 3155 | None |
| 10 | USA | Hoarder | 3995 | None |
