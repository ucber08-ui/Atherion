'use strict';
// ATHERION Mini App front end. All balances and rewards come from the server (Supabase Edge Function "api").
const API = 'https://hrfdyhdlhqrkxwasthoe.supabase.co/functions/v1/api';
const APP_LINK = 'https://t.me/Atherion_ath_bot/app'; // set to your Mini App link after /newapp in BotFather
const BOT_LINK = 'https://t.me/Atherion_ath_bot';
const tg = window.Telegram && Telegram.WebApp;
if (tg) { tg.ready(); tg.expand(); try { tg.setHeaderColor('#0A0A0B'); tg.setBackgroundColor('#0A0A0B'); tg.disableVerticalSwipes && tg.disableVerticalSwipes(); } catch (e) {} }

const $ = (s) => document.querySelector(s);
const fmt = (n, d = 2) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ERR = {
  unauthorized: 'Open ATHERION inside Telegram.', server_not_configured: 'Server is not configured yet.', rate_limited: 'Too fast. Try again in a moment.',
  not_configured: 'Not available yet. Rewards for this feature have not been announced.', insufficient_ep: 'Not enough EP.', earning_closed: 'EP earning has ended.',
  duplicate_request: 'Duplicate request ignored.', already_claimed: 'Already claimed.', mining_active: 'Mining is already running.', claim_first: 'Claim your mining reward first.',
  session_not_finished: 'Mining session is not finished yet.', no_session: 'No mining session.', max_level: 'Maximum level reached.', daily_limit: 'Daily limit reached.',
  world_locked: 'This Universe is locked.', not_respawned: 'This crystal has not respawned yet.', not_subscribed: 'Subscribe to the channel first.', mission_unavailable: 'Mission is not available.',
  exchange_not_open: 'Exchange is not open.', exceeds_regular_limit: 'Amount exceeds the remaining regular Exchange limit.', below_min: 'Below the minimum amount.', above_max: 'Above the maximum amount.',
  final_not_open: 'Final Distribution is not open.', invalid_amount: 'Invalid amount.', invalid_input: 'Invalid input.', network: 'Connection problem.', server_error: 'Server error. Try again.',
};
const errText = (e) => ERR[e.message] || ('Error: ' + e.message);
async function call(action, params) {
  let r, j;
  try { r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, params: params || {}, initData: tg ? tg.initData : '' }) }); j = await r.json(); }
  catch (e) { throw new Error('network'); }
  if (!j.ok) throw new Error(j.error || 'server_error');
  return j.data;
}
let tt;
function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'show' + (bad ? ' bad' : ''); clearTimeout(tt); tt = setTimeout(() => (t.className = ''), 2600); }
function modal(html) { const m = $('#modal'); m.innerHTML = '<div class="modal"><div class="card">' + html + '<button class="btn" data-act="closeModal">OK</button></div></div>'; }

const S = { me: null, tab: 'home', pending: 0, inflight: false, seq: 0, off: 0, energy: 0, snapAt: Date.now(), cleanup: null, uni: null };
const TABS = [
  ['home', 'Home', '<path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/>'],
  ['upgrade', 'Upgrade', '<path d="M12 19V5M5 12l7-7 7 7"/>'],
  ['missions', 'Missions', '<path d="M10 6h10M10 12h10M10 18h10M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/>'],
  ['arcade', 'Arcade', '<rect x="3" y="7" width="18" height="10" rx="5"/><path d="M8 10v4M6 12h4M16 11h.01M18 13h.01"/>'],
  ['universe', 'Universe', '<circle cx="12" cy="12" r="3.5"/><ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-25 12 12)"/>'],
  ['leaderboard', 'Leaderboard', '<path d="M5 20v-8M12 20V5M19 20V9"/>'],
];
$('#nav').innerHTML = TABS.map((t) => `<button data-act="tab" data-tab="${t[0]}"><svg viewBox="0 0 24 24">${t[2]}</svg>${t[1]}</button>`).join('');

function paintBal() { if (!S.me) return; $('#ep').textContent = fmt(S.me.user.ep); $('#ath').textContent = fmt(S.me.user.ath, 4); }
async function refresh() {
  S.me = await call('me'); S.off = Date.parse(S.me.mining.now) - Date.now(); S.energy = S.me.energy.current; S.snapAt = Date.now(); paintBal();
}
const serverNow = () => Date.now() + S.off;

function setTab(t) {
  if (S.cleanup) { S.cleanup(); S.cleanup = null; }
  S.tab = t; document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  $('#ttl').textContent = TABS.find((x) => x[0] === t)[1].toUpperCase();
  $('#main').className = t === 'home' ? 'home' : ''; $('#main').scrollTop = 0;
  ({ home: viewHome, upgrade: viewUpgrade, missions: viewMissions, arcade: viewArcade, universe: viewUniverse, leaderboard: viewBoard })[t]();
}

/* ---------- HOME: Tap + Mining ---------- */
const CRYSTAL = '<svg viewBox="0 0 200 220"><defs><linearGradient id="gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4A4C51"/><stop offset="1" stop-color="#17181A"/></linearGradient><linearGradient id="gr" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C9CCD1"/><stop offset="1" stop-color="#4B4D52"/></linearGradient><linearGradient id="gt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F1F2F4"/><stop offset="1" stop-color="#9A9DA3"/></linearGradient><radialGradient id="gg"><stop offset="0" stop-color="#2C2D30"/><stop offset="1" stop-color="#0A0A0B" stop-opacity="0"/></radialGradient></defs><ellipse cx="100" cy="112" rx="98" ry="104" fill="url(#gg)"/><polygon points="100,8 32,52 32,150 100,212" fill="url(#gl)"/><polygon points="100,8 168,52 168,150 100,212" fill="url(#gr)"/><polygon points="32,52 100,8 168,52 100,96" fill="url(#gt)" opacity=".9"/><path d="M100 96V212M32 52L100 96L168 52" stroke="#0A0A0B" stroke-opacity=".45" fill="none"/><path d="M76 158L100 100l24 58M85 138h30" fill="none" stroke="#0A0A0B" stroke-width="7" stroke-linecap="square" opacity=".8"/></svg>';
function viewHome() {
  $('#main').innerHTML = `<div class="mut" id="stage"></div>
  <button id="crystal" aria-label="Tap the crystal">${CRYSTAL}</button><div class="hint">TAP THE CRYSTAL</div>
  <div class="card"><div class="row"><span class="lbl">ENERGY (LMT)</span><b id="en"></b></div><div class="bar"><i id="enbar"></i></div></div>
  <div class="card" id="mine"></div>`;
  const c = $('#crystal');
  c.addEventListener('pointerdown', (e) => {
    e.preventDefault(); c.classList.add('p'); setTimeout(() => c.classList.remove('p'), 90);
    if (!S.me.earning_open) return toast(ERR.earning_closed, true);
    if (S.energy < 1) return toast('Energy is empty. It recovers over time.', true);
    S.energy -= 1; S.pending += 1; S.me.user.ep = Number(S.me.user.ep) + Number(S.me.tap.now); paintBal();
    const f = document.createElement('div'); f.className = 'fly'; f.textContent = '+' + fmt(S.me.tap.now, 3).replace(/\.?0+$/, ''); f.style.left = e.clientX - 10 + 'px'; f.style.top = e.clientY - 30 + 'px';
    document.body.appendChild(f); setTimeout(() => f.remove(), 800);
    if (S.pending >= 25) flush();
  });
  paintHome();
  const iv = setInterval(() => { tickHome(); if (S.pending) flush(); }, 1000);
  S.cleanup = () => { clearInterval(iv); flush(); };
}
async function flush() {
  if (S.inflight || !S.pending) return;
  const n = S.pending; S.pending = 0; S.inflight = true; S.seq = Math.max(S.seq + 1, Date.now());
  try { await call('tap', { n, seq: S.seq }); } catch (e) { if (e.message !== 'duplicate_request') toast(errText(e), true); }
  try { await refresh(); } catch (e) {}
  S.inflight = false; if (S.tab === 'home') paintHome();
}
function tickHome() {
  if (S.tab !== 'home' || !S.me) return;
  const e = S.me.energy; S.energy = Math.min(e.capacity, S.energy + e.recovery_per_min / 60);
  $('#en').textContent = Math.floor(S.energy) + ' / ' + fmt(e.capacity, 0); $('#enbar').style.width = (S.energy / e.capacity * 100) + '%';
  paintMine();
}
function paintHome() {
  const m = S.me; if (!m || S.tab !== 'home') return;
  $('#stage').textContent = 'Reward stage ×' + m.stage.multiplier + ' · ' + fmt(m.tap.now, 3).replace(/\.?0+$/, '') + ' EP per tap' + (m.earning_open ? '' : ' · EP earning has ended');
  tickHome();
}
const mm = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return String(Math.floor(s / 3600)).padStart(2, '0') + ':' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
function paintMine() {
  const m = S.me.mining, el = $('#mine'); if (!el) return;
  const st = serverNow() >= Date.parse(m.ends_at || 0) && m.started_at ? 'ready_to_claim' : m.status;
  let acc = Number(m.accumulated);
  if (st === 'active') acc += Math.max(0, (Date.now() - S.snapAt) / 60000) * m.rate_now;
  const total = m.started_at ? Date.parse(m.ends_at) - Date.parse(m.started_at) : m.hours * 3600000;
  const left = m.started_at ? Date.parse(m.ends_at) - serverNow() : total;
  const pct = st === 'idle' ? 0 : Math.min(100, 100 - left / total * 100);
  const chip = { idle: 'IDLE', active: 'ACTIVE', ready_to_claim: 'READY' }[st];
  const btn = st === 'idle' ? '<button class="btn" data-act="mineStart">START MINING</button>' : st === 'ready_to_claim' ? '<button class="btn" data-act="mineClaim">CLAIM</button>' : '<button class="btn" disabled>MINING…</button>';
  el.innerHTML = `<div class="row"><span class="lbl">MINING</span><span class="chip">${chip}</span></div>
  <div class="stats"><div><small>SPEED</small><b>${fmt(m.rate_now, 3).replace(/\.?0+$/, '')} EP/min</b></div><div><small>TIME LEFT</small><b>${st === 'idle' ? fmt(m.hours, 0) + ' h session' : mm(left)}</b></div><div><small>ACCUMULATED</small><b>${fmt(st === 'idle' ? 0 : acc, 2)} EP</b></div></div>
  <div class="bar"><i style="width:${pct}%"></i></div>${btn}`;
}

/* ---------- UPGRADE ---------- */
const UPG = { tap_power: ['Tap Power', 'EP per tap', (m) => m.tap.base], energy_capacity: ['LMT Capacity', 'max energy', (m) => m.energy.capacity], energy_recovery: ['LMT Recovery', 'LMT per minute', (m) => m.energy.recovery_per_min], mining_speed: ['Mining Speed', 'EP per minute', (m) => m.mining.rate], mining_duration: ['Mining Duration', 'hours per session', (m) => m.mining.hours] };
function viewUpgrade() {
  const m = S.me;
  $('#main').innerHTML = m.upgrades.map((u) => {
    const [name, unit, cur] = UPG[u.key]; const dots = [1, 2, 3, 4, 5].map((i) => `<i class="${i <= u.level ? 'on' : ''}"></i>`).join('');
    const btn = u.max ? '<button class="btn" disabled>MAX LEVEL</button>' : !u.configured ? '<button class="btn" disabled>NOT ANNOUNCED YET</button>' : `<button class="btn" data-act="upgrade" data-key="${u.key}">UPGRADE · ${fmt(u.next_cost, 0)} EP</button>`;
    return `<div class="card"><div class="row"><b>${name}</b><span class="chip">LEVEL ${u.level}/5</span></div><div class="dots">${dots}</div>
    <div class="stats" style="grid-template-columns:1fr 1fr"><div><small>CURRENT</small><b>${fmt(cur(m), 3).replace(/\.?0+$/, '')} ${unit}</b></div><div><small>NEXT LEVEL</small><b>${u.max ? '—' : u.next_effect == null ? 'Not set' : fmt(u.next_effect, 3).replace(/\.?0+$/, '') + ' ' + unit}</b></div></div>${btn}</div>`;
  }).join('');
}

/* ---------- MISSIONS ---------- */
async function viewMissions() {
  const m = S.me; let list = [];
  try { list = await call('missions_list'); } catch (e) {}
  if (S.tab !== 'missions') return;
  const day = m.streak.day, done = m.streak.claimed_today ? day : day;
  const dots = [1, 2, 3, 4, 5, 6, 7].map((i) => `<i class="${i <= done && day > 0 ? 'on' : ''}"></i>`).join('');
  const link = APP_LINK + '?startapp=ref_' + (S.me.referral_code || '').replace('ref_', '');
  $('#main').innerHTML = `<div class="card"><div class="row"><b>Daily Login</b><span class="chip">DAY ${day || 0}/7</span></div><div class="dots">${dots}</div>
  <div class="mut">One claim per day (server date, UTC). Log in on consecutive days to keep your 7-day streak.</div>
  <button class="btn" data-act="daily" ${m.streak.claimed_today ? 'disabled' : ''}>${m.streak.claimed_today ? 'CLAIMED TODAY' : 'CLAIM DAILY LOGIN'}</button></div>
  <div class="card"><b>Invite Friends</b><div class="mut">Share your personal link. A referral counts after your friend taps for the first time.</div>
  <input id="reflink" readonly value="${esc(link)}"><div class="row"><button class="btn ghost" style="flex:1" data-act="copy">COPY</button><button class="btn" style="flex:1" data-act="share">SHARE</button></div>
  <div class="stats" style="grid-template-columns:1fr 1fr"><div><small>INVITED</small><b>${m.referrals.count}</b></div><div><small>QUALIFIED</small><b>${m.referrals.qualified}</b></div></div></div>
  ${list.map((x) => `<div class="card"><div class="row"><b>${esc(x.title)}</b><span class="chip">${x.reward == null ? 'REWARD TBA' : fmt(x.reward_now, 3).replace(/\.?0+$/, '') + ' EP'}</span></div>
  <div class="row"><button class="btn ghost" style="flex:1" data-act="openCh" data-ch="${esc(x.channel || '')}">OPEN</button><button class="btn" style="flex:1" data-act="claimCh" data-id="${esc(x.id)}" ${x.claimed ? 'disabled' : ''}>${x.claimed ? 'CLAIMED' : 'CHECK & CLAIM'}</button></div></div>`).join('')}`;
}

/* ---------- ARCADE ---------- */
const GAMES = { crystal_rush: ['Crystal Rush', 'Tap the crystals before they vanish. 30 seconds.'], memory: ['Memory', 'Match 8 pairs in 90 seconds. Fewer moves, higher score.'], meteor_dodge: ['Meteor Dodge', 'Drag to steer and survive 40 seconds.'], space_shooter: ['Space Shooter', 'Drag to steer. Auto-fire, 3 lives, 40 seconds.'] };
function viewArcade() {
  const cost = fmt(10 * S.me.stage.multiplier, 3).replace(/\.?0+$/, '');
  $('#main').innerHTML = `<div class="mut">Entry costs ${cost} EP per game. Your score (0–100) is verified by the server, which decides the reward.</div>` + Object.entries(GAMES).map(([k, g]) =>
    `<div class="card"><b>${g[0]}</b><div class="mut">${g[1]}</div><button class="btn" data-act="play" data-game="${k}">PLAY · ${cost} EP</button></div>`).join('');
}
async function play(game) {
  let s; try { s = await call('arcade_start', { game }); } catch (e) { return toast(errText(e), true); }
  await refresh().catch(() => {});
  const ov = document.createElement('div'); ov.className = 'ov'; ov.innerHTML = `<div class="row"><b>${GAMES[game][0]}</b><span class="mut">${GAMES[game][1]}</span></div>`; document.body.appendChild(ov);
  const stop = Games[game](ov, async (score) => {
    stop(); ov.remove();
    try { const r = await call('arcade_finish', { session_id: s.session_id, score }); await refresh();
      modal(`<b>${r.status === 'finished' ? 'Game over' : 'Result rejected'}</b><div class="mut">Score ${r.score}/100</div><div style="font-size:22px;font-weight:700">+${fmt(r.reward, 3).replace(/\.?0+$/, '')} EP</div>${r.reward == 0 && r.status === 'finished' ? '<div class="mut">Arcade rewards have not been announced yet.</div>' : ''}`);
    } catch (e) { toast(errText(e), true); }
    if (S.tab === 'arcade') viewArcade();
  });
}

/* ---------- UNIVERSE ---------- */
async function viewUniverse() {
  let U; try { U = await call('universe_get'); } catch (e) { return toast(errText(e), true); }
  if (S.tab !== 'universe') return;
  let sel = 0;
  $('#main').innerHTML = `<div class="tabs" id="wtabs"></div><div class="planet-box" id="pbox"><div class="planet-hint">DRAG TO ROTATE · TAP CRYSTALS · ${U.reward} EP EACH · RESPAWN IN 24H</div></div><div class="card"><div class="row"><b id="wname"></b><span class="chip" id="wst"></span></div><div class="mut" id="wmsg"></div></div>`;
  const uni = Universe.create($('#pbox'), { onBreak: async (w, idx) => {
    try { await call('universe_break', { world: w + 1, idx }); await refresh(); toast('+' + U.reward + ' EP'); const g = await call('universe_get'); U = g; paintMeta(); return { ok: true }; }
    catch (e) { toast(errText(e), true); if (e.message === 'not_respawned') { U = await call('universe_get'); uni.sync(info()); } return { ok: false }; }
  } });
  S.cleanup = () => uni.destroy();
  const info = () => { const w = U.worlds[sel]; return { unlocked: w.unlocked, broken: w.broken.map((b) => b.idx), count: U.crystals_per_world }; };
  const req = (w) => !w.requirement ? 'Unlock condition has not been announced yet.' : w.requirement.type === 'ep_earned' ? 'Earn ' + fmt(w.requirement.value, 0) + ' EP in total to unlock.' : 'Open.';
  function paintMeta() {
    const w = U.worlds[sel]; $('#wname').textContent = w.name; $('#wst').textContent = w.unlocked ? 'UNLOCKED' : 'LOCKED';
    $('#wmsg').textContent = w.unlocked ? (U.crystals_per_world - w.broken.length) + ' of ' + U.crystals_per_world + ' crystals available.' : req(w);
    $('#wtabs').innerHTML = U.worlds.map((x, i) => `<button class="${i === sel ? 'on' : ''}" data-act="world" data-i="${i}">${x.unlocked ? '' : '🔒 '}${x.name}</button>`).join('');
    uni.sync(info());
  }
  window.__selWorld = (i) => { sel = i; uni.setWorld(sel, info()); paintMeta(); };
  uni.setWorld(0, info()); paintMeta();
}

/* ---------- LEADERBOARD ---------- */
let lbTab = 'global';
async function viewBoard() {
  $('#main').innerHTML = `<div class="tabs"><button data-act="lb" data-t="global" class="${lbTab === 'global' ? 'on' : ''}">Global</button><button data-act="lb" data-t="ath" class="${lbTab === 'ath' ? 'on' : ''}">ATH Statistics</button><button data-act="lb" data-t="ex" class="${lbTab === 'ex' ? 'on' : ''}">Exchange</button></div><div id="lb"></div>`;
  const box = $('#lb');
  try {
    if (lbTab === 'global') {
      const d = await call('leaderboard');
      box.innerHTML = `<div class="card"><div class="row"><span class="lbl">YOUR RANK</span><b>#${d.me} of ${d.players}</b></div><div class="row"><span class="lbl">EP EARNED (TOTAL)</span><b>${fmt(S.me.user.ep_earned_total)}</b></div></div>
      <div class="card"><table>${d.top.map((r) => `<tr class="${r.name === (S.me.user.username || S.me.user.first_name) ? 'me' : ''}"><td>${r.rank}</td><td>${esc(r.name)}</td><td>${fmt(r.ep, 0)} EP</td></tr>`).join('')}</table></div>`;
    } else if (lbTab === 'ath') {
      const d = await call('ath_stats');
      box.innerHTML = `<div class="card">${[['MAX SUPPLY', d.max_supply], ['EXCHANGE ALLOCATION', d.exchange_total], ['DISTRIBUTED VIA EXCHANGE', d.distributed], ['EXCHANGE REMAINING', d.exchange_remaining]].map((r) => `<div class="row"><span class="lbl">${r[0]}</span><b>${fmt(r[1], 2)} ATH</b></div>`).join('')}
      <div class="row"><span class="lbl">TOTAL EP EMITTED</span><b>${fmt(d.ep_emitted_total, 0)} EP</b></div><div class="row"><span class="lbl">EXCHANGE STATUS</span><span class="chip">${d.phase.toUpperCase().replace('_', ' ')}</span></div></div>
      <div class="card"><div class="mut"><b>Not on-chain.</b> ${esc(d.note)} All figures above are internal records, not blockchain data.</div></div>`;
    } else await viewExchange(box);
  } catch (e) { box.innerHTML = '<div class="card mut">' + errText(e) + '</div>'; }
}
async function viewExchange(box) {
  const x = await call('exchange_info'), h = await call('history');
  const rate = x.rate_ep_per_ath, ep = S.me.user.ep;
  let body = '';
  if (x.phase === 'open') {
    body = rate == null ? '<div class="mut">The conversion rate has not been announced yet. Exchange will open once it is set.</div>' :
      `<div class="row"><span class="lbl">RATE</span><b>${fmt(rate, 4)} EP = 1 ATH</b></div><input id="exep" type="number" inputmode="decimal" placeholder="EP amount"><div class="mut" id="exprev"></div>
      <div class="mut">${x.min_ep != null ? 'Min ' + fmt(x.min_ep, 0) + ' EP. ' : ''}${x.max_ep != null ? 'Max ' + fmt(x.max_ep, 0) + ' EP. ' : ''}This is an internal conversion, not a blockchain transaction.</div><button class="btn" data-act="convert">CONVERT</button>`;
  } else if (x.phase === 'final_collect') {
    const mr = x.my_request;
    body = `<div class="mut"><b>Final Distribution.</b> Regular Exchange is paused. Submit an ATH request until ${new Date(x.final_ends_at).toLocaleString()}. EP is blocked while the request is active. You can change or cancel it until the window closes. Totals stay hidden and the pool is split proportionally.</div>
    <input id="fath" type="number" inputmode="decimal" placeholder="ATH amount" value="${mr ? mr.ath_amount : ''}"><div class="mut" id="fprev">${mr ? 'Blocked: ' + fmt(mr.ep_blocked) + ' EP' : ''}</div>
    <button class="btn" data-act="freq">${mr ? 'UPDATE REQUEST' : 'SUBMIT REQUEST'}</button>${mr ? '<button class="btn ghost" data-act="fcancel">CANCEL REQUEST</button>' : ''}`;
  } else {
    const r = x.my_last_result;
    body = `<div class="mut"><b>Exchange is closed.</b> The 3,000,000 ATH allocation has been distributed and EP earning has ended. Your EP balance stays in your history.</div>${r ? `<div class="row"><span class="lbl">YOUR FINAL RESULT</span><b>${fmt(r.allocated, 4)} / ${fmt(r.ath_amount, 4)} ATH</b></div>` : ''}`;
  }
  box.innerHTML = `<div class="card"><div class="row"><span class="lbl">EP BALANCE</span><b>${fmt(ep)}</b></div><div class="row"><span class="lbl">ATH BALANCE</span><b>${fmt(S.me.user.ath, 4)}</b></div></div><div class="card"><b>EP → ATH Exchange</b>${body}</div>
  <div class="card"><b>History</b><table>${h.slice(0, 20).map((r) => `<tr><td>${esc(r.kind.replace(/_/g, ' '))}</td><td>${Number(r.ep_delta) ? (r.ep_delta > 0 ? '+' : '') + fmt(r.ep_delta, 2) + ' EP' : (r.ath_delta > 0 ? '+' : '') + fmt(r.ath_delta, 4) + ' ATH'}</td></tr>`).join('') || '<tr><td class="mut">No transactions yet.</td></tr>'}</table></div>`;
  window.__rate = rate;
  const inp = $('#exep'); if (inp) inp.oninput = () => { $('#exprev').textContent = inp.value ? '≈ ' + fmt(inp.value / rate, 4) + ' ATH' : ''; };
  const fi = $('#fath'); if (fi) fi.oninput = () => { $('#fprev').textContent = fi.value ? 'Blocks ' + fmt(fi.value * rate) + ' EP' : ''; };
}

/* ---------- actions ---------- */
const act = {
  closeModal() { $('#modal').innerHTML = ''; },
  tab(b) { setTab(b.dataset.tab); },
  async mineStart() { try { await call('mining_start'); await refresh(); paintHome(); toast('Mining started'); } catch (e) { toast(errText(e), true); } },
  async mineClaim() { try { const r = await call('mining_claim'); await refresh(); paintHome(); toast('+' + fmt(r.claimed, 2) + ' EP'); } catch (e) { toast(errText(e), true); } },
  async upgrade(b) { try { const r = await call('upgrade_buy', { key: b.dataset.key }); await refresh(); viewUpgrade(); modal('<b>Upgrade successful</b><div class="mut">' + UPG[r.key][0] + ' is now level ' + r.level + '.</div>'); } catch (e) { toast(errText(e), true); } },
  async daily() { try { const r = await call('claim_daily'); await refresh(); viewMissions(); const parts = [r.daily, r.streak].filter((v) => v != null && v > 0); toast(parts.length ? '+' + fmt(parts.reduce((a, c) => a + c, 0), 2) + ' EP · day ' + r.streak_day : 'Streak day ' + r.streak_day + ' recorded. Rewards have not been announced yet.'); } catch (e) { toast(errText(e), true); } },
  copy() { const i = $('#reflink'); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(() => toast('Link copied'), () => { document.execCommand('copy'); toast('Link copied'); }); },
  share() { const l = $('#reflink').value, u = 'https://t.me/share/url?url=' + encodeURIComponent(l) + '&text=' + encodeURIComponent('Join me on ATHERION'); tg ? tg.openTelegramLink(u) : window.open(u); },
  openCh(b) { const c = b.dataset.ch.replace('@', ''); if (!c) return; const u = 'https://t.me/' + c; tg ? tg.openTelegramLink(u) : window.open(u); },
  async claimCh(b) { try { const r = await call('claim_channel', { mission_id: b.dataset.id }); await refresh(); viewMissions(); toast('+' + fmt(r.claimed, 2) + ' EP'); } catch (e) { toast(errText(e), true); } },
  play(b) { play(b.dataset.game); },
  world(b) { window.__selWorld(Number(b.dataset.i)); },
  lb(b) { lbTab = b.dataset.t; viewBoard(); },
  async convert() { const v = Number($('#exep').value); try { const r = await call('exchange_convert', { ep: v }); await refresh(); viewBoard(); modal('<b>Converted</b><div class="mut">You received ' + fmt(r.ath, 4) + ' ATH (internal balance, not on-chain).</div>'); } catch (e) { toast(errText(e), true); } },
  async freq() { try { await call('final_request', { ath: Number($('#fath').value) }); await refresh(); viewBoard(); toast('Request saved'); } catch (e) { toast(errText(e), true); } },
  async fcancel() { try { await call('final_request', { ath: 0 }); await refresh(); viewBoard(); toast('Request cancelled, EP returned'); } catch (e) { toast(errText(e), true); } },
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && act[b.dataset.act]) act[b.dataset.act](b); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.me) refresh().then(() => { if (S.tab === 'home') paintHome(); }).catch(() => {}); });

(async function init() {
  $('#main').innerHTML = '<div class="card mut">Loading…</div>';
  try { await refresh(); setTab('home'); }
  catch (e) { $('#main').innerHTML = '<div class="card"><b>Cannot start</b><div class="mut">' + errText(e) + '</div></div>'; }
})();
