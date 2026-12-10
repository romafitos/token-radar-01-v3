/* radar.js: the whole model, one file. ledgerOf groups all snapshot protocols; impliedValue = launchValue (TVL)
 x launchOdds (years listed, 7-day growth); farmPlan costs a playbook per kind; sizePlan picks the ticket.
 main.ts runs it in Node for board.json and the page runs it again from the snapshot. No names are hardcoded. */
(function (root) {
'use strict';

// Stated assumptions, printed next to the numbers they move.
const ASSUME = {
  tbill: 0.04, keptYield: 0.02, // capital charge = 4% T-bill less 2% yield kept
  dropShare: 0.10,    // share of a launch handed to farmers (shareSweep: 5-30%)
  horizonWeeks: 24,   // hold 24 weeks (slider 2-26)
  hourly: 25,         // FARM = net clears $25 for every hour of your time
  windowCapDays: 180, // a drop counts dollar-days over one 180-day season
  trendCap: 0.10,     // 7-day trend carried into pool size: <=10%/week, 4 weeks
  refits: 200,        // bootstrap refits: rank ranges, standard errors
};

// STATED ASSUMPTION, not live: [gas/tx $, USDC entry $, minutes, route: cex = exchange, bridge = from Arbitrum].
const CHAIN = {
  Ethereum: [3.2, 3, 15, 'cex'], Arbitrum: [0.06, 0.8, 10, 'cex'], Base: [0.04, 0.5, 10, 'cex'],
  Optimism: [0.06, 0.8, 10, 'cex'], Polygon: [0.03, 0.8, 10, 'cex'], Binance: [0.1, 0.8, 10, 'cex'],
  Solana: [0.02, 1, 5, 'cex'], Avalanche: [0.15, 1, 10, 'cex'], Tron: [1.5, 1, 10, 'cex'],
  Sui: [0.03, 1, 10, 'cex'], Aptos: [0.02, 1, 10, 'cex'], Plasma: [0.01, 1, 10, 'cex'],
  Mantle: [0.05, 1, 10, 'cex'], Linea: [0.08, 1, 10, 'cex'], Sei: [0.02, 1, 10, 'cex'],
  TON: [0.05, 1, 10, 'cex'], Ripple: [0.01, 1, 10, 'cex'], Bitcoin: [2.5, 4, 45, 'cex'],
  Sonic: [0.03, 1.5, 15, 'bridge'], Monad: [0.03, 1.5, 15, 'bridge'], Berachain: [0.05, 1.5, 15, 'bridge'],
  Scroll: [0.08, 1.5, 15, 'bridge'], Unichain: [0.03, 1.5, 15, 'bridge'], 'Hyperliquid L1': [0, 1, 10, 'bridge'],
  'zkSync Era': [0.08, 1.5, 15, 'bridge'], Ink: [0.03, 1.5, 15, 'bridge'], Katana: [0.03, 1.5, 15, 'bridge'],
};
const OTHER_CHAIN = [0.25, 2.5, 20, 'bridge'];

// BOOK: farmPlan's playbook per kind [enter, txs, minutes, loss reserve/yr, weekly check, stop rule, exit, exit days].
// FAMILY maps each snapshot category to a kind.
const BOOK = {
  lend: ['Supply USDC to the main market, borrow USDT worth 20% and hold it: health factor about 4 (approve + supply + borrow)', 3, 15, 0.015,
    'check the health factor and USDC utilisation', 'repay the USDT at once if the health factor falls under 2.0 or utilisation tops 95% (withdrawals stall)', 'Repay the USDT and withdraw the USDC (2 tx)', 0],
  dex: ['Swap half to USDT, add USDC/USDT liquidity in a ±0.5% range (swap + approve + add)', 3, 20, 0.02,
    're-centre the range if price has left it (2 tx)', 'pull the liquidity if either stablecoin trades under $0.99', 'Remove the liquidity and swap back to USDC (2 tx)', 0],
  vault: ['Deposit into its largest USDC vault, note the share price (approve + deposit)', 2, 10, 0.02,
    'compare the vault share price with last week', 'withdraw if the share price falls in a week or a withdrawal queue appears', 'Redeem the vault shares (1-2 tx)', 0],
  cdp: ['Deposit USDC collateral, mint its stablecoin at 40% of the limit, ratio about 250% (approve + deposit + mint)', 3, 15, 0.02,
    'check the collateral ratio and the stablecoin price', 'repay half the mint if the ratio falls under 200% or the stablecoin trades under $0.99', 'Repay the mint and withdraw the collateral (2-3 tx)', 0],
  rwa: ['Pass its identity check (1-3 days), mint the token with USDC at net asset value (approve + mint)', 2, 40, 0.01,
    'check the posted net asset value', 'redeem if the token trades over 1% under net asset value or redemptions pause', 'Request redemption at net asset value (queues take days)', 5],
  synth: ['Mint its dollar with USDC at par and stake it (approve + mint + stake)', 3, 15, 0.03,
    'check the peg holds within 0.5%', 'unstake and sell if its dollar trades under $0.995 for a day', 'Unstake (cooldown) and redeem to USDC', 7],
  perp: ['Deposit USDC into the vault traders trade against, never a leveraged position (approve + deposit)', 2, 10, 0.04,
    "check the vault's weekly return", 'withdraw if the vault loses over 3% in a week', 'Withdraw from the vault (cooldown 1 day)', 1],
  stake: ['Deposit the asset it accepts through its default operator set (approve + deposit)', 2, 15, 0.03,
    'check the position and any slashing notice', 'start the unbond at any slashing notice', 'Start the unbond; funds return after the wait', 7],
  any: ['Make a first deposit with its main product (approve + deposit)', 2, 15, 0.03,
    'check the position shows at full value', 'withdraw if the position shows less than deposited', 'Withdraw (1-2 tx)', 0],
};
const KIND = { lend: 'supply and borrow', dex: 'stable-pair liquidity', vault: 'curated vault', cdp: 'mint against collateral', rwa: 'tokenised asset', synth: 'synthetic dollar', perp: 'liquidity vault', stake: 'restake', any: 'first deposit' };
const FAMILY = { Lending: 'lend', 'Uncollateralized Lending': 'lend', 'Collateral Markets': 'lend', Dexs: 'dex', CDP: 'cdp', 'CDP Manager': 'cdp', 'Dual-Token Stablecoin': 'cdp',
  RWA: 'rwa', 'Basis Trading': 'synth', 'Stablecoin Wrapper': 'synth', Derivatives: 'perp', 'Interest Rate Derivatives': 'perp', 'Prediction Market': 'perp',
  Restaking: 'stake', 'Decentralized BTC': 'stake', 'Anchor BTC': 'stake', Chain: 'stake' };
for (const c of ['Risk Curators', 'Onchain Capital Allocator', 'Yield', 'Yield Aggregator', 'Liquidity Manager', 'Farm', 'Leveraged Farming', 'Indexes', 'Staking Pool', 'CeDeFi', 'Governance Incentives']) FAMILY[c] = 'vault';

// The house's watchlist rule, mirrored: every set-aside is named with a reason.
const OUT_CATEGORY = { Bridge: 'bridge', 'Canonical Bridge': 'bridge', CEX: 'exchange', 'Liquid Staking': 'staked', 'Liquid Restaking': 'staked', 'Restaked BTC': 'staked' };
const EXCHANGE_NAME = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
const VERSION_NAME = /\s(v\d+(\.\d+)*|\d+\.\d+)$/i;
const WRAPPED_NAME = /\b(wrapped|staked|staking)\b/i;

const DAY = 86400000;
const ln = Math.log;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const hasToken = (p) => p.gecko_id !== null || p.symbol !== null;
function quantile(xs, q) {
  const s = xs.slice().sort((a, b) => a - b);
  const i = (s.length - 1) * q, lo = Math.floor(i);
  return s.length ? s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo) : NaN;
}
const median = (xs) => quantile(xs, 0.5);
function seeded(seed) { // mulberry32: same refits every run
  let a = seed >>> 0;
  return function () { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function solve(A, b) { // Gaussian elimination, partial pivot
  const n = b.length, M = A.map((r, i) => r.concat([b[i]]));
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let s = M[r][n]; for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r]; }
  return x;
}

// 1. Ledger: every snapshot protocol in exactly one group
function ruleOut(p) {
  if (OUT_CATEGORY[p.category]) return OUT_CATEGORY[p.category];
  if (EXCHANGE_NAME.test(p.name)) return 'exchange';
  if (VERSION_NAME.test(p.name)) return 'versioned';
  if (WRAPPED_NAME.test(p.name)) return 'wrapped';
  return null;
}
function ledgerOf(snap) {
  const watch = new Set(snap.watchlist), group = {}, count = {};
  for (const p of snap.protocols) {
    let g;
    if (hasToken(p)) g = p.mcap_usd > 0 ? 'priced' : 'nocap';
    else if (watch.has(p.slug)) g = 'watchlist';
    else { const why = ruleOut(p); g = why ? 'out_' + why : p.tvl_usd >= snap.floor_usd ? 'offlist' : 'early'; }
    group[p.slug] = g; count[g] = (count[g] || 0) + 1;
  }
  return { group, count, total: snap.protocols.length };
}

// kinOf: name's first word shared with a protocol that records a token (KIN tag).
const firstWord = (n) => n.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').trim().split(/\s+/)[0];
function kinOf(snap) {
  const tok = new Map(), kin = {};
  for (const p of snap.protocols) if (hasToken(p)) tok.set(firstWord(p.name), (tok.get(firstWord(p.name)) || []).concat(p.name));
  for (const p of snap.protocols) { const t = (tok.get(firstWord(p.name)) || []).find((n) => n !== p.name); if (t) kin[p.slug] = t; }
  return kin;
}

// 2. Features read straight from the ten snapshot fields
function featuresOf(p, asOf) {
  const days = p.listed_at ? Math.max(0, (Date.parse(asOf) - Date.parse(p.listed_at)) / DAY) : null;
  return { slug: p.slug, cat: p.category || 'none', tvl: Math.max(p.tvl_usd, 1), g: clamp((p.change_7d ?? 0) / 100, -0.5, 0.5),
    years: days === null ? null : days / 365, chains: Math.max(1, p.chains.length), listed: p.listed_at };
}
// Traded peers: in-scope protocols whose token trades, one per token (versions pooled, TVL summed).
function tradedPeers(snap) {
  const fam = new Map();
  for (const p of snap.protocols) {
    if (!(p.mcap_usd > 0) || ruleOut(p)) continue;
    const key = p.gecko_id || p.symbol, f = fam.get(key);
    if (!f) fam.set(key, { members: [p], mcap: p.mcap_usd });
    else f.members.push(p);
  }
  return [...fam.values()].map(({ members, mcap }) => {
    const big = members.reduce((a, b) => (b.tvl_usd > a.tvl_usd ? b : a));
    const tvl = members.reduce((s, m) => s + m.tvl_usd, 0);
    const dated = members.map((m) => m.listed_at).filter(Boolean).sort();
    const chg = members.reduce((s, m) => s + (m.change_7d ?? 0) * m.tvl_usd, 0) / Math.max(tvl, 1);
    const chains = new Set(members.flatMap((m) => m.chains)).size;
    const f = featuresOf({ ...big, tvl_usd: tvl, change_7d: chg, listed_at: dated[0] || null, chains: Array(chains).fill(0) }, snap.as_of);
    f.y = ln(mcap); f.name = big.name; f.mcap = mcap;
    return f;
  });
}
// Odds peers: all but bridges, exchanges and liquid staking, dated or not; y = records a token.
function oddsPeers(snap) {
  return snap.protocols.filter((p) => !OUT_CATEGORY[p.category]).map((p) => { const f = featuresOf(p, snap.as_of); f.y = hasToken(p) ? 1 : 0; return f; });
}

// 3. launchValue: ln(cap) from the size curve, fitted on traded peers
const VALUE_TERMS = [
  { key: 'size', label: 'size curve, ln TVL', x: (f) => ln(f.tvl / 1e8) },
  { key: 'growth', label: '7-day TVL growth', x: (f) => f.g },
  { key: 'age', label: 'years listed, ln', x: (f, m) => ln(1 + (f.years ?? m.yearsFill)) },
  { key: 'chains', label: 'chain count, ln', x: (f) => ln(f.chains) },
];
function fitValue(train, keys) {
  const terms = VALUE_TERMS.filter((t) => keys.includes(t.key));
  const m = { keys, terms, offset: !keys.includes('size'), yearsFill: median(train.map((f) => f.years).filter((v) => v !== null)) || 1 };
  const rows = train.map((f) => [1].concat(terms.map((t) => t.x(f, m))));
  const ys = train.map((f) => f.y - (m.offset ? ln(f.tvl) : 0));
  if (!terms.length) m.beta = [median(ys)];
  else {
    const k = rows[0].length, A = Array.from({ length: k }, () => new Array(k).fill(0)), b = new Array(k).fill(0);
    let w = rows.map(() => 1); // robust: Tukey bisquare (4.685 x MAD), 20 reweighted passes
    for (let it = 0; it < 20; it++) {
      A.forEach((r) => r.fill(0)); b.fill(0);
      rows.forEach((r, i) => { for (let a = 0; a < k; a++) { b[a] += w[i] * r[a] * ys[i]; for (let c = 0; c < k; c++) A[a][c] += w[i] * r[a] * r[c]; } });
      for (let a = 1; a < k; a++) A[a][a] += 1e-6;
      m.beta = solve(A, b);
      const e = rows.map((r, i) => ys[i] - dot(m.beta, r)), s = 4.685 * (median(e.map(Math.abs)) / 0.6745 || 1);
      w = e.map((x) => (Math.abs(x) < s ? (1 - (x / s) ** 2) ** 2 : 0));
    }
  }
  return m;
}
const dot = (b, r) => b.reduce((s, v, i) => s + v * r[i], 0);
function predictValue(m, f) { // ln of the token's market cap if it launched today
  return dot(m.beta, [1].concat(m.terms.map((t) => t.x(f, m)))) + (m.offset ? ln(f.tvl) : 0);
}

// 4. launchOdds: logistic fit on the peers' record
const ODDS_TERMS = [
  { key: 'yearsLin', label: 'years listed', x: (f, m) => f.years ?? m.yearsFill },
  { key: 'undated', label: 'no listing date', x: (f) => (f.years === null ? 1 : 0) },
  { key: 'cat', label: 'category token share, shrunk to 30', x: (f, m) => { const s = m.share[f.cat] ?? m.base; return ln(s / (1 - s)); } },
  { key: 'size', label: 'size, ln TVL', x: (f) => ln(f.tvl / 1e8) },
  { key: 'growth', label: '7-day TVL growth', x: (f) => f.g },
  { key: 'chains', label: 'chain count, ln', x: (f) => ln(f.chains) },
];
function fitOdds(train, keys) {
  const base = train.reduce((s, f) => s + f.y, 0) / train.length, k = {}, n = {};
  train.forEach((f) => { k[f.cat] = (k[f.cat] || 0) + f.y; n[f.cat] = (n[f.cat] || 0) + 1; });
  const share = {};
  for (const c in n) share[c] = clamp((k[c] + 30 * base) / (n[c] + 30), 0.01, 0.99);
  const m = { keys, terms: ODDS_TERMS.filter((t) => keys.includes(t.key)), base, share, yearsFill: median(train.map((f) => f.years).filter((v) => v !== null)) || 1 };
  const X = train.map((f) => [1].concat(m.terms.map((t) => t.x(f, m)))), d = X[0].length;
  let beta = new Array(d).fill(0); beta[0] = ln(base / (1 - base));
  for (let it = 0; it < 25; it++) { // Newton steps with a light ridge
    const H = Array.from({ length: d }, () => new Array(d).fill(0)), g = new Array(d).fill(0);
    X.forEach((r, i) => { const p = 1 / (1 + Math.exp(-dot(beta, r))), w = p * (1 - p);
      for (let a = 0; a < d; a++) { g[a] += (train[i].y - p) * r[a]; for (let c = 0; c < d; c++) H[a][c] += w * r[a] * r[c]; } });
    for (let a = 1; a < d; a++) { H[a][a] += 0.5; g[a] -= 0.5 * beta[a]; }
    const step = solve(H, g);
    beta = beta.map((v, i) => v + step[i]);
    if (Math.max(...step.map(Math.abs)) < 1e-9) break;
  }
  m.beta = beta;
  return m;
}
const predictOdds = (m, f) => 1 / (1 + Math.exp(-dot(m.beta, [1].concat(m.terms.map((t) => t.x(f, m))))));

// 5. Held-out tests: a term is kept only when it lowers the miss in BOTH tests
function timeBlocks(peers) { // walk-forward: 5 blocks by listing date, older predict newer
  const dated = peers.filter((f) => f.listed).sort((a, b) => (a.listed < b.listed ? -1 : a.listed > b.listed ? 1 : a.slug < b.slug ? -1 : 1));
  const undated = peers.filter((f) => !f.listed), size = Math.ceil(dated.length / 5), out = [];
  for (let b = 1; b < 5; b++) out.push({ train: undated.concat(dated.slice(0, b * size)), test: dated.slice(b * size, (b + 1) * size) });
  return out;
}
function valueMiss(peers, keys) { // typical miss = exp(median |ln error|)
  const loo = [], wf = [], cov = { loo: [0, 0, 0], wf: [0, 0, 0] };
  const score = (m, train, f, errs, c) => {
    const e = f.y - predictValue(m, f); errs.push(Math.abs(e));
    const r = train.map((t) => t.y - predictValue(m, t));
    c[0]++; if (Math.abs(e) <= ln(3)) c[1]++; if (e >= quantile(r, 0.25) && e <= quantile(r, 0.75)) c[2]++;
  };
  peers.forEach((f, i) => { const train = peers.filter((_, j) => j !== i); score(fitValue(train, keys), train, f, loo, cov.loo); });
  for (const blk of timeBlocks(peers)) { const m = fitValue(blk.train, keys); blk.test.forEach((f) => score(m, blk.train, f, wf, cov.wf)); }
  const pct = (c) => [c[1] / c[0], c[2] / c[0]];
  return { loo: Math.exp(median(loo)), wf: Math.exp(median(wf)), within3: [pct(cov.loo)[0], pct(cov.wf)[0]], inside50: [pct(cov.loo)[1], pct(cov.wf)[1]] };
}
// auc: Mann-Whitney rank AUC, ties halved
function auc(ps) {
  const s = ps.slice().sort((a, b) => a[0] - b[0]);
  let r = 0, n1 = 0, i = 0;
  while (i < s.length) { let j = i; while (j < s.length && s[j][0] === s[i][0]) j++; for (let q = i; q < j; q++) if (s[q][1]) { r += (i + j + 1) / 2; n1++; } i = j; }
  return (r - n1 * (n1 + 1) / 2) / (n1 * (s.length - n1));
}
function oddsMiss(peers, keys) { // Brier and AUC: ten-fold by slug order, walk-forward by listing date
  const cv = [], wf = [], brier = (ps) => ps.reduce((s, [p, y]) => s + (p - y) ** 2, 0) / ps.length;
  for (let k = 0; k < 10; k++) {
    const train = peers.filter((_, i) => i % 10 !== k), m = fitOdds(train, keys);
    peers.forEach((f, i) => { if (i % 10 === k) cv.push([predictOdds(m, f), f.y]); });
  }
  for (const blk of timeBlocks(peers)) { const m = fitOdds(blk.train, keys); blk.test.forEach((f) => wf.push([predictOdds(m, f), f.y])); }
  return { cv: brier(cv), wf: brier(wf), aucCv: auc(cv), aucWf: auc(wf) };
}
// ladder: add terms in order; keep one only if it lowers the miss in BOTH tests.
function ladder(peers, terms, miss, m1, tol, base) {
  let keys = [], best = miss(peers, keys);
  const steps = [{ ...best, label: base, verdict: 'baseline' }];
  for (const t of terms) {
    const r = miss(peers, keys.concat(t.key)), kept = r[m1] < best[m1] * tol && r.wf < best.wf * tol;
    steps.push({ ...r, label: '+ ' + t.label, verdict: kept ? 'kept' : 'tested, not kept' });
    if (kept) { keys = keys.concat(t.key); best = r; }
  }
  return { steps, keys, final: best, base: steps[0] };
}
const valueLadder = (peers) => ladder(peers, VALUE_TERMS, valueMiss, 'loo', 0.99, 'flat median multiple of TVL');
const oddsLadder = (peers) => ladder(peers, ODDS_TERMS, oddsMiss, 'cv', 0.995, 'base rate of peers');

// 6. impliedValue for every ranked protocol, with bootstrap rank ranges
function launchValue(m, f) { return Math.exp(predictValue(m, f)); }
function launchOdds(m, f) { return predictOdds(m, f); }
function impliedValue(vm, om, f) { return launchValue(vm, f) * launchOdds(om, f); }

function build(snap) {
  const ledger = ledgerOf(snap), byGroup = (g) => snap.protocols.filter((p) => ledger.group[p.slug] === g);
  const kin = kinOf(snap), comps = tradedPeers(snap), peers = oddsPeers(snap);
  const vl = valueLadder(comps), ol = oddsLadder(peers);
  const vm = fitValue(comps, vl.keys), om = fitOdds(peers, ol.keys);
  const resid = comps.map((f) => f.y - predictValue(vm, f));
  const band = { p25: quantile(resid, 0.25), p75: quantile(resid, 0.75), p10: quantile(resid, 0.1), p90: quantile(resid, 0.9) };
  const ranked = ['watchlist', 'offlist', 'early'].flatMap(byGroup);
  const rows = ranked.map((p) => {
    const f = featuresOf(p, snap.as_of), lv = launchValue(vm, f), odds = launchOdds(om, f);
    return { slug: p.slug, name: p.name, cat: p.category || 'none', chains: p.chains, tvl: p.tvl_usd, chg: p.change_7d,
      ageDays: f.years === null ? null : Math.round(f.years * 365), tier: ledger.group[p.slug], kin: kin[p.slug] || null, f,
      launch: lv, odds, implied: Math.max(1, Math.round(lv * odds)), p25: lv * odds * Math.exp(band.p25), p75: lv * odds * Math.exp(band.p75) };
  });
  rows.sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1));
  rows.forEach((r, i) => { r.rank = i + 1; });
  // Bootstrap refits; each row's rank range is its P10-P90 rank.
  const rnd = seeded(20261114), ranks = rows.map(() => []), coefs = { slope: [], age: [], growth: [], size: [], yearsLin: [] };
  for (let b = 0; b < ASSUME.refits; b++) {
    const cs = comps.map(() => comps[Math.floor(rnd() * comps.length)]), ps = peers.map(() => peers[Math.floor(rnd() * peers.length)]);
    const v = fitValue(cs, vl.keys), o = fitOdds(ps, ol.keys);
    if (vl.keys.includes('size')) coefs.slope.push(v.beta[1 + v.terms.findIndex((t) => t.key === 'size')]);
    for (const k of ['age', 'growth', 'size', 'yearsLin']) { const j = o.terms.findIndex((t) => t.key === k); if (j >= 0) coefs[k].push(o.beta[1 + j]); }
    const iv = rows.map((r, i) => [impliedValue(v, o, r.f), i]).sort((x, y) => y[0] - x[0]);
    iv.forEach(([, i], pos) => ranks[i].push(pos + 1));
  }
  rows.forEach((r, i) => { r.rankLo = Math.round(quantile(ranks[i], 0.1)); r.rankHi = Math.round(quantile(ranks[i], 0.9)); });
  const sd = (xs) => { const mu = xs.reduce((s, x) => s + x, 0) / xs.length; return Math.sqrt(xs.reduce((s, x) => s + (x - mu) ** 2, 0) / Math.max(1, xs.length - 1)); };
  const se = {}; for (const k in coefs) if (coefs[k].length) se[k] = sd(coefs[k]);
  rows.forEach((r) => { r.plan = sizePlan(r, {}); });
  const traded = comps.map((f) => ({ name: f.name, cat: f.cat, tvl: f.tvl, mcap: f.mcap, fit: launchValue(vm, f) })).sort((a, b) => b.mcap - a.mcap);
  return { asOf: snap.as_of, floor: snap.floor_usd, ledger, kin: rows.filter((r) => r.kin).length, comps: comps.length, peers: peers.length, peersWithToken: peers.filter((f) => f.y).length,
    value: { ladder: vl, model: vm, band, se }, odds: { ladder: ol, model: om, se }, rows, traded, watchlist: snap.watchlist.length };
}

// 7. farmPlan: steps, dollars and minutes on the protocol's cheapest chain
function chainCosts(row, txs) { // listed chains, cheapest first
  return (row.chains.length ? row.chains : ['Ethereum']).map((c) => { const k = CHAIN[c] || OTHER_CHAIN; return { name: c, gas: k[0], entry: k[1], cost: 2 * k[1] + (txs + 14) * k[0] }; }).sort((a, b) => a.cost - b.cost);
}
function chainOf(row, txs) {
  const c = chainCosts(row, txs)[0], k = CHAIN[c.name] || OTHER_CHAIN;
  return { name: c.name, gas: k[0], entry: k[1], entryMin: k[2], route: k[3], cost: c.cost };
}
const usd0 = (n) => (Math.abs(n) >= 1e9 ? '$' + (n / 1e9).toFixed(2) + 'B' : Math.abs(n) >= 1e6 ? '$' + (n / 1e6).toFixed(1) + 'M' : '$' + (Math.abs(n) >= 100 ? Math.round(n).toLocaleString('en-US') : n.toFixed(2)));
function dropPerDollar(row, o) { // expected drop per $1 held
  const H = o.horizonWeeks * 7, past = row.ageDays === null ? ASSUME.windowCapDays : row.ageDays;
  const W = Math.max(H, Math.min(past + H, ASSUME.windowCapDays));
  const wk = clamp((row.chg ?? 0) / 100, -ASSUME.trendCap, ASSUME.trendCap);
  const future = row.tvl * Math.pow(1 + wk, Math.min(o.horizonWeeks / 2, 4));
  const poolDollarDays = row.tvl * (W - H) + future * H;
  return row.implied * o.dropShare * H / poolDollarDays;
}
// farmPlan: the row's BOOK playbook as dated, costed steps; chain, TVL stop (3x the 7-day move) and test deposit come from the snapshot.
function farmPlan(row, opts) {
  const o = Object.assign({ dropShare: ASSUME.dropShare, horizonWeeks: ASSUME.horizonWeeks, ticket: 1000 }, opts);
  const fam = FAMILY[row.cat] || 'any', b = BOOK[fam], weeks = o.horizonWeeks, H = weeks * 7, out = b[7];
  const d = o.ticket, ch = chainOf(row, b[1]), g = ch.gas, name = row.name;
  const route = ch.route === 'cex' ? `Withdraw ${usd0(d)} USDC from an exchange straight to a fresh wallet on ${ch.name}` : `Bridge ${usd0(d)} USDC from Arbitrum to a fresh wallet on ${ch.name} with a canonical or major bridge`;
  const cut = clamp(3 * Math.abs(row.chg ?? 0) / 100, 0.15, 0.4), alert = row.tvl * (1 - cut), young = row.ageDays === null || row.ageDays < 180;
  const steps = [{ when: 'Day 0', text: `Open ${name} from its DefiLlama listing, check the contract and audit links match, and read its withdrawal terms`, usd: 0, min: 15 },
    { when: 'Day 0', text: `${route}; keep $5 of the gas token there`, usd: ch.entry, min: ch.entryMin }];
  if (young) steps.push({ when: 'Day 0', text: `${row.ageDays === null ? 'Undated' : `Listed ${row.ageDays} days`}, so first deposit $100 and withdraw it to prove the exit works`, usd: 3 * g, min: 10 });
  steps.push({ when: 'Day 0', text: `${KIND[fam]}: ${b[0]}, with ${usd0(d)}`, usd: b[1] * g, min: b[2] },
    { when: 'Day 1', text: `Confirm the position and any points; set a TVL alert at ${usd0(alert)} (${Math.round(cut * 100)}% under today's ${usd0(row.tvl)})`, usd: 0, min: 5 },
    { when: `Weekly x${weeks}`, text: `Each week ${b[4]}; log points and TVL`, usd: weeks * (fam === 'dex' ? 2 : 1) * g, min: weeks * 5 },
    { when: 'Stop rule', text: `${b[5][0].toUpperCase() + b[5].slice(1)}; also leave if the TVL alert fires or a token is announced (claim only from the official site of ${name})`, usd: 0, min: 0 },
    { when: `Day ${H}`, text: `${b[6]}${out ? `, back by day ${H + out}` : ''}; send the USDC to the exchange and screenshot points and wallet history`, usd: b[1] * g + ch.entry, min: 20 });
  const gas = steps.reduce((s, x) => s + x.usd, 0), minutes = steps.reduce((s, x) => s + x.min, 0), hours = minutes / 60, days = H + out;
  const capital = d * (ASSUME.tbill - ASSUME.keptYield) * days / 365, reserve = d * b[3] * days / 365;
  const k = dropPerDollar(row, o), drop = d * k, cost = gas + capital + reserve, net = drop - cost;
  const perDollarCost = (ASSUME.tbill - ASSUME.keptYield + b[3]) * days / 365;
  const breakEvenTicket = k > perDollarCost ? gas / (k - perDollarCost) : null;
  const breakEvenOdds = drop > 0 ? Math.min(1, row.odds * cost / drop) : 1;
  const breakEvenShare = o.dropShare * cost / Math.max(drop, 1e-9);
  const verdict = net >= ASSUME.hourly * hours ? 'FARM' : net > 0 ? 'THIN' : 'SKIP';
  steps.push({ when: 'Budget', text: `${usd0(gas)} gas and transfers (assumed typical ${ch.name} rates) + ${usd0(capital)} capital charge (2% T-bill gap) + ${usd0(reserve)} loss reserve (${(b[3] * 100).toFixed(1)}%/yr) on ${usd0(d)} for ${days} days, ${hours.toFixed(1)} h of work, against an expected drop of ${usd0(drop)}: net ${net >= 0 ? '+' : '-'}${usd0(Math.abs(net))}, ${verdict}`, usd: capital + reserve, min: 0 });
  return { ticket: d, kind: KIND[fam], chain: ch, steps, gas, capital, reserve, cost, drop, net, hours, perHour: net / hours, verdict, weeks,
    breakEvenTicket, breakEvenOdds, breakEvenShare, horizonDays: H, risk: b[3] };
}
const stepText = (s) => `${s.when}: ${s.text} (${usd0(s.usd)}, ${s.min} min)`;

// sizePlan: smallest $1K-$25K ticket (<=0.1% of pool) clearing $25/h, else the best net.
const TICKETS = [1000, 2500, 5000, 10000, 25000];
function sizePlan(row, opts) {
  const o = Object.assign({ dropShare: ASSUME.dropShare, horizonWeeks: ASSUME.horizonWeeks }, opts), cap = o.maxTicket || 25000;
  let best = null;
  for (const t of o.ticket ? [o.ticket] : TICKETS.filter((x) => x <= cap && (x === 1000 || x <= row.tvl * 0.001))) {
    const p = farmPlan(row, { dropShare: o.dropShare, horizonWeeks: o.horizonWeeks, ticket: t });
    if (best && best.verdict === 'FARM') break;
    if (!best || p.verdict === 'FARM' || p.net > best.net) best = p;
  }
  return best;
}
// netGrid: net at 3 tickets x 3 drop shares.
function netGrid(row, weeks) {
  return [1000, 5000, 25000].map((t) => ({ ticket: t, nets: [0.05, 0.1, 0.2].map((s) => farmPlan(row, { ticket: t, dropShare: s, horizonWeeks: weeks }).net) }));
}
// pricedPeers: the 5 traded tokens nearest in TVL, with launchValue() for each.
function pricedPeers(model, row) {
  return model.traded.map((t) => ({ ...t, d: Math.abs(ln(t.tvl / row.tvl)) })).sort((a, b) => a.d - b.d).slice(0, 5)
    .map((t) => ({ name: t.name, cat: t.cat, tvl: t.tvl, mcap: t.mcap, fit: t.fit, miss: Math.max(t.fit / t.mcap, t.mcap / t.fit) }));
}

// 8. allocate: up to 6 sizePlan()s, <=40% of budget each, best net per dollar first
function allocate(rows, budget, opts) {
  const cands = [];
  for (const r of rows) { const p = sizePlan(r, Object.assign({}, opts, { maxTicket: budget * 0.4 })); if (p.net > 0) cands.push({ r, p, roi: p.net / p.ticket }); }
  cands.sort((a, b) => b.roi - a.roi || (a.r.slug < b.r.slug ? -1 : 1));
  const picks = [];
  let left = budget;
  for (const c of cands) { if (c.p.ticket > left) continue; left -= c.p.ticket; picks.push(c); if (picks.length === 6) break; }
  const sum = (k) => picks.reduce((s, c) => s + c.p[k], 0);
  return { budget, picks, deployed: budget - left, cost: sum('cost'), drop: sum('drop'), net: sum('net'), hours: sum('hours') };
}

// shareSweep: the board's answer at each drop share, the assumption that decides it.
function shareSweep(rows, shares, opts) {
  return shares.map((s) => { const o = Object.assign({}, opts, { dropShare: s }), ps = rows.map((r) => sizePlan(r, o));
    return { share: s, positive: ps.filter((p) => p.net > 0).length, farm: ps.filter((p) => p.verdict === 'FARM').length,
      best: allocate(rows, 5000, o), big: allocate(rows, 25000, o) }; });
}
// explain: impliedValue as multipliers: TVL alone, then real age, then real growth.
function explain(model, row) {
  const vm = model.value.model, om = model.odds.model, f = row.f, ref = { ...f, years: om.yearsFill, g: 0 };
  const lv = launchValue(vm, f), o1 = launchOdds(om, ref), o2 = launchOdds(om, { ...ref, years: f.years }), o3 = launchOdds(om, f);
  return { launch: lv, sizeValue: lv * o1, oddsRef: o1, ageX: o2 / o1, growthX: o3 / o2, odds: o3, implied: lv * o3, refYears: om.yearsFill };
}
// valueMoves: one input changed at a time, through the fitted models.
function valueMoves(model, row) {
  const vm = model.value.model, om = model.odds.model, f = row.f, iv = (g) => impliedValue(vm, om, { ...f, ...g });
  const y = f.years ?? om.yearsFill;
  return [['TVL halves', { tvl: f.tvl / 2 }], ['TVL doubles', { tvl: f.tvl * 2 }], ['7-day growth -10 pts', { g: clamp(f.g - 0.1, -0.5, 0.5) }],
    ['7-day growth +10 pts', { g: clamp(f.g + 0.1, -0.5, 0.5) }], ['6 more months with no token', { years: y + 0.5 }], ['a year more with no token', { years: y + 1 }]]
    .map(([label, g]) => ({ label, value: iv(g), x: iv(g) / row.implied }));
}
// checkBoard: what the page re-derives and compares with board.json.
function checkBoard(model, boardCheck, snap) {
  const b = boardOf(model), total = b.reduce((s, r) => s + r.implied_value_usd, 0), ranked = new Set(b.map((r) => r.slug));
  const order = b.every((r, i) => r.rank === i + 1 && (i === 0 || r.implied_value_usd <= b[i - 1].implied_value_usd));
  const led = Object.values(model.ledger.count).reduce((s, n) => s + n, 0), wl = snap.watchlist.filter((w) => ranked.has(w)).length;
  const plans = model.rows.filter((r) => r.plan.steps.length >= 8 && r.plan.steps.every((x) => x.min >= 0)).length;
  return [
    { ok: !!boardCheck && checksum(b) === boardCheck.checksum && b.length === boardCheck.rows, text: `checkBoard(): ${b.length}/${boardCheck ? boardCheck.rows : 0} rows equal board.json, checksum ${checksum(b)}` },
    { ok: order, text: `ranks 1-${b.length} in order, impliedValue() never rises` },
    { ok: !!boardCheck && total === boardCheck.total, text: `recomputed total $${total.toLocaleString('en-US')} = board.json` },
    { ok: wl === snap.watchlist.length, text: `watchlist ${wl}/${snap.watchlist.length} ranked` },
    { ok: led === snap.protocols.length, text: `ledgerOf(): ${led}/${snap.protocols.length} protocols, one group each` },
    { ok: plans === model.rows.length, text: `farmPlan(): ${plans}/${model.rows.length} rows costed, step by step` },
  ];
}

// FNV-1a over slug|rank|implied lines; page and main.ts must agree.
function checksum(board) {
  let h = 0x811c9dc5;
  for (const r of board) for (const ch of `${r.slug}|${r.rank}|${r.implied_value_usd}\n`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
function boardOf(model) {
  return model.rows.map((r) => ({ slug: r.slug, name: r.name, rank: r.rank, implied_value_usd: r.implied, farm_steps: r.plan.steps.map(stepText),
    tier: r.tier, launch_value_usd: Math.round(r.launch), launch_odds: +r.odds.toFixed(4), verdict: r.plan.verdict, net_usd: Math.round(r.plan.net) }));
}

root.Radar = { ASSUME, build, boardOf, checksum, checkBoard, explain, valueMoves, sizePlan, netGrid, pricedPeers, allocate, shareSweep };
})(typeof window !== 'undefined' ? window : globalThis);
