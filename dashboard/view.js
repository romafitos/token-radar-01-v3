(function () {
'use strict';
const S = window.SNAPSHOT, R = window.Radar;
const app = document.getElementById('app');
if (!S || !R) { app.textContent = 'data.js or radar.js is missing.'; return; }
const M = R.build(S), A = R.ASSUME, checks = R.checkBoard(M, window.BOARD_CHECK, S);
const st = { open: null, tier: 'all', verdict: 'all', cat: 'all', chain: 'all', minTvl: 0, q: '',
sort: 'implied', dir: -1, ticket: 0, share: A.dropShare, weeks: A.horizonWeeks, inline: null, budget: 5000, head: true, answer: true, evidence: true, desk: false, limit: 18 };

const money = (n) => { const a = Math.abs(n), s = n < 0 ? '-' : '';
return a >= 1e9 ? s + '$' + (a / 1e9).toFixed(2) + 'B' : a >= 1e6 ? s + '$' + (a / 1e6).toFixed(1) + 'M' : a >= 1e4 ? s + '$' + (a / 1e3).toFixed(1) + 'K' : s + '$' + (a >= 10 || a === 0 ? Math.round(a).toLocaleString('en-US') : a.toFixed(2)); };
const signed = (n) => (n >= 0 ? '+' : '') + money(n);
const pct = (x, d = 0) => (x * 100).toFixed(d) + '%';
const age = (d) => (d === null ? 'not dated' : d >= 365 ? (d / 365).toFixed(1) + ' yr' : d + ' d');
const chg = (c) => (c === null ? 'n/a' : (c > 0 ? '+' : '') + c.toFixed(1) + '%');
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const TIER = { watchlist: 'Watchlist', offlist: 'Off-list', early: 'Early' };
const tag = (t) => `<span class="tag ${t}">${TIER[t].toUpperCase()}</span>`;
const kinTag = (r) => (r.kin ? `<span class="tag kin" title="family token: ${esc(r.kin)}">KIN</span>` : '');
const opt = () => ({ ticket: st.ticket, dropShare: st.share, horizonWeeks: st.weeks });

const planCache = new Map();
function plan(r) {
const key = r.slug + '|' + st.ticket + '|' + st.share + '|' + st.weeks;
if (!planCache.has(key)) planCache.set(key, R.sizePlan(r, opt()));
return planCache.get(key);
}

const C = M.ledger.count, VL = M.value.ladder, OL = M.odds.ladder;
const keptV = VL.keys.length, keptO = OL.keys.length, nV = VL.steps.length - 1, nO = OL.steps.length - 1;
function hero() {
return `<div class="hero"><em>${M.rows.length}</em> pre-token protocols ranked · watchlist <em>${C.watchlist}/${M.watchlist}</em> · ${C.priced} traded set aside · ${M.ledger.total}/${M.ledger.total} accounted</div>`;
}
function kpis() {
const v = VL.final, o = OL.final, w = M.rows.map((r) => r.rankHi - r.rankLo).sort((x, y) => x - y), t10 = M.rows.slice(0, 10).filter((r) => r.rankHi <= 10).length;
return `<div class="kpis">
<div class="kpi"><h3>Held-out value miss</h3><div class="big">×${v.wf.toFixed(2)} <small>vs ×${VL.base.wf.toFixed(2)} flat</small></div><p>WF median (mean ×${v.wfMean.toFixed(2)}); LOO ×${v.loo.toFixed(2)} med, ×${v.looMean.toFixed(2)} mean; ${M.comps} clean comps, capped ${money(M.capUsd)}</p></div>
<div class="kpi"><h3>Is the range honest?</h3><div class="big">${pct(v.inside50[1])} · ${pct(v.inside80[1])} <small>held out</small></div><p>stated 50% · 80%, walk-forward; LOO ${pct(v.inside50[0])} · ${pct(v.inside80[0])}; within ×3 ${pct(v.within3[1])}</p></div>
<div class="kpi"><h3>Token odds, held-out</h3><div class="big">AUC ${o.aucCv.toFixed(2)} <small>Brier ${o.cv.toFixed(3)} vs ${OL.base.cv.toFixed(3)} base</small></div><p>ten-fold; WF AUC ${o.aucWf.toFixed(2)}, Brier ${o.wf.toFixed(3)} vs ${OL.base.wf.toFixed(3)}; ${M.peers} peers, ${M.peersWithToken} with token</p></div>
<div class="kpi"><h3>Terms that survived</h3><div class="big">${keptV} of ${nV} · ${keptO} of ${nO}</div><p>value · odds; both held-out tests must improve</p></div>
<div class="kpi"><h3>Rank stability</h3><div class="big">±${(w[w.length >> 1] / 2).toFixed(1)} <small>places</small></div><p>median P10–P90, ${A.refits} refits; ${t10}/10 stay top 10</p></div>
</div>`;
}
const sweeps = {};
function answer() {
const SW = sweeps[st.weeks] || (sweeps[st.weeks] = R.shareSweep(M.rows, [0.05, 0.1, 0.2, 0.3], { horizonWeeks: st.weeks }));
const now = SW.find((x) => x.share === st.share) || SW[1], a = now.best, be = M.rows.map((r) => r.plan.breakEvenShare).sort((x, y) => x - y);
const top = M.rows.slice(0, 10).map((r) => r.plan.breakEvenShare), pk = a.picks.map((c) => `<li><b>${esc(c.r.name)}</b> · ${money(c.p.ticket)} on ${esc(c.p.chain.name)} · <span class="pos">${signed(c.p.net)}</span> in ${c.p.hours.toFixed(1)} h</li>`).join('');
const sw = SW.map((x) => `<tr class="${x === now ? 'on' : ''}"><td>${pct(x.share)}</td><td class="n">${x.positive}</td><td class="n">${x.farm}</td><td class="n ${x.best.net > 0.5 ? 'pos' : ''}">${signed(x.best.net)}</td><td class="n ${x.big.net > 0.5 ? 'pos' : ''}">${signed(x.big.net)}</td></tr>`).join('');
return `<div class="answer"><div><h2>Best farms · $5,000 at a ${pct(st.share)} drop share, ${st.weeks} weeks</h2><div class="big">${a.picks.length ? `${a.picks.length} farms → <span class="pos">${signed(a.net)}</span> net of all costs, ${a.hours.toFixed(1)} h` : 'Hold T-bills: no plan nets above zero'}</div><ol>${pk}</ol>
<p class="note"><span class="fn">sizePlan()</span> gives each row the smallest $1K–$25K ticket (≤0.1% of pool) clearing $${A.hourly}/h: <b>${now.farm} FARM</b>, ${now.positive - now.farm} THIN. The 10 largest pools need ${pct(Math.min(...top))}–${pct(Math.max(...top))} of a launch to break even: SKIP.</p></div>
<div><h2><span class="fn">shareSweep()</span> · the assumption that decides verdicts</h2><table class="ladder sw"><tr><th>Drop share</th><th class="n">Net positive</th><th class="n">FARM, sized</th><th class="n">Best $5K</th><th class="n">Best $25K</th></tr>${sw}</table>
<p class="note">Half the plans break even at ≤${pct(be[be.length >> 1])} drop share. Gas = stated assumptions (CHAIN).</p></div></div>`;
}
function formula() {
const g = VL.steps.find((s) => s.label.includes('growth')), y = VL.steps.find((s) => s.label.includes('years'));
return `<div class="formula"><span class="fn">impliedValue()</span> = <span class="fn">launchValue</span>(<b>TVL, category</b>) × <span class="fn">launchOdds</span>(<b>TVL, category, time with no token, 7-day growth, family token</b>). Launch value = exp(${M.value.model.beta[0].toFixed(2)} + ${M.value.model.beta[1].toFixed(3)} × ln(TVL / $100M) + shrunken category effect), capped at ${money(M.capUsd)} (P80 clean comp), fitted on ${M.comps} clean comps (cap $1M–$200M; ${M.dead} dead + ${M.mega} mega of ${M.compsAll} priced set aside). Growth/age tested in value, rejected held-out (WF ×${g.wf.toFixed(2)}/×${y.wf.toFixed(2)} vs ×${VL.final.wf.toFixed(2)}); they enter via odds on ${M.peers} peers (<span class="fn">valueLadder()</span>, <span class="fn">oddsLadder()</span>). A token is never promised.</div>`;
}
function ledger() {
const parts = [['watchlist', 'Ranked · watchlist', 'var(--watch)'], ['offlist', 'Ranked · off-list, above the floor', 'var(--off)'], ['early', 'Ranked · early, below the floor', 'var(--early)'],
['priced', `Token trades (${M.comps} clean comps, cap $1M–$200M; ${M.dead} dead + ${M.mega} mega set aside)`, '#c9a227'], ['nocap', 'Token recorded · no usable cap', '#e3cf8c'], ['out_bridge', 'Set aside · bridge', '#7d8790'],
['out_exchange', 'Set aside · exchange', '#9aa3ab'], ['out_staked', 'Set aside · liquid staking', '#b5bcc2'], ['out_versioned', 'Set aside · versioned name', '#cfd4d8'], ['out_wrapped', 'Set aside · wrapped / staked name', '#dfe2e5']];
const bar = parts.map(([k, , c]) => `<i style="width:${(100 * (C[k] || 0)) / M.ledger.total}%;background:${c}"></i>`).join('');
const leg = parts.map(([k, l, c]) => `<span><i style="background:${c}"></i>${l} <b>${C[k] || 0}</b></span>`).join('');
const pills = checks.map((c) => `<span class="pill ${c.ok ? '' : 'bad'}">${c.ok ? '✓' : '✗'} ${esc(c.text)}</span>`).join('');
return `<div class="panel"><h2>Protocol ledger <span>· <span class="fn">ledgerOf()</span>: all ${M.ledger.total} protocols, one group each</span></h2>
<div class="bar">${bar}</div><div class="legend">${leg}</div><div class="pills">${pills}</div></div>`;
}
function evidence() {
if (!st.evidence) return '';
const vrow = (s) => `<tr><td>${esc(s.label)}</td><td class="n">×${s.loo.toFixed(2)} · ×${s.looMean.toFixed(2)}</td><td class="n">×${s.wf.toFixed(2)} · ×${s.wfMean.toFixed(2)}</td><td class="${s.verdict === 'kept' ? 'kept' : s.verdict === 'baseline' ? '' : 'notkept'}">${s.verdict.replace('tested, ', '')}</td></tr>`;
const orow = (s) => `<tr><td>${esc(s.label)}</td><td class="n">${s.cv.toFixed(3)} · ${s.label[0] === '+' ? s.aucCv.toFixed(2) : '–'}</td><td class="n">${s.wf.toFixed(3)}</td><td class="${s.verdict === 'kept' ? 'kept' : s.verdict === 'baseline' ? '' : 'notkept'}">${s.verdict.replace('tested, ', '')}</td></tr>`;
const se = M.value.se, b = M.odds.model.beta, keys = M.odds.model.terms.map((t) => t.key);
const coef = (k, lbl) => { const j = keys.indexOf(k); return j < 0 ? '' : `${lbl} ${b[j + 1] >= 0 ? '+' : ''}${b[j + 1].toFixed(2)} ± ${(se[k] || 0).toFixed(2)}`; };
return `<div class="panel"><h2>Out-of-sample evidence <span>· <span class="fn">valueLadder()</span> <span class="fn">oddsLadder()</span>: kept only if BOTH tests improve (walk-forward: older predict newer)</span></h2>
<div class="two"><table class="ladder"><tr><th>Launch value · term</th><th class="n">LOO med · mean</th><th class="n">WF med · mean</th><th></th></tr>${VL.steps.map(vrow).join('')}</table>
<table class="ladder"><tr><th>Token odds · term</th><th class="n">Ten-fold Brier · AUC</th><th class="n">WF</th><th></th></tr>${OL.steps.map(orow).join('')}</table>
<div><p class="note">Value miss is on the ${M.comps} clean comps only (cap $1M–$200M; ${M.dead} dead + ${M.mega} mega of ${M.compsAll} priced excluded; launch capped P80 = ${money(M.capUsd)}).</p>
<p class="note">Odds peers: all but bridges/exchanges/liquid staking. Family flag (<span class="fn">kinOf()</span>) is from snapshot names only — a sibling already records a token, observable pre-launch, never the row's own: ${M.peersKin}/${M.peers} peers, ${M.kin} ranked KIN rows. Yield-family tested, rejected (WF worsens).</p>
<p class="note"><b>Bootstrap, ${A.refits} refits:</b> size slope ${M.value.model.beta[1].toFixed(3)} ± ${(se.slope || 0).toFixed(3)}; odds ${[coef('yearsLin', 'years'), coef('size', 'ln TVL'), coef('growth', '7-day growth'), coef('kin', 'family token')].filter(Boolean).join(', ')}. Board rank ranges = P10–P90 over these.</p></div></div></div>`;
}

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
if (!f.length) f.push('none');
return `<div class="state">Showing <b>${n} of ${M.rows.length}</b> ranked rows · filter: <b>${f.join(' · ')}</b> · sorted by <b>${SORTNAME[st.sort]} ${st.dir < 0 ? '↓' : '↑'}</b> · ticket <b>${st.ticket ? money(st.ticket) : 'sized per row'}</b> · drop share <b>${pct(st.share)}</b> · horizon <b>${st.weeks} weeks</b></div>`;
}
function controls() {
return `<div class="controls"><span class="lbl">Tier</span>${seg('tier', [['all', 'All'], ['watchlist', `Watchlist ${C.watchlist}`], ['offlist', `Off-list ${C.offlist}`], ['early', `Early ${C.early}`]])}
<span class="lbl">Verdict</span>${seg('verdict', [['all', 'All'], ['FARM', 'Farm'], ['THIN', 'Thin'], ['SKIP', 'Skip']])}
<span class="lbl">TVL</span>${seg('minTvl', [[0, 'Any'], [1e7, '≥ $10M'], [5e7, '≥ $50M'], [1e8, '≥ $100M']])}
${seg('desk', [[false, 'Board only'], [true, 'Best farms for a budget']])}</div>
<div class="controls"><select data-k="cat"><option value="all">All categories</option>${cats.map((c) => `<option ${st.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
<select data-k="chain"><option value="all">All chains</option>${chains.map((c) => `<option ${st.chain === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
<input type="search" data-k="q" placeholder="Search name, chain, category" value="${esc(st.q)}">
<span class="lbl">Ticket</span>${seg('ticket', [[0, 'Sized'], [1000, '$1K'], [5000, '$5K'], [25000, '$25K']])}
<span class="lbl">Drop share</span>${seg('share', [[0.05, '5%'], [0.1, '10%'], [0.2, '20%']])}
<span class="lbl">Horizon</span><input type="range" data-k="weeks" min="2" max="26" step="1" value="${st.weeks}"><b>${st.weeks} wk</b>
<button class="exp" data-exp="csv">CSV</button><button class="exp" data-exp="json">JSON</button></div>`;
}

function th(key, label, n) {
const on = st.sort === key;
return `<th class="${n ? 'n' : ''} ${on ? 'on' : ''}" data-sort="${key || ''}">${label}${on ? (st.dir < 0 ? ' ↓' : ' ↑') : ''}</th>`;
}
function boardTable(rows) {
const body = rows.slice(0, st.limit).map((r) => { const p = plan(r);
return `<tr class="row" data-open="${esc(r.slug)}"><td class="n"><b>${r.rank}</b><div class="sub">${r.rankLo}–${r.rankHi}</div></td>
<td><span class="name">${esc(r.name)}</span>${tag(r.tier)}${kinTag(r)}<div class="sub">${esc(r.cat)} · ${esc(r.chains[0] || 'n/a')}${r.chains.length > 1 ? ' +' + (r.chains.length - 1) : ''}</div></td>
<td class="n">${money(r.tvl)}</td><td class="n ${r.chg > 0 ? 'pos' : r.chg < 0 ? 'neg' : ''}">${chg(r.chg)}</td><td class="n">${age(r.ageDays)}</td>
<td class="n">${pct(r.odds)}<span class="oddsbar"><i style="width:${pct(r.odds)}"></i></span></td>
<td class="n"><span class="iv">${money(r.implied)}</span><div class="sub">${money(r.p25)}–${money(r.p75)}</div></td>
<td class="pl"><span class="v ${p.verdict}">${p.verdict}</span> ${p.kind}<div class="sub">${p.verdict === 'SKIP' ? `pays at ${p.breakEvenShare > 1 ? '>100%' : pct(p.breakEvenShare)} drop` : `${money(p.ticket)} · ${esc(p.chain.name)}`}</div></td>
<td class="n ${p.net > 0 ? 'pos' : 'neg'}"><b>${signed(p.net)}</b><div class="sub">${money(p.cost)} cost · ${p.hours.toFixed(1)} h</div></td>
<td class="n">${signed(p.perHour)}/h<div class="sub"><button class="plan" data-inline="${esc(r.slug)}">${p.steps.length} steps · ${p.horizonDays} d ${st.inline === r.slug ? '▴' : '▾'}</button></div></td></tr>${st.inline === r.slug ? inlinePlan(r, p) : ''}`; }).join('');
const more = rows.length > st.limit ? `<tr><td colspan="10" class="sub" style="text-align:center">${rows.length - st.limit} more rows; sort or filter</td></tr>` : '';
return `<div class="board"><table><thead><tr>${th('', '# · range', 1)}<th>Protocol</th>${th('tvl', 'TVL', 1)}${th('chg', '7D', 1)}${th('age', 'No token for', 1)}${th('odds', 'Token odds', 1)}${th('implied', 'Implied value · P25–P75', 1)}<th>Plan</th>${th('net', 'Net of costs', 1)}${th('hour', 'Net / hour', 1)}</tr></thead><tbody>${body}${more}</tbody></table></div>`;
}
function inlinePlan(r, p) {
return `<tr class="inl"><td></td><td colspan="9"><table class="steps"><tr><th>When</th><th>Step · ${esc(r.name)} on ${esc(p.chain.name)}, ${money(p.ticket)}</th><th class="n">Cost</th><th class="n">Time</th></tr>${p.steps.map((s) => `<tr><td class="when">${esc(s.when)}</td><td>${esc(s.text)}</td><td class="n">${money(s.usd)}</td><td class="n">${s.min} min</td></tr>`).join('')}</table></td></tr>`;
}
function exportRows(kind) {
const rows = filtered().map((r) => { const p = plan(r); return { rank: r.rank, slug: r.slug, name: r.name, tier: r.tier, category: r.cat, tvl_usd: r.tvl, change_7d: r.chg, days_no_token: r.ageDays,
token_odds: +r.odds.toFixed(4), implied_value_usd: r.implied, p25_usd: Math.round(r.p25), p75_usd: Math.round(r.p75), verdict: p.verdict, ticket_usd: p.ticket, chain: p.chain.name, cost_usd: +p.cost.toFixed(2), net_usd: +p.net.toFixed(2), hours: +p.hours.toFixed(2) }; });
const text = kind === 'json' ? JSON.stringify(rows, null, 1) : [Object.keys(rows[0] || {}).join(',')].concat(rows.map((o) => Object.values(o).map((v) => (typeof v === 'string' ? JSON.stringify(v) : v)).join(','))).join('\n');
const a = document.createElement('a');
a.href = URL.createObjectURL(new Blob([text], { type: kind === 'json' ? 'application/json' : 'text/csv' }));
a.download = `pre-token-radar-${M.asOf.slice(0, 10)}.${kind}`; a.click();
}
function desk() {
if (!st.desk) return '';
const a = R.allocate(filtered(), st.budget, { dropShare: st.share, horizonWeeks: st.weeks });
const rows = a.picks.map((c, i) => `<tr><td>${i + 1}</td><td><b>${esc(c.r.name)}</b> <span class="sub">${esc(c.r.cat)} · ${esc(c.p.chain.name)}</span></td><td class="n">${money(c.p.ticket)}</td><td class="n">${money(c.p.cost)}</td><td class="n">${money(c.p.drop)}</td><td class="n pos">${signed(c.p.net)}</td><td class="n">${c.p.hours.toFixed(1)} h</td><td class="n">${signed(c.p.perHour)}/h</td><td><span class="v ${c.p.verdict}">${c.p.verdict}</span></td></tr>`).join('');
return `<div class="panel"><h2>Best farms for ${seg('budget', [[1000, '$1,000'], [5000, '$5,000'], [25000, '$25,000']])} <span>· <span class="fn">allocate()</span> over rows shown: best net/$ first, ≤40% in one farm</span></h2>
${a.picks.length ? `<table class="alloc"><tr><th>#</th><th>Protocol</th><th class="n">Ticket</th><th class="n">Cost</th><th class="n">Expected drop</th><th class="n">Net</th><th class="n">Time</th><th class="n">Per hour</th><th>Verdict</th></tr>${rows}
<tfoot><tr><td></td><td>${a.picks.length} farms · ${money(st.budget - a.deployed)} left in T-bills</td><td class="n">${money(a.deployed)}</td><td class="n">${money(a.cost)}</td><td class="n">${money(a.drop)}</td><td class="n pos">${signed(a.net)}</td><td class="n">${a.hours.toFixed(1)} h</td><td class="n">${signed(a.net / Math.max(a.hours, 0.1))}/h</td><td></td></tr></tfoot></table>`
: `<p>No row shown nets above zero at a ${pct(st.share)} drop share: hold T-bills, or widen the filter.</p>`}</div>`;
}

function detail(r) {
const p = plan(r), x = R.explain(M, r), mv = R.valueMoves(M, r), grid = R.dropGrid(r, st.weeks), peers = R.pricedPeers(M, r), ex = R.exitByWeek(r, { ticket: p.ticket, dropShare: st.share });
const steps = p.steps.map((s, i) => `<tr><td>${i + 1}</td><td class="when">${esc(s.when)}</td><td>${esc(s.text)}</td><td class="n">${money(s.usd)}</td><td class="n">${s.min} min</td></tr>`).join('');
const vs = (k) => VL.steps.find((s) => s.label.includes(k)), os = (k) => OL.steps.find((s) => s.label.includes(k)), tv = (s) => `<span class="${s.verdict === 'kept' ? 'kept' : 'notkept'}">${s.verdict === 'kept' ? 'kept' : 'rejected'}</span> ×${s.loo.toFixed(2)} · ×${s.wf.toFixed(2)}`;
const enter = [['TVL + category', vs('size'), os('size'), money(x.launch) + ', in odds'], ['7-day growth', vs('growth'), os('growth'), '× ' + x.growthX.toFixed(3)], ['Time with no token', vs('years'), os('years listed'), '× ' + x.ageX.toFixed(3)], ['Family token', vs('category'), os('family'), '× ' + x.kinX.toFixed(3)]]
.map(([n, v, o, e]) => `<tr><td>${n}</td><td class="n">${tv(v)}</td><td class="n"><span class="kept">kept</span> ${o.cv.toFixed(3)} · ${o.wf.toFixed(3)}</td><td class="n">${e}</td></tr>`).join('');
const cell = (q) => `<td class="n"><span class="sub">${money(q.drop)}</span> <b class="${q.net > 0 ? 'pos' : 'neg'}">${signed(q.net)}</b></td>`;
return `<div class="dhead"><button class="back" data-back="1">← Board</button><h1>${esc(r.name)}</h1>${tag(r.tier)}${kinTag(r)}<span class="sub">rank <b>#${r.rank}</b> (range ${r.rankLo}–${r.rankHi} over ${A.refits} refits) · ${esc(r.cat)} · ${esc(r.chains.join(', ') || 'no chain listed')}</span></div>
<div class="detail"><div class="panel calc"><h2>How <span class="fn">impliedValue()</span> is built for this row</h2>
<p class="eq">implied value = <span class="fn">launchValue</span>(TVL, category) × <span class="fn">launchOdds</span>(TVL, category, time with no token, 7-day growth, family token)</p>
<div class="row2"><span>Value · TVL ${money(r.tvl)} → size curve + shrunken category, ${M.comps} clean comps, capped ${money(M.capUsd)}</span><b>${money(x.launch)}</b></div>
<div class="row2"><span>Base odds · peer of this size+category, age ${x.refYears.toFixed(1)} yr, flat week, no family token</span><b>base ${pct(x.oddsRef, 1)}</b></div>
<div class="row2"><span>Odds · family already records a token: ${r.kin ? esc(r.kin) : 'none'}</span><b>× ${x.kinX.toFixed(3)}</b></div>
<div class="row2"><span>Odds · time with no token: ${age(r.ageDays)}</span><b>× ${x.ageX.toFixed(3)}</b></div>
<div class="row2"><span>Odds · 7-day growth: ${chg(r.chg)}</span><b>× ${x.growthX.toFixed(3)}</b></div>
<div class="row2 total"><span>= ${money(x.launch)} × ${pct(x.odds, 1)} row odds <small>(base × family × age × growth)</small></span><b>${money(x.implied)}</b></div>
<h2 class="mt">Where each figure enters · held-out tests</h2>
<table class="ladder"><tr><th>Figure</th><th class="n">In value: LOO · WF miss</th><th class="n">In odds: Brier · WF</th><th class="n">This row</th></tr>${enter}</table>
<p class="note">Size + shrunken category on ${M.comps} clean comps misses ×${VL.final.loo.toFixed(2)} · ×${VL.final.wf.toFixed(2)} median (mean ×${VL.final.looMean.toFixed(2)} · ×${VL.final.wfMean.toFixed(2)}; flat ×${VL.base.loo.toFixed(2)} · ×${VL.base.wf.toFixed(2)}). Growth/age in value made WF worse; they enter via odds, where both tests improve (${M.peers} peers, AUC ${OL.final.aucCv.toFixed(2)}). Family flag: snapshot names only. Odds are the peers' record, not a promise.</p>
<h2 class="mt">What moves the value · <span class="fn">valueMoves()</span></h2>
<table class="ladder"><tr><th>If, all else as today</th><th class="n">Implied value</th><th class="n">Change</th></tr>${mv.map((m) => `<tr><td>${m.label}</td><td class="n">${money(m.value)}</td><td class="n ${m.x >= 1 ? 'pos' : 'neg'}">×${m.x.toFixed(2)}</td></tr>`).join('')}</table>
<h2 class="mt">Nearest priced peers · <span class="fn">pricedPeers()</span></h2>
<table class="ladder"><tr><th>Token trades</th><th class="n">TVL</th><th class="n">Market cap</th><th class="n">Curve said</th><th class="n">Miss</th></tr>${peers.map((t) => `<tr><td>${esc(t.name)}</td><td class="n">${money(t.tvl)}</td><td class="n">${money(t.mcap)}</td><td class="n">${money(t.fit)}</td><td class="n">×${t.miss.toFixed(2)}</td></tr>`).join('')}</table></div>
<div class="panel"><h2><span class="fn">farmPlan()</span>: ${p.kind} on ${esc(p.chain.name)}, ${money(p.ticket)}, ${p.horizonDays} days · ${p.steps.length} steps</h2>
<table class="steps"><tr><th>#</th><th>When</th><th>Step</th><th class="n">Cost</th><th class="n">Time</th></tr>${steps}
<tfoot><tr><td></td><td>Total</td><td>expected drop ${money(p.drop)} = implied value × ${pct(st.share)} × your share of counted dollar-days</td><td class="n">${money(p.cost)}</td><td class="n">${p.hours.toFixed(1)} h</td></tr></tfoot></table>
<div class="verdictbox"><div><span>Net vs T-bill</span><b class="${p.net > 0 ? 'pos' : 'neg'}">${signed(p.net)}</b> <span class="v ${p.verdict}">${p.verdict}</span></div><div><span>Per hour</span><b>${signed(p.perHour)}</b></div>
<div><span>Break-even ticket</span><b>${p.breakEvenTicket === null ? 'none' : money(p.breakEvenTicket)}</b></div><div><span>Break-even drop share</span><b>${pct(p.breakEvenShare, 1)}</b></div></div>
<h2 class="mt">Pro-rata drop, then net · ticket × drop share · <span class="fn">dropGrid()</span></h2>
<table class="ladder"><tr><th>Ticket · pool share</th><th class="n">5%</th><th class="n">10%</th><th class="n">20%</th><th class="n">30%</th></tr>${grid.map((g) => `<tr><td>${money(g.ticket)} · ${pct(g.pool, 3)}</td>${g.cells.map(cell).join('')}</tr>`).join('')}</table>
<h2 class="mt">Exit week by week · ${money(p.ticket)} · <span class="fn">exitByWeek()</span></h2>
<table class="ladder"><tr><th>Exit after</th>${ex.map((e) => `<th class="n">${e.weeks} wk</th>`).join('')}</tr><tr><td>Expected drop</td>${ex.map((e) => `<td class="n">${money(e.drop)}</td>`).join('')}</tr><tr><td>All costs</td>${ex.map((e) => `<td class="n">${money(e.cost)}</td>`).join('')}</tr><tr><td>Net</td>${ex.map((e) => `<td class="n ${e.net > 0 ? 'pos' : 'neg'}"><b>${signed(e.net)}</b></td>`).join('')}</tr><tr><td>Verdict</td>${ex.map((e) => `<td class="n"><span class="v ${e.verdict}">${e.verdict}</span></td>`).join('')}</tr></table>
<p class="note">Pool share = your dollar-days / counted pool's. Break-even odds ${p.breakEvenOdds >= 1 ? 'none' : pct(p.breakEvenOdds, 1)} (model ${pct(r.odds, 1)}). <span class="fn">sizePlan()</span>: smallest $1K–$25K clearing $${A.hourly}/h = FARM; THIN positive, SKIP loses.</p></div></div>`;
}

function render() {
document.getElementById('meta').textContent = `Snapshot ${M.asOf} · ${M.ledger.total} protocols · refitted in-browser by radar.js · no network`;
const open = st.open && M.rows.find((r) => r.slug === st.open);
if (open) { app.innerHTML = detail(open); return; }
const rows = filtered();
app.innerHTML = hero() + (st.answer ? answer() : '') + (st.head ? kpis() + formula() + ledger() : '') + evidence() + controls() + desk() + stateLine(rows.length) + boardTable(rows);
app.setAttribute('aria-busy', 'false');
}

app.addEventListener('click', (e) => {
const b = e.target.closest('button[data-k]'), h = e.target.closest('th[data-sort]'), row = e.target.closest('tr[data-open]'), il = e.target.closest('[data-inline]'), x = e.target.closest('[data-exp]');
if (x) { exportRows(x.dataset.exp); return; }
if (il) st.inline = st.inline === il.dataset.inline ? null : il.dataset.inline;
else if (b) { const v = b.dataset.v; st[b.dataset.k] = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v; }
else if (e.target.closest('[data-back]')) st.open = null;
else if (h && h.dataset.sort) { if (st.sort === h.dataset.sort) st.dir = -st.dir; else { st.sort = h.dataset.sort; st.dir = -1; } }
else if (row) { st.open = row.dataset.open; window.scrollTo(0, 0); }
else return;
render();
});
app.addEventListener('change', (e) => { const k = e.target.dataset.k; if (k) { st[k] = k === 'weeks' ? +e.target.value : e.target.value; render(); } });
app.addEventListener('input', (e) => { if (e.target.dataset.k === 'q') { st.q = e.target.value; render(); const s = app.querySelector('input[type=search]'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); } });
window.radarModel = M;
window.radarView = (patch) => { Object.assign(st, patch); render(); };
render();
})();
