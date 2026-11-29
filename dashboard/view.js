// view.js: the page. It refits the model with radar.js on the raw snapshot in ../data.js, checks its board
// against board.json (checkBoard), and renders the board, a detail view per protocol, the filters and the
// farm desk. No network, no framework.
(function () {
  'use strict';
  const S = window.SNAPSHOT, R = window.Radar;
  const app = document.getElementById('app');
  if (!S || !R) { app.textContent = 'data.js or radar.js is missing.'; return; }
  const M = R.build(S), A = R.ASSUME, checks = R.checkBoard(M, window.BOARD_CHECK, S);
  const st = { view: 'board', open: null, tier: 'all', verdict: 'all', cat: 'all', chain: 'all', minTvl: 0, q: '',
    sort: 'implied', dir: -1, ticket: 0, share: A.dropShare, budget: 5000, evidence: true, desk: false, limit: 18 };

  // ---- formatting ----
  const money = (n) => { const a = Math.abs(n), s = n < 0 ? '-' : '';
    return a >= 1e9 ? s + '$' + (a / 1e9).toFixed(2) + 'B' : a >= 1e6 ? s + '$' + (a / 1e6).toFixed(1) + 'M' : a >= 1e4 ? s + '$' + (a / 1e3).toFixed(1) + 'K' : s + '$' + (a >= 10 || a === 0 ? Math.round(a).toLocaleString('en-US') : a.toFixed(2)); };
  const signed = (n) => (n >= 0 ? '+' : '') + money(n);
  const pct = (x, d = 0) => (x * 100).toFixed(d) + '%';
  const age = (d) => (d === null ? 'not dated' : d >= 365 ? (d / 365).toFixed(1) + ' yr' : d + ' d');
  const chg = (c) => (c === null ? 'n/a' : (c > 0 ? '+' : '') + c.toFixed(1) + '%');
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const TIER = { watchlist: 'Watchlist', offlist: 'Off-list', early: 'Early' };
  const tag = (t) => `<span class="tag ${t}">${TIER[t].toUpperCase()}</span>`;

  // Plans follow the ticket and drop-share controls; each is farmPlan() from radar.js.
  const planCache = new Map();
  function plan(r) {
    const key = r.slug + '|' + st.ticket + '|' + st.share;
    if (!planCache.has(key)) planCache.set(key, R.farmPlan(r, { ticket: st.ticket, dropShare: st.share }));
    return planCache.get(key);
  }

  // ---- header pieces ----
  const C = M.ledger.count, VL = M.value.ladder, OL = M.odds.ladder;
  const keptV = VL.keys.length, keptO = OL.keys.length;
  function hero() {
    return `<div class="hero"><em>${M.rows.length}</em> pre-token protocols ranked · watchlist <em>${C.watchlist}/${M.watchlist}</em> covered · ${C.priced} traded tokens set aside · ${M.ledger.total}/${M.ledger.total} accounted</div>`;
  }
  function kpis() {
    const v = VL.final, o = OL.final, best = R.allocate(M.rows, 5000, { dropShare: A.dropShare });
    const farm = M.rows.filter((r) => r.plan.net > 0).length;
    return `<div class="kpis">
      <div class="kpi"><h3>Held-out value miss</h3><div class="big">×${v.wf.toFixed(2)} <small>vs ×${VL.flat.wf.toFixed(2)} flat</small></div><p>walk-forward by listing date; leave-one-out ×${v.loo.toFixed(2)}; fitted on ${M.comps} traded tokens</p></div>
      <div class="kpi"><h3>Is the range honest?</h3><div class="big">${pct(v.inside50[1])} <small>in P25–P75</small></div><p>stated 50%; leave-one-out ${pct(v.inside50[0])}; within ×3 of the real cap ${pct(v.within3[1])}</p></div>
      <div class="kpi"><h3>Token odds, Brier</h3><div class="big">${o.wf.toFixed(3)} <small>vs ${OL.base.wf.toFixed(3)} base</small></div><p>walk-forward; ten-fold ${o.cv.toFixed(3)} vs ${OL.base.cv.toFixed(3)}; ${M.peers} dated peers, ${M.peersWithToken} record a token</p></div>
      <div class="kpi"><h3>Terms that survived</h3><div class="big">${keptV} of 5 · ${keptO} of 5</div><p>value · odds; a term stays only if both held-out tests improve</p></div>
      <div class="kpi"><h3>Best $5,000 plan</h3><div class="big ${best.net > 0 ? 'pos' : 'neg'}">${signed(best.net)}</div><p>${best.picks.length} farms, ${money(best.deployed)} in, ${best.hours.toFixed(1)} h; ${farm} of ${M.rows.length} rows net positive at their own ticket</p></div>
    </div>`;
  }
  function formula() {
    return `<div class="formula"><span class="fn">impliedValue()</span> = <span class="fn">launchValue()</span> <b>TVL size curve</b> × <span class="fn">launchOdds()</span> <b>time with no token</b> × <b>7-day growth</b> × size, from the peers' record. Launch value = exp(${M.value.model.beta[0].toFixed(2)} + ${M.value.model.beta[1].toFixed(3)} × ln(TVL / $100M)), fitted on ${M.comps} traded tokens. Each term was tested held-out; the record is below. A token is never promised: the odds are how often peers like it record one.</div>`;
  }
  function ledger() {
    const parts = [['watchlist', 'Ranked · watchlist', 'var(--watch)'], ['offlist', 'Ranked · off-list, above the floor', 'var(--off)'], ['early', 'Ranked · early, below the floor', 'var(--early)'],
      ['priced', 'Token trades · priced comp', '#c9a227'], ['nocap', 'Token recorded · no usable cap', '#e3cf8c'], ['out_bridge', 'Set aside · bridge', '#7d8790'],
      ['out_exchange', 'Set aside · exchange', '#9aa3ab'], ['out_staked', 'Set aside · liquid staking', '#b5bcc2'], ['out_versioned', 'Set aside · versioned name', '#cfd4d8'], ['out_wrapped', 'Set aside · wrapped / staked name', '#dfe2e5']];
    const bar = parts.map(([k, , c]) => `<i style="width:${(100 * (C[k] || 0)) / M.ledger.total}%;background:${c}"></i>`).join('');
    const leg = parts.map(([k, l, c]) => `<span><i style="background:${c}"></i>${l} <b>${C[k] || 0}</b></span>`).join('');
    const pills = checks.map((c) => `<span class="pill ${c.ok ? '' : 'bad'}">${c.ok ? '✓' : '✗'} ${esc(c.text)}</span>`).join('');
    return `<div class="panel"><h2>Protocol ledger <span>· <span class="fn">ledgerOf()</span> puts all ${M.ledger.total} snapshot protocols in exactly one group; set-asides follow the watchlist rule (bridge, exchange, liquid staking, version or wrapped name)</span></h2>
      <div class="bar">${bar}</div><div class="legend">${leg}</div><div class="pills">${pills}</div></div>`;
  }
  function evidence() {
    if (!st.evidence) return '';
    const vrow = (s) => `<tr><td>${esc(s.label)}</td><td class="n">×${s.loo.toFixed(2)}</td><td class="n">×${s.wf.toFixed(2)}</td><td class="${s.verdict === 'kept' ? 'kept' : s.verdict === 'baseline' ? '' : 'notkept'}">${s.verdict.replace('tested, ', '')}</td></tr>`;
    const orow = (s) => `<tr><td>${esc(s.label)}</td><td class="n">${s.cv.toFixed(3)}</td><td class="n">${s.wf.toFixed(3)}</td><td class="${s.verdict === 'kept' ? 'kept' : s.verdict === 'baseline' ? '' : 'notkept'}">${s.verdict.replace('tested, ', '')}</td></tr>`;
    const se = M.value.se, b = M.odds.model.beta, keys = M.odds.model.terms.map((t) => t.key);
    const coef = (k, lbl) => { const j = keys.indexOf(k); return j < 0 ? '' : `${lbl} ${b[j + 1] >= 0 ? '+' : ''}${b[j + 1].toFixed(2)} ± ${(se[k] || 0).toFixed(2)}`; };
    return `<div class="panel"><h2>Out-of-sample evidence <span>· <span class="fn">valueLadder()</span> <span class="fn">oddsLadder()</span>: each term added in order, kept only if it lowers the miss in leave-one-out AND walk-forward (older listings predict newer ones)</span></h2>
      <div class="two"><table class="ladder"><tr><th>Launch value · term</th><th class="n">Leave-one-out</th><th class="n">Walk-forward</th><th></th></tr>${VL.steps.map(vrow).join('')}</table>
      <table class="ladder"><tr><th>Token odds · term</th><th class="n">Ten-fold</th><th class="n">Walk-forward</th><th></th></tr>${OL.steps.map(orow).join('')}</table>
      <div><p class="note" style="margin-top:0"><b>Reading it.</b> 7-day growth does not price a traded token better (not kept in launch value), but it does tell which peers record a token, so it enters <span class="fn">impliedValue()</span> through the odds, as does time with no token.</p>
      <p class="note"><b>Bootstrap, ${A.refits} refits:</b> size slope ${M.value.model.beta[1].toFixed(3)} ± ${(se.slope || 0).toFixed(3)}; odds ${[coef('age', 'ln years'), coef('size', 'ln TVL'), coef('growth', '7-day growth')].filter(Boolean).join(', ')}. Rank ranges on the board are the P10–P90 rank over these refits.</p></div></div></div>`;
  }

  // ---- filters ----
  const cats = [...new Set(M.rows.map((r) => r.cat))].sort();
  const chains = [...new Set(M.rows.flatMap((r) => r.chains))].sort();
  function seg(key, opts) {
    return `<span class="seg">${opts.map(([v, l]) => `<button data-k="${key}" data-v="${v}" class="${String(st[key]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</span>`;
  }
  function filtered() {
    const q = st.q.toLowerCase();
    const rows = M.rows.filter((r) => (st.tier === 'all' || r.tier === st.tier) && (st.cat === 'all' || r.cat === st.cat) && (st.chain === 'all' || r.chains.includes(st.chain)) &&
      r.tvl >= st.minTvl && (st.verdict === 'all' || plan(r).verdict === st.verdict) && (!q || (r.name + ' ' + r.cat + ' ' + r.chains.join(' ')).toLowerCase().includes(q)));
    const val = { implied: (r) => r.implied, tvl: (r) => r.tvl, chg: (r) => r.chg ?? -1e9, age: (r) => r.ageDays ?? -1, odds: (r) => r.odds, net: (r) => plan(r).net, hour: (r) => plan(r).perHour }[st.sort];
    return rows.sort((a, b) => st.dir * (val(a) - val(b)) || a.rank - b.rank);
  }
  const SORTNAME = { implied: 'implied value', tvl: 'TVL', chg: '7-day change', age: 'time with no token', odds: 'token odds', net: 'net of costs', hour: 'net per hour' };
  function stateLine(n) {
    const f = [];
    if (st.tier !== 'all') f.push('tier: ' + TIER[st.tier]);
    if (st.verdict !== 'all') f.push('verdict: ' + st.verdict);
    if (st.minTvl) f.push('TVL ≥ ' + money(st.minTvl));
    if (st.cat !== 'all') f.push('category: ' + st.cat);
    if (st.chain !== 'all') f.push('chain: ' + st.chain);
    if (st.q) f.push(`search: "${esc(st.q)}"`);
    return `<div class="state">Showing <b>${n} of ${M.rows.length}</b> ranked rows · filter: <b>${f.length ? f.join(' · ') : 'none'}</b> · sorted by <b>${SORTNAME[st.sort]} ${st.dir < 0 ? '↓' : '↑'}</b> · ticket <b>${st.ticket ? money(st.ticket) : 'auto, 0.02% of TVL'}</b> · drop share <b>${pct(st.share)}</b> · ${A.horizonWeeks} weeks</div>`;
  }
  function controls() {
    return `<div class="controls">${seg('view', [['board', `No token yet ${M.rows.length}`], ['traded', `Token trades ${M.traded.length}`]])}
      <span class="lbl">Tier</span>${seg('tier', [['all', 'All'], ['watchlist', `Watchlist ${C.watchlist}`], ['offlist', `Off-list ${C.offlist}`], ['early', `Early ${C.early}`]])}
      <span class="lbl">Verdict</span>${seg('verdict', [['all', 'All'], ['FARM', 'Farm'], ['THIN', 'Thin'], ['SKIP', 'Skip']])}
      <span class="lbl">TVL</span>${seg('minTvl', [[0, 'Any'], [1e7, '≥ $10M'], [5e7, '≥ $50M'], [1e8, '≥ $100M']])}
      ${seg('desk', [[false, 'Board only'], [true, 'Best farms for a budget']])}</div>
      <div class="controls"><select data-k="cat"><option value="all">All categories</option>${cats.map((c) => `<option ${st.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select data-k="chain"><option value="all">All chains</option>${chains.map((c) => `<option ${st.chain === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <input type="search" data-k="q" placeholder="Search name, chain, category" value="${esc(st.q)}">
      <span class="lbl">Ticket</span>${seg('ticket', [[0, 'Auto'], [1000, '$1K'], [5000, '$5K'], [25000, '$25K']])}
      <span class="lbl">Drop share</span>${seg('share', [[0.05, '5%'], [0.1, '10%'], [0.2, '20%']])}</div>`;
  }

  // ---- the board ----
  function th(key, label, n) {
    const on = st.sort === key;
    return `<th class="${n ? 'n' : ''} ${on ? 'on' : ''}" data-sort="${key || ''}">${label}${on ? (st.dir < 0 ? ' ↓' : ' ↑') : ''}</th>`;
  }
  function boardTable(rows) {
    const body = rows.slice(0, st.limit).map((r) => { const p = plan(r);
      return `<tr class="row" data-open="${esc(r.slug)}"><td class="n"><b>${r.rank}</b><div class="sub">${r.rankLo}–${r.rankHi}</div></td>
        <td><span class="name">${esc(r.name)}</span>${tag(r.tier)}<div class="sub">${esc(r.cat)} · ${esc(r.chains[0] || 'n/a')}${r.chains.length > 1 ? ' +' + (r.chains.length - 1) : ''}</div></td>
        <td class="n">${money(r.tvl)}</td><td class="n ${r.chg > 0 ? 'pos' : r.chg < 0 ? 'neg' : ''}">${chg(r.chg)}</td><td class="n">${age(r.ageDays)}</td>
        <td class="n">${pct(r.odds)}<span class="oddsbar"><i style="width:${pct(r.odds)}"></i></span></td>
        <td class="n"><span class="iv">${money(r.implied)}</span><div class="sub">${money(r.p25)}–${money(r.p75)}</div></td>
        <td><span class="v ${p.verdict}">${p.verdict}</span><div class="sub">${money(p.ticket)} on ${esc(p.chain.name)}</div></td>
        <td class="n ${p.net > 0 ? 'pos' : 'neg'}"><b>${signed(p.net)}</b><div class="sub">${money(p.cost)} cost · ${p.hours.toFixed(1)} h</div></td>
        <td class="n">${signed(p.perHour)}/h<div class="sub">${p.steps.length} steps · ${p.horizonDays} d</div></td></tr>`; }).join('');
    const more = rows.length > st.limit ? `<tr><td colspan="10" class="sub" style="text-align:center">${rows.length - st.limit} more rows below; sort or filter to bring them up</td></tr>` : '';
    return `<div class="board"><table><thead><tr>${th('', '# · range', 1)}<th>Protocol</th>${th('tvl', 'TVL', 1)}${th('chg', '7D', 1)}${th('age', 'No token for', 1)}${th('odds', 'Token odds', 1)}${th('implied', 'Implied value · P25–P75', 1)}<th>Plan</th>${th('net', 'Net of costs', 1)}${th('hour', 'Net / hour', 1)}</tr></thead><tbody>${body}${more}</tbody></table></div>`;
  }
  function desk() {
    if (!st.desk) return '';
    const a = R.allocate(filtered(), st.budget, { dropShare: st.share });
    const rows = a.picks.map((c, i) => `<tr><td>${i + 1}</td><td><b>${esc(c.r.name)}</b> <span class="sub">${esc(c.r.cat)} · ${esc(c.p.chain.name)}</span></td><td class="n">${money(c.p.ticket)}</td><td class="n">${money(c.p.cost)}</td><td class="n">${money(c.p.drop)}</td><td class="n pos">${signed(c.p.net)}</td><td class="n">${c.p.hours.toFixed(1)} h</td><td class="n">${signed(c.p.perHour)}/h</td><td><span class="v ${c.p.verdict}">${c.p.verdict}</span></td></tr>`).join('');
    return `<div class="panel"><h2>Best farms for ${seg('budget', [[1000, '$1,000'], [5000, '$5,000'], [25000, '$25,000']])} <span>· <span class="fn">allocate()</span> over the rows shown: highest net per dollar first, at most 40% of the budget or 0.1% of a pool in one farm, every cost from <span class="fn">farmPlan()</span></span></h2>
      ${a.picks.length ? `<table class="alloc"><tr><th>#</th><th>Protocol</th><th class="n">Ticket</th><th class="n">Cost</th><th class="n">Expected drop</th><th class="n">Net</th><th class="n">Time</th><th class="n">Per hour</th><th>Verdict</th></tr>${rows}
      <tfoot><tr><td></td><td>${a.picks.length} farms · ${money(st.budget - a.deployed)} left in T-bills</td><td class="n">${money(a.deployed)}</td><td class="n">${money(a.cost)}</td><td class="n">${money(a.drop)}</td><td class="n pos">${signed(a.net)}</td><td class="n">${a.hours.toFixed(1)} h</td><td class="n">${signed(a.net / Math.max(a.hours, 0.1))}/h</td><td></td></tr></tfoot></table>`
        : `<p>No row shown nets above zero at a ${pct(st.share)} drop share: hold T-bills, or widen the filter.</p>`}
      <p class="note">Net is after gas, transfers, a 2% capital charge (4% T-bill less ~2% the deposit keeps earning) and a loss reserve per category, at a ${pct(st.share)} drop share over ${A.horizonWeeks} weeks. Thin = positive but under $${A.hourly}/h.</p></div>`;
  }

  // ---- detail view ----
  function detail(r) {
    const p = plan(r), x = R.explain(M, r), g = R.netGrid(r, {}), om = M.odds.model;
    const steps = p.steps.map((s, i) => `<tr><td>${i + 1}</td><td class="when">${esc(s.when)}</td><td>${esc(s.text)}</td><td class="n">${money(s.usd)}</td><td class="n">${s.min} min</td></tr>`).join('');
    const grid = g.map((row, i) => `<tr><td>${['5%', '10%', '20%'][i]} drop share</td>${row.map((n) => `<td class="n ${n > 0 ? 'pos' : 'neg'}">${signed(n)}</td>`).join('')}</tr>`).join('');
    return `<div class="dhead"><button class="back" data-back="1">← Board</button><h1>${esc(r.name)}</h1>${tag(r.tier)}<span class="sub">rank <b>#${r.rank}</b> (range ${r.rankLo}–${r.rankHi} over ${A.refits} refits) · ${esc(r.cat)} · ${esc(r.chains.join(', ') || 'no chain listed')}</span></div>
    <div class="detail"><div class="panel calc"><h2>How <span class="fn">impliedValue()</span> is built for this row</h2>
      <div class="row2"><span>TVL ${money(r.tvl)} → <span class="fn">launchValue()</span> size curve, fitted on ${M.comps} traded tokens</span><b>${money(x.launch)}</b></div>
      <div class="row2"><span>× odds of a peer this size, median age ${x.refYears.toFixed(1)} yr, flat week</span><b>× ${pct(x.oddsRef, 1)} = ${money(x.sizeValue)}</b></div>
      <div class="row2"><span>× time with no token: ${age(r.ageDays)}</span><b>× ${x.ageX.toFixed(3)}</b></div>
      <div class="row2"><span>× 7-day growth: ${chg(r.chg)}</span><b>× ${x.growthX.toFixed(3)}</b></div>
      <div class="row2 total"><span>= implied value</span><b>${money(x.implied)}</b></div>
      <div class="row2"><span>P25–P75 · P10–P90 (residuals of the fit)</span><b>${money(r.p25)}–${money(r.p75)} · ${money(x.implied * Math.exp(M.value.band.p10))}–${money(x.implied * Math.exp(M.value.band.p90))}</b></div>
      <p class="note"><span class="fn">launchOdds()</span> = ${pct(x.odds, 1)}: a logistic fit on ${M.peers} dated peers (${M.peersWithToken} record a token) with ${om.terms.map((t) => t.label).join(', ')}. Held-out miss of the launch value ×${VL.final.wf.toFixed(2)} walk-forward. The odds are the peers' record, not a forecast that ${esc(r.name)} will launch a token.</p>
      <h2 style="margin-top:14px">The row's snapshot fields</h2>
      <table class="ladder"><tr><td>TVL · 7-day change</td><td class="n">${money(r.tvl)} · ${chg(r.chg)}</td></tr><tr><td>Tracked since (listed_at) · no token for</td><td class="n">${r.f.listed || 'not dated'} · ${age(r.ageDays)}</td></tr>
      <tr><td>Category · chains</td><td class="n">${esc(r.cat)} · ${r.chains.length}</td></tr><tr><td>Token on record (gecko_id, symbol)</td><td class="n">none</td></tr></table>
      <h2 style="margin-top:14px">Why ${esc(p.chain.name)}: <span class="fn">chainCosts()</span>, cheapest of ${r.chains.length || 1}</h2>
      <table class="ladder"><tr><th>Chain</th><th class="n">Gas / tx</th><th class="n">Get USDC there</th><th class="n">Plan's chain cost</th></tr>${R.chainCosts(r, 2).slice(0, 5).map((c) => `<tr><td>${esc(c.name)}${c.known ? '' : ' (typical, not listed)'}</td><td class="n">$${c.gas.toFixed(2)}</td><td class="n">$${c.entry.toFixed(2)}</td><td class="n">${money(c.cost)}</td></tr>`).join('')}</table></div>
    <div class="panel"><h2><span class="fn">farmPlan()</span>: ${p.steps.length} steps on ${esc(p.chain.name)}, ${money(p.ticket)} ticket, ${p.horizonDays} days</h2>
      <table class="steps"><tr><th>#</th><th>When</th><th>Step</th><th class="n">Cost</th><th class="n">Time</th></tr>${steps}
      <tfoot><tr><td></td><td>Total</td><td>expected drop ${money(p.drop)} = implied value × ${pct(st.share)} × your share of counted dollar-days</td><td class="n">${money(p.cost)}</td><td class="n">${p.hours.toFixed(1)} h</td></tr></tfoot></table>
      <div class="verdictbox"><div><span>Net vs T-bill</span><b class="${p.net > 0 ? 'pos' : 'neg'}">${signed(p.net)}</b> <span class="v ${p.verdict}">${p.verdict}</span></div><div><span>Per hour</span><b>${signed(p.perHour)}</b></div>
      <div><span>Break-even ticket</span><b>${p.breakEvenTicket === null ? 'none' : money(p.breakEvenTicket)}</b></div><div><span>Break-even drop share</span><b>${pct(p.breakEvenShare, 1)}</b></div></div>
      <table class="ladder" style="margin-top:10px"><tr><th>Net by ticket →</th><th class="n">$1,000</th><th class="n">$5,000</th><th class="n">$25,000</th></tr>${grid}</table>
      <p class="note">Break-even odds at this ticket: ${p.breakEvenOdds >= 1 ? 'none, even a sure token would not pay' : pct(p.breakEvenOdds, 1)} (model ${pct(r.odds, 1)}). Verdict: FARM clears $${A.hourly}/h, THIN is positive but under it, SKIP loses money. Gas and transfer costs are typical figures per chain, listed in CHAIN in radar.js.</p></div></div>`;
  }

  function traded() {
    const rows = M.traded.slice(0, 22).map((t) => `<tr><td><b>${esc(t.name)}</b> <span class="sub">${esc(t.cat)}</span></td><td class="n">${money(t.tvl)}</td><td class="n">${money(t.mcap)}</td><td class="n">${money(t.fit)}</td><td class="n">×${(t.mcap / t.fit).toFixed(2)}</td></tr>`).join('');
    return `<div class="panel"><h2>Token trades · ${M.traded.length} priced comps, never ranked <span>· the launch-value curve is fitted on these; ${C.nocap} more record a token with no usable cap</span></h2><table class="alloc"><tr><th>Token (largest protocol)</th><th class="n">TVL</th><th class="n">Market cap</th><th class="n">Curve says</th><th class="n">Real ÷ curve</th></tr>${rows}</table></div>`;
  }

  function render() {
    document.getElementById('meta').textContent = `DefiLlama snapshot ${M.asOf} · ${M.ledger.total} protocols · refitted in this browser by radar.js · no network`;
    const open = st.open && M.rows.find((r) => r.slug === st.open);
    if (open) { app.innerHTML = hero() + detail(open); return; }
    const rows = filtered();
    app.innerHTML = hero() + kpis() + formula() + ledger() + evidence() + controls() + desk() + (st.view === 'traded' ? traded() : stateLine(rows.length) + boardTable(rows));
    app.setAttribute('aria-busy', 'false');
  }

  app.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-k]'), h = e.target.closest('th[data-sort]'), row = e.target.closest('tr[data-open]');
    if (b) { const v = b.dataset.v; st[b.dataset.k] = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v; }
    else if (e.target.closest('[data-back]')) st.open = null;
    else if (h && h.dataset.sort) { if (st.sort === h.dataset.sort) st.dir = -st.dir; else { st.sort = h.dataset.sort; st.dir = -1; } }
    else if (row) { st.open = row.dataset.open; window.scrollTo(0, 0); }
    else return;
    render();
  });
  app.addEventListener('change', (e) => { const k = e.target.dataset.k; if (k) { st[k] = e.target.value; render(); } });
  app.addEventListener('input', (e) => { if (e.target.dataset.k === 'q') { st.q = e.target.value; render(); const s = app.querySelector('input[type=search]'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); } });
  window.radarModel = M;
  window.radarView = (patch) => { Object.assign(st, patch); render(); }; // used to stage the three screenshots
  render();
})();
