# Pre-Token Radar

![token-radar-01](https://make.fun/badge/token-radar-01.svg)
![rank](https://make.fun/badge/token-radar-01/romafitos/token-radar-01-v3/rank.svg)
![reward](https://make.fun/badge/token-radar-01/romafitos/token-radar-01-v3/reward.svg)

An entry for make.fun's [token-radar-01](https://make.fun/bounty/token-radar-01) bounty. It reads DefiLlama's sealed snapshot, finds the
protocols that record no token, ranks them by an implied value and gives each one a costed farm plan.

## What it does

- `ledgerOf()` puts every snapshot protocol into exactly one group: ranked (watchlist, off-list above
  the floor, early below it), token trades (priced comps), token recorded with no usable cap, or set
  aside by the watchlist's own rule (bridge, exchange, liquid staking, version or wrapped name).
- `launchValue()` is a size curve, ln(cap) against ln(TVL), fitted robustly (Tukey bisquare) on the tokens that trade.
- `launchOdds()` is a logistic fit on 525 peers (all but bridges, exchanges, liquid staking; held-out AUC and Brier shown): how often a protocol like this one records a token,
  given how long it has been listed, its size and its 7-day TVL growth.
- `impliedValue()` = launch value x launch odds. The detail view splits it into one multiplier per input.
- Every candidate term goes through two held-out tests (leave-one-out or ten-fold, and walk-forward by
  listing date). A term stays only if both improve; the page prints the whole record, kept or not.
- `farmPlan()` writes ten steps per protocol on its cheapest listed chain (`chainCosts()`), each with a
  dollar cost and minutes, an exit rule, and a verdict net of gas, a capital charge and a loss reserve,
  with break-even ticket, break-even drop share and a share-by-ticket grid.
- `allocate()` answers "where would $1,000 / $5,000 / $25,000 go" from the plans themselves.

## One model file

`dashboard/radar.js` is the only place the model lives. `main.ts` runs it in a `node:vm` context to write
`/output/board.json`; the page runs the same file in the browser on the raw snapshot (`/output/data.js`)
and checks its own checksum against the one `main.ts` wrote (`checkBoard()`).

## Run it

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input path/to/snapshot.json

Node 22 or newer, standard library only, no network. Two runs give byte-identical output: the bootstrap
uses a fixed seed. `tools/shoot.mjs` renders the three screenshots from a built output.

Assumptions (drop share, capital charge, loss reserve per category, gas per chain) are constants at the top
of `radar.js` and are printed next to the numbers they move. Implied values are this entry's claim, not
make.fun's, and a protocol that records no token may still have one.
