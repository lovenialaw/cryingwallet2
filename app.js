{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const p2 = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const today = () => iso(new Date());
const num = (sen, cents = true) => (Math.abs(sen) / 100).toLocaleString('en-MY', {minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0});
const rm = sen => (sen < 0 ? '−' : '') + 'RM ' + num(sen, sen % 100 !== 0);

const money = s => { const n = Number(String(s).replace(/[,\s]|rm/gi, '')); return Number.isFinite(n) && String(s).trim() ? Math.round(n * 100) : NaN; };
const mName = ym => `${MONTHS[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`;
const dName = d => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1].slice(0, 3)}`;
const days = ym => new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate();

const DEFAULTS = {weekly: 25000, mom: '', sponsor: '', own: '', rules: [], pot: null, budgets: {}, cats: []};
const SAVED_FAIL = 'That didn’t save. Check your connection and try again.';

let set = DEFAULTS, months = {}, mode = 'loading', filter = null, batch = [], editing = null, calDay = null, tab = 'sum', weeks = new Set(), allCats = false, stale = new Set();
let goals = [], wish = [], owes = [], trCat = '', trMonth = '', plSign = -1, plOpen = '', plFind = '', cut = new Set(), fact = 0, seen = false, homeYm = '', goFilter = null;

// ---------- data ----------
function load(docs, m) {
  mode = m;
  set = {...DEFAULTS, ...(docs.settings || {})};
  Cats.apply(set.cats);
  const rows = Object.entries(docs).filter(([k]) => /^m-\d{4}-\d\d$/.test(k)).flatMap(([, d]) => d.rows || []);
  stale = new Set(Object.entries(docs).filter(([k, d]) => /^m-/.test(k) && d.v !== 2 && d.rows?.some(t => t.r)).map(([k]) => k.slice(2)));
  // whoever sends the weekly allowance is Mom, so transfers to that name are recognised too
  const moms = new Set(rows.filter(t => t.a > 0 && /weekly allowance/i.test(t.r)).flatMap(t => t.r.split('|').map(s => s.trim().replace(/^\S*\d\S*\s+/, '')).filter(s => /^[A-Za-z@'.\/\-]+( [A-Za-z@'.\/\-]+)+$/.test(s) && !/allowance|transfer/i.test(s))));
  const known = {...set, mom: [set.mom, ...moms].filter(Boolean).join(',')};
  const rules = new Map(set.rules.map(r => [r.k, r.c]));
  months = {};
  for (const t of rows) {
    const key = t.r ? Sorter.key(t.r, t.a) : '';
    const x = {...t, key, cat: Cats.live(t.c) || Cats.live(rules.get(key)) || (t.r ? Cats.live(Sorter.guess(t.r, t.a, known)) : 'unknown'), name: t.n || (t.r && (Sorter.payee(t.r) || Sorter.label(t.r))) || 'Added by hand'};
    (months[t.d.slice(0, 7)] ||= []).push(x);
  }
  for (const k in months) months[k] = months[k].sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0).reverse();
  goals = docs.goals?.list || []; wish = docs.wish?.list || []; owes = docs.owe?.list || [];
  if (!CAT[trCat]) trCat = '';
  render(); addCats();
  if ($('d-cats').open) catList();
  if ($('d-tx').open && editing) { if (!CAT[editing.cat]) editing.cat = find(editing.id)?.cat || 'unknown'; $('tx-chips').innerHTML = chips(); }
}
const list = () => Object.keys(months).sort().reverse();
const shown = () => months[homeYm] ? homeYm : list()[0]; // the month Home is showing
const all = () => list().slice().reverse().flatMap(k => months[k].slice().reverse());
const find = id => all().find(t => t.id === id);
const saveRow = (t, change) => Store.write('m-' + t.d.slice(0, 7), doc => { const rows = (doc?.rows || []).map(r => r.id === t.id ? change(r) : r).filter(Boolean); return rows.length ? {...doc, rows} : null; });
const saveSet = part => Store.write('settings', doc => ({...DEFAULTS, ...(doc || {}), ...(typeof part === 'function' ? part({...DEFAULTS, ...(doc || {})}) : part)}));

function totals(ym) {
  const s = {in: 0, out: 0, spent: 0, refunds: 0, back: 0, mom: 0, own: 0, cats: {}, src: {}, unknown: 0};
  for (const t of months[ym] || []) {
    const a = Math.abs(t.a); t.a > 0 ? s.in += a : s.out += a;
    if (t.cat === 'unknown') s.unknown++;
    if (t.a < 0) { if (t.cat === 'tomom') s.mom += a; else if (t.cat === 'own') s.own += a; else { s.spent += a; s.cats[t.cat] = (s.cats[t.cat] || 0) + a; } }
    else { s.src[t.cat] = (s.src[t.cat] || 0) + a; if (t.cat === 'refund') s.refunds += a; }
    if (t.a > 0 && t.cat === 'tng') s.back += a;
  }
  // months are newest first; entries added by hand carry no bank balance
  const bank = (months[ym] || []).filter(t => t.b != null);
  if (bank.length) { s.end = bank[0].b; s.start = bank[bank.length - 1].b - bank[bank.length - 1].a; s.endDay = bank[0].d; }
  s.net = Math.max(0, s.spent - s.refunds - s.back);
  s.limit = Math.round(set.weekly * days(ym) / 700) * 100;
  s.top = Object.entries(s.cats).sort((a, b) => b[1] - a[1]);
  s.topIn = Object.entries(s.src).sort((a, b) => b[1] - a[1]);
  return s;
}

// Scholarship: what Mom holds, plus a new payment that has not been sent to her yet.
function pot() {
  const p = set.pot, ev = all().filter(t => ['scholar', 'tomom', 'frommom'].includes(t.cat) && (!p || t.d > p.date));
  if (!p && !ev.some(t => t.cat !== 'frommom')) return null;
  let held = p ? p.amt : 0, bank = 0, kept = 0, given = 0, weeks = 0, sent = 0, got = 0;
  const log = [];
  for (const t of ev) {
    const a = Math.abs(t.a);
    if (t.cat === 'scholar') { bank += a; got += a; given = 0; weeks = 0; }
    else if (t.cat === 'tomom') { held += a; sent += a; if (bank) { kept += Math.max(0, bank - a); bank = 0; } else kept -= Math.min(kept, a); }
    else if (p || log.length) { held -= a; given += a; weeks++; }
    else continue;
    log.push(t);
  }
  return {left: held + bank, held, bank, kept, given, weeks, sent, got, log: log.reverse(), last: ev.length ? ev[ev.length - 1].d : p.date};
}

// ---------- views ----------
const chev = '<svg class="chev" width="9" height="15" viewBox="0 0 9 15" aria-hidden="true"><path d="M1.500 1.500l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';


function status() {
  if (mode === 'slow') return '<p class="note">Your saved data is taking a while to load. You can look around, but saving is off until it does.</p>';
  if (mode === 'lost') return '<p class="note bad">The connection to your saved data was lost. Reload the page to carry on.</p>';
  if (mode === 'local') return '<p class="note">Saved in this browser only. Open the app on claude.ai while signed in to keep your data across devices.</p>';
  if (mode === 'none') return '<p class="note bad">This browser is blocking storage, so nothing you add will be kept.</p>';
  return '';
}

const INK = '#141d4d', BLUE = '#2f6df6';
// how the wallet feels about a share of the limit
const feel = x => x > 1 ? 'shut' : x > .85 ? 'sob' : x > .55 ? 'side' : 'joy';
const ICO = {gear: '<path d="M3 8h11M19 8h4M3 18h4M12 18h11"/><circle cx="16.500" cy="8" r="2.800"/><circle cx="9.500" cy="18" r="2.800"/>', home: '<path d="M4 11l9-8 9 8v11H4z"/>', cal: '<rect x="3" y="5" width="20" height="18" rx="4"/><path d="M3 11h20M9 2v5M17 2v5"/>', add: '<path d="M13 5v16M5 13h16"/>', tr: '<path d="M5 22v-8M13 22V4M21 22V10"/>', pl: '<path d="M5 23V4q8-5 16 0t0 11H5"/>'};
const ico = k => `<svg class="ico" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k]}</svg>`;
const gear = `<button class="round" data-act="settings" aria-label="Settings">${ico('gear')}</button>`;
// tears: the light wave sits behind the wallet and the dark one in front
const sea = (top, inside) => `<div class="sea back" style="top:${top - 20}px"></div>${inside}<div class="sea" style="top:${top}px"></div>`;

function home() {
  const l = list(), now = shown(), p = pot();
  if (mode === 'loading') return `<div class="scene">${sea(430, `<div class="pw" style="top:236px">${Pet.float('side', 0)}</div>`)}<p class="say">Opening up…</p></div>`;
  if (!now) return `<div class="scene empty0"><div class="bar"><h1 class="ft">Crying wallet</h1><span class="sp"></span>${gear}</div><p class="say">Feed me a statement.<br>I’ll tell you where it all went.</p>${status()}
  ${sea(430, `<button class="pw" data-act="wob" aria-label="Poke the wallet" style="top:236px">${Pet.float('sob', 0)}</button>`)}
  <div class="deep"><div class="col"><button class="big1" data-act="upload">Upload statement</button><button class="tick" data-go="scholarship">Scholarship${p ? ' ' + rm(p.left) : ''}</button><button class="tick" data-go="plan-owe">I owe${owes.length ? ' ' + rm(oweAll()) : ''}</button></div></div></div>`;
  // the water moves between these two heights, so the whole scene stays about 270px tall
  const TOP = 192, ZERO = 262, s = totals(now), part = s.net / s.limit, over = part > 1, y = Math.round(ZERO - (ZERO - TOP) * Math.min(1.12, part)), f = facts();
  const mark = (at, t) => `<span class="mark" style="top:${at}px;color:${at > y + 4 ? '#fff' : INK}">${t}</span>`, unk = months[now].filter(t => t.cat === 'unknown').length, top = s.top.slice(0, 4);
  return `<div class="scene ${seen ? '' : 'rise'}"><div class="bar"><h1 class="ft pickm">${MONTHS[+now.slice(5) - 1]}${l.length > 1 ? `<svg width="17" height="11" viewBox="0 0 17 11" aria-hidden="true"><path d="M2 2l6.500 6.500L15 2" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/></svg><select id="home-month" aria-label="Choose a month">${l.map(m => `<option value="${m}" ${m === now ? 'selected' : ''}>${mName(m)}</option>`).join('')}</select>` : ''}</h1><span class="sp"></span><button class="pill" data-act="upload">Upload</button>${gear}</div>${status()}
  <div class="tide">${sea(y, `<button class="pw ${over ? 'under' : ''}" data-act="poke" aria-label="Ask the wallet" style="top:${y - (over ? 42 : 121)}px">${Pet.float(over || part > .85 ? 'sob' : feel(part), s.in > s.out ? 2 : s.in ? 1 : 0, over)}</button>`)}
  <p class="say" id="say" aria-live="polite">${esc(f[fact % f.length])}</p>${mark(TOP, rm(s.limit) + ' limit')}${mark(ZERO, '0')}
  <div class="deep"><div class="trio"><button class="gin" data-hflt="in"><small>Cash in</small><b>${rm(s.in)}</b></button><button class="gout" data-hflt="out"><small>Cash out</small><b>${rm(s.out)}</b></button><button data-go="m-${now}"><small>Balance</small><b>${s.end != null ? rm(s.end) : '–'}</b></button></div>
  <div class="duo"><button class="tick" data-go="scholarship"><small>Scholarship</small>${p ? rm(p.left) : 'Set it'}</button><button class="tick owes" data-go="plan-owe"><small>I owe</small>${owes.length ? rm(oweAll()) : 'Add'}</button>${unk ? `<button class="tick sortit" data-act="sort"><small>Unknown</small>${unk} to sort</button>` : ''}</div>
  ${top.length ? `<section class="went"><div class="lab"><h2>Where it went</h2><button data-go="m-${now}">See all</button></div>${top.map(([k, v]) => `<button class="wrow" data-hflt="${k}">${icon(k)}<span>${CAT[k].name}</span><span class="trk"><i style="width:${Math.max(4, v / top[0][1] * 100)}%;background:${tint(k)}"></i></span><b>${rm(v)}</b></button>`).join('')}</section>` : ''}
  <section class="went"><div class="lab"><h2>Latest</h2><button data-hflt="all">See all</button></div>${months[now].slice(0, 5).map(t => txRow(t, `${dName(t.d)} · ${CAT[t.cat].name}`)).join('')}</section></div></div></div>`;
}

const head = (title, sub, more) => `<div class="bar"><button class="round back" data-go="home" aria-label="Back"><svg width="9" height="15" viewBox="0 0 9 15" aria-hidden="true"><path d="M7.500 1.500l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="mid"><b>${title}</b>${sub ? `<span class="mono sub">${sub}</span>` : ''}</div>${more}</div>`;
const txRow = (t, sub) => `<button class="tx" data-tx="${esc(t.id)}">${icon(t.cat)}<span class="t"><b>${esc(t.name)}</b><span class="mono sub">${sub || CAT[t.cat].name}</span></span><span class="a ${t.a > 0 ? 'pos' : 'neg'}">${t.a > 0 ? '+' : '−'}RM ${num(t.a)}</span></button>`;

const seg = (name, now, opts) => `<div class="seg" role="group" aria-label="${name}">${opts.map(([k, t]) => `<button data-${name}="${k}" aria-pressed="${k === now}">${t}</button>`).join('')}</div>`;
const flow = cells => `<div class="flow">${cells.map(([k, v, c]) => `<div><span class="mono">${k}</span><b class="${c || ''}">${v}</b></div>`).join('')}</div>`;
const weekOf = d => Math.min(4, Math.floor((+d.slice(8) - 1) / 7));

function month(ym) {
  const s = totals(ym), rows = months[ym], d = rows.map(t => t.d).sort();
  return head(mName(ym), `${dName(d[0])} – ${dName(d[d.length - 1])}`, '<button class="round" data-act="delmonth" aria-label="Delete this month"><svg width="18" height="20" viewBox="0 0 18 20" aria-hidden="true"><path d="M1 4.500h16M6.500 4V1.500h5V4M3 4.500l1 14h10l1-14" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/></svg></button>')
    + seg('tab', tab, [['sum', 'Summary'], ['tx', `Transactions (${rows.length})`]]) + (tab === 'sum' ? summary(ym, s) : entries(ym, rows));
}

// every category keeps its own card colour, wherever it appears
const TINTS = ['#ff9d3c', '#19bfae', '#8fc4ff', '#ffcf33', '#b79bff', '#9fe07a', '#ff9d86', '#e8ecff', '#dbe84a', '#6fe0ea', '#ffc09c'];
const tint = k => TINTS[CAT[k].i % TINTS.length];
function summary(ym, s) {
  const unk = months[ym].filter(t => t.cat === 'unknown'), some = allCats ? s.top : s.top.slice(0, 5);
  const why = [s.refunds && `${rm(s.refunds)} refunded`, s.back && `${rm(s.back)} back from TNG`, s.mom && `${rm(s.mom)} sent to Mom`, s.own && `${rm(s.own)} to own accounts`].filter(Boolean);
  // cash added by hand never touched the bank, so it gets its own line and the bank sums still add up
  const hand = s.end != null ? daySum(months[ym].filter(t => t.b == null)) : daySum([]);
  const bars = (list, sign) => list.map(([k, v]) => `<button class="cat" data-cat="${sign > 0 ? 'in:' : ''}${k}">${icon(k)}<span class="t"><span><em>${CAT[k].name}</em><em class="${sign > 0 ? 'pos' : 'neg'}">${sign > 0 ? '+' : '−'}${rm(v)}</em></span><span class="trk"><i class="${sign > 0 ? 'gr' : 'rd'}" style="width:${Math.max(1.5, v / list[0][1] * 100)}%"></i></span></span></button>`).join('');
  const inn = s.in - hand.in, out = s.out - hand.out;
  let h = flow([['Cash in', rm(s.in), 'pos'], ['Cash out', rm(s.out), 'neg'], ['Balance', s.end != null ? rm(s.end) : '–']]) + (stale.has(ym) ? '<button class="note again" data-act="upload">Upload this PDF again to add shop names and balance</button>' : '');
  const step1 = 47;
  h += some.length ? `<div class="stack" style="height:${some.length * step1 + 16}px">${some.map(([k, v], i) => `<button data-cat="${k}" style="top:${i * step1}px;--r:${[-2, 1.4, -1, 1.8, -1.5][i % 5]}deg;--i:${i};background:${tint(k)}">${icon(k)}<span>${CAT[k].name}</span><b>${rm(v)}</b></button>`).join('')}</div>` : '';
  h += `<div class="pocket"><div class="pkt">${Pet.face(feel(s.net / s.limit))}<p class="ft">That’s ${rm(s.net)} of a ${rm(s.limit)} limit.</p></div>${s.top.length > 5 ? `<button class="txt" data-act="cats">${allCats ? 'Show fewer cards' : `Show all ${s.top.length} cards`}</button>` : ''}<div class="slipb lines">
  ${s.end != null ? `<div><span>Balance brought forward</span><b>${rm(s.start)}</b></div>` : ''}
  <div><span>Cash in</span><b class="pos">+${rm(inn)}</b></div>
  <div><span>Cash out</span><b class="neg">−${rm(out)}</b></div>
  ${hand.in ? `<div><span>Cash in added by hand</span><b class="pos">+${rm(hand.in)}</b></div>` : ''}${hand.out ? `<div><span>Cash out added by hand</span><b class="neg">−${rm(hand.out)}</b></div>` : ''}
  ${s.end != null ? `<div class="end"><span>Ending balance</span><b class="fig">${rm(s.end)}</b></div>` : ''}</div></div>`;
  if (unk.length) h += `<button class="row" data-act="sort"><span class="tile">${icon('unknown')}</span><span class="t"><b>Sort ${unk.length} unknown</b></span>${chev}</button>`;
  h += `<div class="lab"><h2>Cash in from</h2></div><div class="panel">${bars(s.topIn, 1) || '<p class="empty">No cash in</p>'}</div>`;
  if (why.length) h += `<p class="mono" style="margin:-2px 4px 12px">Not in spent: ${why.join(', ')}</p>`;
  return h;
}

function entries(ym, rows) {
  if (filter && !rows.some(match)) filter = null;
  const shown = rows.filter(match), isCat = filter && !['in', 'out'].includes(filter);
  let h = seg('flt', isCat ? '' : filter || 'all', [['all', 'All'], ['out', 'Cash out'], ['in', 'Cash in']]);
  if (isCat) h += `<button class="pill picked" data-flt="all" aria-label="Clear ${CAT[filter.replace('in:', '')].name} filter">${icon(filter.replace('in:', ''))}${CAT[filter.replace('in:', '')].name} ✕</button>`;
  const by = [[], [], [], [], []]; for (const t of shown) by[weekOf(t.d)].push(t);
  if (!weeks.has(ym)) { weeks.clear(); weeks.add(ym); weeks.add(by.findLastIndex(w => w.length)); }
  for (let w = 4; w >= 0; w--) if (by[w].length) {
    const x = daySum(by[w]), open = isCat || weeks.has(w), a = w * 7 + 1, b = w === 4 ? days(ym) : a + 6;
    h += `<section class="week"><button class="wkh" data-week="${w}" aria-expanded="${open}"><b>${a === b ? a : `${a}–${b}`} ${MONTHS[+ym.slice(5) - 1].slice(0, 3)}</b><span class="nums">${x.out ? `<span class="neg">−${rm(x.out)}</span>` : ''}${x.in ? `<span class="pos">+${rm(x.in)}</span>` : ''}</span>${chev}</button>${open ? by[w].map(t => txRow(t, `${dName(t.d)} · ${CAT[t.cat].name}`)).join('') : ''}</section>`;
  }
  return h;
}
const match = t => !filter || (filter === 'in' ? t.a > 0 : filter === 'out' ? t.a < 0 : filter.startsWith('in:') ? t.a > 0 && t.cat === filter.slice(3) : t.cat === filter && t.a < 0);

// One ticket per week of allowance. Used ones are torn off, and the next one is ready to go.
function tickets(p, wk) {
  const all = p.weeks + wk, each = Math.max(1, Math.ceil(all / 30)), n = Math.ceil(all / each), used = Math.floor(p.weeks / each); if (!wk) return '';
  return `<div class="tix ${n > 24 ? 'many' : ''}" role="img" aria-label="${p.weeks} weeks given, ${wk} weeks left">${Array.from({length: n}, (_, i) => `<div class="${i < used ? 'gone' : i === used ? 'next' : ''}" style="--i:${i}"><small>${each > 1 ? `${i * each + 1}–${Math.min(all, (i + 1) * each)}` : `Wk ${i + 1}`}</small>${i < used ? 'torn' : short(set.weekly * each)}</div>`).join('')}</div>`;
}
function scholarship() {
  const p = pot(), edit = '<button class="round" data-act="pot" aria-label="Edit scholarship balance"><svg width="19" height="19" viewBox="0 0 19 19" aria-hidden="true"><path d="M12.500 3l3.500 3.500L6 16.500l-4 .5.500-4z" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round"/></svg></button>';
  if (!p) return head('Scholarship', '', edit) + `<div class="solo">${Pet.stand('side')}</div><p class="ft mid2">How much is Mom holding?</p><div class="acts"><button class="dark" data-act="pot">Set balance</button></div>`;
  const wk = set.weekly > 0 ? Math.floor(p.left / set.weekly) : 0, end = new Date(p.last + 'T12:00'); end.setDate(end.getDate() + wk * 7);
  let h = head('Scholarship', `Up to ${dName(p.last)} ${p.last.slice(0, 4)}`, edit) + `<div class="lefty"><div><small>Scholarship left</small><b class="ft">${rm(p.left)}</b><small>${rm(p.given)} given to you</small></div>${Pet.stand(p.left <= 0 ? 'shut' : wk < 4 ? 'sob' : wk < 8 ? 'side' : 'joy')}</div>${tickets(p, wk)}`;
  if (p.left < 0) h += '<p class="note bad">Below zero. Update the balance.</p>';
  else if (wk) h += `<div class="row"><span class="tile">${icon('frommom')}</span><span class="t"><b>Lasts ${wk} more week${wk === 1 ? '' : 's'}</b><span class="mono">At ${rm(set.weekly)} a week</span></span><span class="n"><b>${dName(iso(end))}</b><span class="mono">${end.getFullYear()}</span></span></div>`;
  const line = (a, b) => `<div class="brk"><span>${a}</span><b>${b}</b></div>`;
  h += '<div class="lab"><h2>How this adds up</h2></div>' + (set.pot ? line(`With Mom on ${dName(set.pot.date)} ${set.pot.date.slice(0, 4)}`, rm(set.pot.amt)) : '') + (p.got ? line('Scholarship received', rm(p.got)) : '') + (p.sent ? line('Sent to Mom', rm(p.sent)) : '') + (p.kept ? line('Kept in your bank', rm(p.kept)) : '') + (p.bank ? line('Not sent to Mom yet', rm(p.bank)) : '') + line('Held by Mom now', rm(p.held));
  h += `<div class="lab"><h2>History</h2></div>${p.log.map(t => txRow(t, dName(t.d))).join('') || '<p class="empty">No transfers yet</p>'}`;
  return h;
}

// ---------- trends ----------
const pageHead = (title, base, now, opts) => `<div class="bar"><h2 class="mid ttl">${title}</h2></div><div class="seg">${opts.map(([k, t]) => `<button data-go="${base}-${k}" aria-pressed="${k === now}">${t}</button>`).join('')}</div>`;
const none = '<p class="empty">Upload a statement first</p>';
function trends(which) {
  const h = pageHead('Trends', 'trends', which, [['months', 'Months'], ['places', 'Places'], ['subs', 'Subscriptions']]);
  return h + (!list().length ? none : which === 'places' ? places() : which === 'subs' ? subs() : compare());
}

function compare() {
  const l = list(), span = []; for (let m = l[0]; m >= l[l.length - 1] && span.length < 6; m = step(m, -1)) span.unshift(m);
  if (!span.includes(trMonth) || !months[trMonth]) trMonth = l[0];
  const val = ym => { const s = totals(ym); return trCat ? {in: s.src[trCat] || 0, out: s.cats[trCat] || 0} : {in: s.in, out: s.out}; };
  const v = Object.fromEntries(span.map(m => [m, val(m)])), max = Math.max(1, ...span.flatMap(m => [v[m].in, v[m].out]));
  const used = {}; for (const m of l) { const s = totals(m); for (const [k, x] of [...s.top, ...s.topIn]) used[k] = (used[k] || 0) + x; }
  const cats = Object.keys(used).sort((x, y) => used[y] - used[x]);
  let h = `<div class="slide" role="group" aria-label="Category">${['', ...cats].map(k => `<button class="tagb" data-trcat="${k}" aria-pressed="${k === trCat}">${k ? icon(k) + CAT[k].name : 'Everything'}</button>`).join('')}</div>
  <div class="panel"><div class="key mono"><span><i class="gr"></i>Cash in</span><span><i class="rd"></i>Cash out</span></div><div class="cols">${span.map(m => { const x = v[m], has = months[m]; return `<button data-trm="${m}" aria-pressed="${m === trMonth}" ${has ? '' : 'disabled'} aria-label="${mName(m)}, ${has ? `cash in ${rm(x.in)}, cash out ${rm(x.out)}` : 'no statement'}"><span class="upb"><i class="gr" style="height:${x.in / max * 100}%"></i></span><span class="dnb"><i class="rd" style="height:${x.out / max * 100}%"></i></span><span class="mono">${MONTHS[+m.slice(5) - 1].slice(0, 3)}</span></button>`; }).join('')}</div></div>`;
  const now = v[trMonth], prev = l[l.indexOf(trMonth) + 1], was = prev && val(prev);
  h += `<div class="lab"><h2>${mName(trMonth)}</h2><button class="mono" data-go="m-${trMonth}" style="min-height:44px;text-decoration:underline">Open month</button></div>` + flow([['Cash in', rm(now.in), 'pos'], ['Cash out', rm(now.out), 'neg'], ['Difference', (now.in - now.out > 0 ? '+' : '') + rm(now.in - now.out)]]);
  const diff = (name, d) => `<div class="brk"><span>${name}</span><b>${d === 0 ? 'Same' : `${rm(Math.abs(d))} ${d > 0 ? 'more' : 'less'}`}</b></div>`;
  if (was) h += `<div class="lab"><h2>Against ${MONTHS[+prev.slice(5) - 1]}</h2></div>${diff('Cash in', now.in - was.in)}${diff('Cash out', now.out - was.out)}`;
  return h;
}

function placeRows() {
  const by = new Map();
  for (const t of all()) if (t.a * plSign > 0) { const k = t.name, g = by.get(k) || {n: k, sum: 0, rows: []}; g.sum += Math.abs(t.a); g.rows.unshift(t); by.set(k, g); }
  const q = plFind.trim().toLowerCase(), l = [...by.values()].sort((x, y) => y.sum - x.sum).filter(g => !q || g.n.toLowerCase().includes(q)), top = l[0]?.sum || 1;
  return l.slice(0, q ? 20 : 8).map(g => { const open = g.n === plOpen; return `<button class="cat" data-place="${esc(g.n)}" aria-expanded="${open}">${icon(g.rows[0].cat)}<span class="t"><span><em>${esc(g.n)} <small class="mono">×${g.rows.length}</small></em><em class="${plSign > 0 ? 'pos' : 'neg'}">${plSign > 0 ? '+' : '−'}${rm(g.sum)}</em></span><span class="trk"><i class="${plSign > 0 ? 'gr' : 'rd'}" style="width:${Math.max(1.5, g.sum / top * 100)}%"></i></span></span></button>${open ? `<div class="week">${g.rows.slice(0, 12).map(t => txRow(t, `${dName(t.d)} ${t.d.slice(0, 4)}`)).join('')}</div>` : ''}`; }).join('') || '<p class="empty">Nothing found</p>';
}
const places = () => `<div class="seg"><button data-sign="-1" aria-pressed="${plSign < 0}">Cash out</button><button data-sign="1" aria-pressed="${plSign > 0}">Cash in</button></div><label class="f"><input id="pl-find" type="search" aria-label="Search names" placeholder="Search" autocomplete="off" value="${esc(plFind)}"></label><div id="pl-rows">${placeRows()}</div>`;

// A subscription is an app payment, or a bill of about the same size in two or more months.
function subList() {
  const by = {}, tx = all(), recent = list().slice(0, 2);
  for (const t of tx) if (t.a < 0 && ['subs', 'bills', 'fun'].includes(t.cat)) (by[t.name] ||= []).push(t);
  return Object.entries(by).map(([n, r]) => { const last = r[r.length - 1], a = -last.a; return {n, a, cat: last.cat, last, same: new Set(r.filter(t => Math.abs(-t.a - a) <= a * .1).map(t => t.d.slice(0, 7))).size}; })
    .filter(s => (s.cat === 'subs' || s.same > 1) && recent.includes(s.last.d.slice(0, 7)) && !tx.some(t => t.cat === 'refund' && t.name === s.n && t.a === s.a && t.d >= s.last.d)).sort((x, y) => y.a - x.a);
}
function subs() {
  const l = subList(), keep = l.filter(s => !cut.has(s.n)).reduce((n, s) => n + s.a, 0), save = l.filter(s => cut.has(s.n)).reduce((n, s) => n + s.a, 0);
  if (!l.length) return '<p class="empty">No subscriptions found</p>';
  return `<div class="panel tint" style="background:${save ? '#7be495' : '#ffcf33'}"><div class="two"><div><span class="mono">A month</span><div class="fig">${rm(keep)}</div></div><div><span class="mono">${save ? 'You’d save a year' : 'A year'}</span><div class="fig">${rm((save || keep) * 12)}</div></div></div></div>
  <div class="lab"><h2>What if you cancel?</h2></div>${l.map(s => `<button class="row sw" role="switch" aria-checked="${!cut.has(s.n)}" data-sub="${esc(s.n)}"><span class="tile">${icon(s.cat)}</span><span class="t"><b>${esc(s.n)}</b><span class="mono">Last ${dName(s.last.d)}</span></span><span class="n"><b>${rm(s.a)}</b></span><span class="knob"></span></button>`).join('')}`;
}

// ---------- plan ----------
function plan(which) {
  return pageHead('Plan', 'plan', which, [['owe', 'I owe'], ['budgets', 'Budgets'], ['goals', 'Goals'], ['wait', 'Wait list']]) + (which === 'owe' ? oweView() : which === 'goals' ? goalView() : which === 'wait' ? waitView() : budgetView());
}
const budgetLine = (used, lim) => lim ? `${rm(Math.abs(lim - used))} ${used > lim ? 'over' : 'left'}` : 'No limit';
function budgetView() {
  const ym = list()[0]; if (!ym) return none;
  const s = totals(ym), b = set.budgets || {}, on = Object.keys(b).filter(k => CAT[k]), off = CATS.filter(c => c.kind === 'spend' && !(c.id in b)).sort((x, y) => (s.cats[y.id] || 0) - (s.cats[x.id] || 0));
  let h = `<div class="lab"><h2>${mName(ym)}</h2></div>`;
  h += on.map(k => { const used = s.cats[k] || 0, lim = b[k], top = Math.ceil(Math.max(used * 1.5, lim * 1.5, 10000) / 5000) * 50; return `<div class="panel bud ${used > lim ? 'overb' : ''}" data-used="${used}"><div class="budh">${icon(k)}<b>${CAT[k].name}</b><button class="x" data-unbud="${k}" aria-label="Remove ${CAT[k].name} budget">✕</button></div><span class="trk"><i style="width:${lim ? Math.min(100, used / lim * 100) : 100}%"></i></span><div class="under mono"><span>${rm(used)} of <output>${rm(lim)}</output></span><span class="st">${budgetLine(used, lim)}</span></div><input type="range" id="bud-${k}" data-bud="${k}" min="5" max="${top}" step="5" value="${lim / 100}" aria-label="${CAT[k].name} monthly limit in RM"></div>`; }).join('');
  return h + `<div class="lab"><h2>${on.length ? 'Add another' : 'Pick a category to limit'}</h2></div><div class="chips">${off.slice(0, 9).map(c => `<button class="chip" data-addbud="${c.id}">${icon(c.id)}${c.name}</button>`).join('')}</div>`;
}

const jar = p => `<svg class="jar" viewBox="0 0 60 72" aria-hidden="true"><defs><clipPath id="jc"><path d="M12 16h36c6 4 8 8 8 14v28c0 7-4 11-11 11H15C8 69 4 65 4 58V30c0-6 2-10 8-14z"/></clipPath></defs><g clip-path="url(#jc)"><rect width="60" height="72" fill="#fff"/><rect class="fill" x="0" y="${69 - 53 * p}" width="60" height="60" fill="#ffcf33"/></g><path d="M12 16h36c6 4 8 8 8 14v28c0 7-4 11-11 11H15C8 69 4 65 4 58V30c0-6 2-10 8-14z" fill="none" stroke="${INK}" stroke-width="3"/><rect x="10" y="4" width="40" height="12" rx="4" fill="#ff8fb4" stroke="${INK}" stroke-width="3"/><g transform="translate(-8.500 -11) scale(.355)">${Pet.features(p >= .5 ? 'joy' : p > 0 ? 'side' : 'sob')}</g></svg>`;
function goalView() {
  return goals.map((g, gi) => { const p = Math.min(1, g.s / g.t); return `<div class="panel goal tint" style="background:${TINTS[(gi * 3 + 2) % 7]}" id="goal-${esc(g.id)}">${jar(p)}<div><button class="gn" data-goal="${esc(g.id)}"><b>${esc(g.n)}</b><span class="mono">Edit</span></button><div class="fig">${rm(g.s)} <small>of ${rm(g.t)}</small></div>${p >= 1 ? '<b class="pos">Done!</b>' : `<div class="put">${[5, 10, 50].map(n => `<button data-put="${n}" data-id="${esc(g.id)}">+${n}</button>`).join('')}</div>`}</div></div>`; }).join('')
    + (goals.length ? '' : `<div class="solo">${Pet.stand('joy', '', 2)}</div>`) + `<div class="acts" style="margin-top:18px"><button class="dark" data-act="newgoal">New goal</button></div>`;
}

// ---------- money owed: one entry per person, each with a log of borrowing (+) and paying back (−) ----------
const owed = p => p.log.reduce((n, x) => n + x.a, 0);
const lent = p => p.log.reduce((n, x) => x.a > 0 ? n + x.a : n, 0);
const oweAll = () => owes.reduce((n, p) => n + Math.max(0, owed(p)), 0);
// the soonest date first, then the smallest amount
const oweNow = () => owes.filter(p => owed(p) > 0).sort((x, y) => (x.due || '9') < (y.due || '9') ? -1 : (x.due || '9') > (y.due || '9') ? 1 : owed(x) - owed(y));
const people = n => `${n} ${n === 1 ? 'person' : 'people'}`;
const dFull = d => dName(d) + (d.slice(0, 4) === today().slice(0, 4) ? '' : ' ' + d.slice(0, 4));
function dueTag(d) {
  if (!d) return '';
  const n = Math.round((Date.parse(d) - Date.parse(today())) / 864e5);
  return `<span class="due ${n < 0 ? 'late' : n <= 7 ? 'soon' : ''}">${n < 0 ? `${-n} day${n === -1 ? '' : 's'} late` : n === 0 ? 'Pay today' : n === 1 ? 'Pay tomorrow' : `Pay by ${dFull(d)}`}</span>`;
}
function oweView() {
  const now = oweNow(), done = owes.filter(p => owed(p) <= 0), tot = oweAll(), add = '<div class="acts"><button class="dark" data-act="newowe">Add money I owe</button></div>';
  if (!owes.length) return `<div class="solo">${Pet.stand('side')}</div><p class="ft mid2">Who do you owe?</p>${add}`;
  const took = now.reduce((n, p) => n + lent(p), 0), bal = list()[0] && totals(list()[0]).end;
  let h = `<div class="panel tint owet" style="background:${tot ? '#ff8fb4' : '#7be495'}">${Pet.face(!tot ? 'joy' : now.some(p => p.due && p.due < today()) ? 'sob' : 'side')}<div><span class="mono">${tot ? `You owe ${people(now.length)}` : 'All paid back'}</span><div class="fig">${rm(tot)}</div>${tot && took > tot ? `<span class="mono">${rm(took - tot)} paid back so far</span>` : ''}</div></div>`;
  if (tot && bal != null) h += `<div class="lines panel"><div><span>Balance at end of ${MONTHS[+list()[0].slice(5) - 1]}</span><b>${rm(bal)}</b></div><div><span>If you paid everyone</span><b class="${bal < tot ? 'neg' : 'pos'}">${rm(bal - tot)}</b></div></div>`;
  h += add + '<div class="owel">' + now.map(p => { const left = owed(p), all = lent(p), note = p.log.filter(x => x.a > 0 && x.w).map(x => x.w).pop(); return `<div class="panel owe"><button class="gn" data-per="${esc(p.id)}"><b>${esc(p.n)}</b><span class="mono">Details</span></button><div class="owem"><div class="fig">${rm(left)}${left < all ? ` <small>of ${rm(all)}</small>` : ''}</div>${dueTag(p.due)}</div>${note ? `<span class="mono">${esc(note)}</span>` : ''}${left < all ? `<span class="trk"><i class="gr" style="width:${(1 - left / all) * 100}%"></i></span>` : ''}<div class="put"><button class="pay" data-pay="${esc(p.id)}">Pay back</button><button data-more="${esc(p.id)}">Borrowed more</button></div></div>`; }).join('') + '</div>';
  if (done.length) h += `<div class="lab"><h2>Paid back</h2></div>${done.map(p => `<button class="row" data-per="${esc(p.id)}"><span class="tile">${icon('refund')}</span><span class="t"><b>${esc(p.n)}</b><span class="mono">${rm(lent(p))} in total</span></span>${chev}</button>`).join('')}`;
  return h;
}

const DAY = 864e5;
function verdict(a) {
  if (!(a > 0)) return `${Pet.stand('side')}<div><b>How much is it?</b></div>`;
  const day = set.weekly / 7, d = a / day, s = list()[0] && totals(list()[0]);
  return `${Pet.stand(d < 2 ? 'joy' : d < 6 ? 'side' : d < 14 ? 'sob' : 'shut')}<div><b>${d < 1 ? 'Less than 1 day' : `${Math.round(d)} day${Math.round(d) === 1 ? '' : 's'}`} of spending limit</b>${s?.end > 0 ? `<span class="mono">${a > s.end ? 'More than your last balance' : `${Math.round(a / s.end * 100)}% of your last balance`}</span>` : ''}</div>`;
}
function waitView() {
  const wait = wish.filter(w => w.st === 'wait'), saved = wish.filter(w => w.st === 'skip').reduce((n, w) => n + w.a, 0);
  let h = `<form class="panel" id="f-want"><label class="f"><span>I want to buy</span><input id="want-name" maxlength="40" autocomplete="off" required></label><label class="f"><span>Price (RM)</span><input id="want-price" inputmode="decimal" autocomplete="off" required></label><input type="range" id="want-range" min="0" max="500" step="5" value="0" aria-label="Price in RM"><div class="verdict" id="verdict" aria-live="polite">${verdict(0)}</div><div class="acts"><button class="dark">Wait 24 hours</button></div></form>`;
  h += wait.map(w => { const left = w.at + DAY - Date.now(), hrs = Math.ceil(left / 36e5); return `<div class="panel wish"><div class="budh"><b>${esc(w.n)}</b><span class="a">${rm(w.a)}</span></div><span class="trk"><i class="gr" style="width:${Math.min(100, 100 - left / DAY * 100)}%"></i></span><div class="acts"><span class="mono sp">${left > 0 ? `${hrs} h left` : 'Still want it?'}</span><button class="pill" data-wish="skip" data-id="${esc(w.id)}">Skip it</button>${left > 0 ? '' : `<button class="pill" data-wish="buy" data-id="${esc(w.id)}">Buy it</button>`}</div></div>`; }).join('');
  if (saved) h += `<div class="panel two"><div><span class="mono">Not spent</span><div class="fig pos">${rm(saved)}</div></div><div><span class="mono">Skipped</span><div class="fig">${wish.filter(w => w.st === 'skip').length}</div></div></div>`;
  return h;
}
const saveGoals = fn => Store.write('goals', doc => ({list: fn(doc?.list || [])}));
const saveOwe = fn => Store.write('owe', doc => ({list: fn(doc?.list || [])}));
const saveWish = fn => Store.write('wish', doc => ({list: fn(doc?.list || [])}));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function party() {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const p = document.createElement('div'); p.className = 'party'; p.setAttribute('aria-hidden', 'true');
  p.innerHTML = Array.from({length: 36}, (_, i) => `<i style="left:${Math.random() * 100}%;background:${['#ffcf33', '#35c46a', '#ff8fb4', '#8fc4ff', '#2f6df6'][i % 5]};animation-delay:${Math.random() * .5}s"></i>`).join('');
  document.body.append(p); setTimeout(() => p.remove(), 2800);
}

// ---------- the wallet ----------
function facts() {
  const ym = shown(); if (!ym) return ['Feed me a statement.'];
  const s = totals(ym), rows = months[ym], m = MONTHS[+ym.slice(5) - 1], out = rows.filter(t => t.a < 0 && !['tomom', 'own'].includes(t.cat)), most = out.reduce((x, t) => !x || t.a < x.a ? t : x, null), left = s.limit - s.net;
  const span = +rows[0].d.slice(8), quiet = span - new Set(out.map(t => t.d)).size, by = {}; for (const t of out) by[t.name] = (by[t.name] || 0) + 1;
  const fav = Object.entries(by).sort((x, y) => y[1] - x[1])[0];
  return [left < 0 ? `I’m ${rm(-left)} underwater.` : `${rm(left)} more and I’m underwater.`, most && `Biggest cash out: ${most.name}, ${rm(-most.a)}`, `${rm(s.in)} came in during ${m}`, oweAll() > 0 && `You owe ${people(oweNow().length)} ${rm(oweAll())}`, fav && fav[1] > 1 && `You paid ${fav[0]} ${fav[1]} times`, quiet > 0 && `${quiet} day${quiet === 1 ? '' : 's'} with no spending`, saveLine()].filter(Boolean);
}
const saveLine = () => { const x = wish.filter(w => w.st === 'skip').reduce((n, w) => n + w.a, 0); return x && `You skipped ${rm(x)} of buying`; };
// ---------- calendar ----------
const daySum = rows => { const s = {in: 0, out: 0, spent: 0}; for (const t of rows) { const a = Math.abs(t.a); if (t.a > 0) s.in += a; else { s.out += a; if (!['tomom', 'own'].includes(t.cat)) s.spent += a; } } return s; };
const short = sen => sen < 100 ? '<1' : Math.round(sen / 100).toLocaleString('en-MY');
const step = (ym, n) => iso(new Date(+ym.slice(0, 4), +ym.slice(5) - 1 + n, 1)).slice(0, 7);
function calendar(ym) {
  const rows = months[ym] || [], l = list(), s = totals(ym), by = {};
  for (const t of rows) (by[t.d] ||= []).push(t);
  const used = Object.keys(by).sort();
  if (!calDay || calDay.slice(0, 7) !== ym) calDay = used[used.length - 1] || (today().slice(0, 7) === ym ? today() : ym + '-01');
  const sums = Object.fromEntries(used.map(d => [d, daySum(by[d])]));
  const arrow = (n, ok) => `<button class="round" data-go="c-${step(ym, n)}" aria-label="${n < 0 ? 'Previous' : 'Next'} month" ${ok ? '' : 'disabled'}><svg width="9" height="15" viewBox="0 0 9 15" aria-hidden="true"><path d="${n < 0 ? 'M7.500 1.500l-6 6 6 6' : 'M1.500 1.500l6 6-6 6'}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
  let h = `<div class="bar calnav">${arrow(-1, ym > l[l.length - 1])}<h2 class="mid">${mName(ym)}</h2>${arrow(1, ym < l[0])}</div>
  ${flow([['Cash in', rm(s.in), 'pos'], ['Cash out', rm(s.out), 'neg'], ['Balance', s.end != null ? rm(s.end) : '–']])}
  <div class="cal"><div class="wk mono" aria-hidden="true">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(x => `<span>${x}</span>`).join('')}</div><div class="grid">${'<span></span>'.repeat(new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1).getDay())}`;
  for (let i = 1; i <= days(ym); i++) {
    const d = `${ym}-${p2(i)}`, x = sums[d];
    const day = set.weekly / 7, part = x ? x.spent / day : 0, y = x?.spent ? 56 - 13 - Math.min(1, part / 3) * 36 : 60, tear = 'M23 3C30 15 42 23 42 36a19 18 0 0 1-38 0C4 23 16 15 23 3z', hot = part > 2.5;
    h += `<button class="cell ${d === today() ? 'now' : ''}" data-day="${d}" aria-pressed="${d === calDay}" style="--i:${i}" aria-label="${dName(d)}, ${x ? `cash in ${rm(x.in)}, cash out ${rm(x.out)}` : 'no transactions'}"><svg viewBox="0 0 48 56" aria-hidden="true"><clipPath id="t${i}"><path d="${tear}"/></clipPath><path d="${tear}" fill="#fff"/><g clip-path="url(#t${i})"><rect class="lvl" y="${y}" width="46" height="60" fill="${hot ? '#ff5d5d' : BLUE}"/></g><path class="tl" d="${tear}" fill="none" stroke="${INK}" stroke-width="3"/><text x="23" y="42" text-anchor="middle" fill="${hot ? '#fff' : INK}" stroke="${hot ? INK : '#fff'}">${i}</text>${x?.in ? `<circle cx="38" cy="11" r="7" fill="#35c46a" stroke="${INK}" stroke-width="2.500"/>` : ''}</svg>${x?.out ? `<span class="neg">−${short(x.out)}</span>` : ''}${x?.in ? `<span class="pos">+${short(x.in)}</span>` : ''}</button>`;
  }
  const x = sums[calDay] || daySum([]), last = rows.find(t => t.b != null && t.d <= calDay), bal = last ? last.b : s.start;
  const dp = x.spent / (set.weekly / 7), has = by[calDay];
  h += `</div></div><div class="dayc" id="cal-day">${Pet.stand(!has ? 'side' : x.in > x.out ? 'joy' : dp > 2.5 ? 'shut' : dp > 1.25 ? 'sob' : dp > .6 ? 'side' : 'joy')}<div><h2 class="ft">${dName(calDay)}</h2><p class="pos">Cash in ${x.in ? '+' : ''}${rm(x.in)}</p><p class="neg">Cash out ${x.out ? '−' : ''}${rm(x.out)}</p><p>Balance ${bal != null ? rm(bal) : '–'}</p></div></div>`;
  h += has ? `<div class="panel txs">${has.map(t => txRow(t)).join('')}</div>` : '<p class="empty">No transactions</p>';
  return h;
}

const view = () => { const v = location.hash.slice(1); return v === 'scholarship' || /^(trends-(months|places|subs)|plan-(owe|budgets|goals|wait))$/.test(v) || (/^c-\d{4}-(0[1-9]|1[0-2])$/.test(v)) || (/^m-/.test(v) && months[v.slice(2)]) ? v : 'home'; };
let lastView = null;
// on a computer the phone frame scrolls, on a phone the page does
const toTop = () => { scrollTo(0, 0); document.querySelector('.app').scrollTop = 0; };
function render() {
  const v = view();
  document.body.dataset.view = v;
  // keep what is being typed or dragged while saved data comes in
  const typed = [...$('detail').querySelectorAll('input[id]')].map(e => [e.id, e.value]), at = document.activeElement?.id, before = $('detail').dataset.v;
  $('home').innerHTML = home(); if (list().length) seen = true;
  const d = v !== 'home' ? v : '';
  $('detail').dataset.v = d; $('detail').dataset.p = d.split('-')[0];
  $('detail').innerHTML = !d ? '' : `<div class="sheet ${before !== d ? 'enter' : ''}">${d === 'scholarship' ? scholarship() : /^trends/.test(d) ? trends(d.slice(7)) : /^plan/.test(d) ? plan(d.slice(5)) : d[0] === 'c' ? calendar(d.slice(2)) : month(d.slice(2))}</div>`;
  if (before === d) { for (const [id, val] of typed) if ($(id) && !$(id).dataset.bud) $(id).value = val; if (at && document.activeElement?.id !== at && $('detail').contains($(at))) $(at).focus({preventScroll: true}); if ($('verdict')) $('verdict').innerHTML = verdict(money($('want-price').value)); }
  if (lastView !== null && lastView !== v) toTop();
  lastView = v;
  const on = v[0] === 'c' ? 'cal' : /^trends/.test(v) ? 'tr' : /^plan/.test(v) ? 'pl' : 'home', cal = v[0] === 'm' ? v.slice(2) : shown() || today().slice(0, 7);
  const tabs = [['home', 'home', 'Home'], ['cal', 'c-' + cal, 'Calendar'], ['tr', 'trends-months', 'Trends'], ['pl', 'plan-owe', 'Plan']].map(([k, go, t]) => `<button data-go="${go}" ${on === k ? 'aria-current="page"' : ''}>${ico(k)}${t}</button>`);
  tabs.splice(2, 0, `<button data-act="add"><span class="addi">${ico('add')}</span>Add</button>`);
  $('nav').innerHTML = tabs.join('');
}
const openMonth = () => /^[mc]-/.test($('detail').dataset.v) ? $('detail').dataset.v.slice(2) : '';

// ---------- one transaction ----------
const fits = up => CATS.filter(c => c.kind === 'any' || (up ? c.kind === 'in' || ['own', 'tng'].includes(c.id) : c.kind !== 'in'));
const chips = () => fits(editing.up).map(c => `<button class="chip" data-chip="${c.id}" aria-pressed="${c.id === editing.cat}">${icon(c.id)}${c.name}</button>`).join('') + '<button class="chip newc" data-act="newcat"><b aria-hidden="true">+</b>New category</button>';
function openTx(t, queue) {
  editing = {id: t.id, cat: t.cat, up: t.a > 0, queue};
  const same = t.key ? all().filter(x => x.key === t.key).length : 0;
  $('tx-in').innerHTML = `<div class="bar"><h2>${queue ? `${queue.length} to sort` : 'Transaction'}</h2><button class="round" data-act="close" aria-label="Close">✕</button></div>
  <div class="sum">${icon(t.cat)}<div><b>${esc(t.name)}</b><span class="mono">${dName(t.d)} ${t.d.slice(0, 4)}</span></div><span class="a ${t.a > 0 ? 'pos' : 'neg'}">${t.a > 0 ? '+' : '−'}RM ${num(t.a)}</span></div>
  ${t.r && t.cat === 'unknown' ? `<p class="raw">${esc(t.r.replace(/ \| /g, ' '))}</p>` : ''}
  <div class="chips" id="tx-chips">${chips()}</div><button class="txt edc" data-act="cats2">Edit categories</button>
  ${t.key ? `<label class="chk"><input type="checkbox" id="tx-all" checked><span>Use for every “${esc(Sorter.payee(t.r))}”${same > 1 ? ` (${same})` : ''}</span></label>` : ''}
  <label class="f"><span>Name</span><input id="tx-name" maxlength="48" autocomplete="off" value="${esc(t.n || '')}" placeholder="${esc(t.name)}"></label>
  <div class="acts"><button class="dark" data-act="savetx">${queue ? 'Save and next' : 'Save'}</button>${queue ? '<button class="txt" data-act="skip">Skip</button>' : '<button class="txt del" data-act="deltx">Delete</button>'}</div>`;
  if (!$('d-tx').open) $('d-tx').showModal();
  $('d-tx').scrollTop = 0;
}
function nextTx() {
  const q = editing.queue.slice(1).filter(id => find(id)?.cat === 'unknown');
  if (q.length) openTx(find(q[0]), q); else { $('d-tx').close(); toast('That’s everything.'); }
}
async function saveTx() {
  const t = find(editing.id), {cat, queue} = editing, every = $('tx-all')?.checked, n = $('tx-name').value.trim();
  if (!t) return $('d-tx').close();
  const moved = cat !== t.cat;
  if (every && moved) {
    await saveSet(s => ({rules: [...s.rules.filter(r => r.k !== t.key), {k: t.key, c: cat}]}));
    // clear older one-off choices so the rule reaches every match
    for (const ym of new Set(all().filter(x => x.key === t.key && x.c).map(x => x.d.slice(0, 7)))) await Store.write('m-' + ym, doc => ({...doc, rows: doc.rows.map(r => { if (r.r && r.c && Sorter.key(r.r, r.a) === t.key) delete r.c; return r; })}));
  }
  if ((moved && !every) || n !== (t.n || '')) await saveRow(t, r => { if (moved && !every) r.c = cat; if (n) r.n = n; else delete r.n; return r; });
  if (queue) nextTx(); else { $('d-tx').close(); toast('Saved.'); }
}

// ---------- your own categories ----------
let catEdit = null;
const count = id => all().filter(t => t.cat === id).length;
const saveCat = (id, part) => saveSet(s => { const l = s.cats || [], old = l.find(c => c.id === id); return {cats: old ? l.map(c => c.id === id ? {...c, ...part} : c) : [...l, {id, ...part}]}; });
function catList() {
  const row = c => `<button class="catr" data-cedit="${c.id}">${icon(c.id)}<span>${c.name}</span>${chev}</button>`, group = (t, l) => `<h3 class="ft">${t}</h3>${l.map(row).join('')}`, gone = Cats.removed;
  $('cats-in').innerHTML = group('Cash out', CATS.filter(c => ['spend', 'move'].includes(c.kind))) + group('Cash in', CATS.filter(c => c.kind === 'in')) + (gone.length ? `<h3 class="ft">Removed</h3>${gone.map(c => `<div class="catr"><svg class="ic" viewBox="0 0 48 48" aria-hidden="true">${ART[c.art] || ART.unknown}</svg><span>${c.name}</span><button class="txt" data-cback="${c.id}">Bring back</button></div>`).join('')}` : '');
}
const artGrid = () => { $('cat-arts').innerHTML = [...new Set([catEdit.art, ...PICK])].map(k => `<button type="button" class="artb" data-art="${k}" aria-label="${k} icon" aria-pressed="${k === catEdit.art}"><svg class="ic" viewBox="0 0 48 48" aria-hidden="true">${ART[k] || ART.unknown}</svg></button>`).join(''); };
function openCat(id, up) {
  const c = CAT[id]; catEdit = {id: c?.id || null, art: c?.art || 'star', pick: !c && $('d-tx').open};
  $('h-cat').textContent = c ? 'Edit category' : 'New category'; $('cat-name').value = c?.raw || ''; $('cat-kind').value = up ? 'in' : 'spend'; $('cat-kind-f').hidden = !!c || catEdit.pick; $('cat-err').textContent = '';
  const can = c && !Cats.fixed(c.id); $('cat-gone').hidden = !can;
  if (can) { const n = count(c.id); $('cat-to').innerHTML = [CAT.unknown, ...CATS.filter(x => x.id !== c.id && x.id !== 'unknown' && (c.kind === 'in' ? x.kind === 'in' : x.kind === 'spend'))].map(x => `<option value="${x.id}">${x.name}</option>`).join(''); $('cat-to-t').textContent = n ? `Remove it and move its ${n} payment${n === 1 ? '' : 's'} to` : 'Remove it and send future payments to'; }
  artGrid(); $('d-cat').showModal(); $('d-cat').scrollTop = 0;
}

// ---------- upload ----------
let lib;
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('library')); }; document.head.append(s); });
const getPdf = () => lib ||= (async () => {
  for (const base of ['https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/', 'https://unpkg.com/pdfjs-dist@3.11.174/build/']) {
    try { await script(base + 'pdf.worker.min.js'); await script(base + 'pdf.min.js'); pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js'; return pdfjsLib; } catch (e) {}
  }
  lib = null; throw new Error('library');
})();

async function readPdf(f, password) {
  const L = await getPdf(), task = L.getDocument({data: new Uint8Array(await f.file.arrayBuffer()), password, isEvalSupported: false, verbosity: 0});
  const pdf = await task.promise, items = [];
  for (let p = 1; p <= pdf.numPages; p++) for (const i of (await (await pdf.getPage(p)).getTextContent()).items) if (i.str.trim()) items.push({s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, page: p});
  await task.destroy();
  return {items, ...Parser.parse(items)};
}
async function take(f, password) {
  f.state = 'Reading…'; f.kind = ''; files();
  try {
    const r = await readPdf(f, password);
    if (!r.items.length) { f.kind = 'err'; f.state = 'This PDF is a picture, so there is no text to read. Download the e-statement from your bank instead of scanning or taking a photo.'; }
    else if (!r.txns.length) { f.kind = 'err'; f.state = 'I couldn’t find any transactions in this PDF. Check that it is a savings or current account statement.'; }
    else Object.assign(f, {txns: r.txns, kind: 'ok', state: '', good: r.totalsOk === true || (r.totalsOk === null && r.checkable > 0 && r.checked === r.checkable), off: r.checkable - r.checked, checkable: r.checkable, totalsOk: r.totalsOk});
  } catch (e) {
    if (e?.name === 'PasswordException') { f.kind = 'lock'; f.state = e.code === 2 ? 'That password didn’t work. Try again.' : 'This PDF is locked. Enter the password your bank gave you.'; }
    else { f.kind = 'err'; f.state = e?.message === 'library' ? 'The PDF reader didn’t load. Check your connection and choose the file again.' : 'This file couldn’t be opened. Check that it is a PDF statement.'; }
  }
  files();
}
function files() {
  const have = new Set(all().filter(t => !stale.has(t.d.slice(0, 7))).map(t => t.id)), known = new Set(all().map(t => t.id));
  $('files').innerHTML = batch.map((f, i) => {
    let b = '';
    if (f.txns) {
      const d = f.txns.map(t => t.d).sort(), sum = s => f.txns.reduce((n, t) => t.a * s > 0 ? n + t.a * s : n, 0), old = f.txns.filter(t => known.has(t.id)).length, fill = f.txns.some(t => known.has(t.id) && !have.has(t.id));
      b = `<div class="mono">${dName(d[0])} – ${dName(d[d.length - 1])} ${d[d.length - 1].slice(0, 4)} · ${f.txns.length} transactions</div><div>In ${rm(sum(1))}, out ${rm(sum(-1))}</div>
      <div class="${f.good ? 'ok' : 'warn'}">${f.good ? 'Matches the statement’s totals' : f.totalsOk === false ? 'Doesn’t match the statement’s totals. Check against your PDF.' : f.checkable ? `${f.off} of ${f.checkable} amounts don’t match the balance. Check against your PDF.` : 'Couldn’t check the totals. Check against your PDF.'}</div>${old ? `<div>${fill ? 'Already added. This fills in shop names and balance.' : old === f.txns.length ? 'Already added' : old + ' already added'}</div>` : ''}`;
    } else b = `<div class="${f.kind === 'err' ? 'err' : ''}">${esc(f.state)}</div>${f.kind === 'lock' ? `<div class="two" style="margin-top:10px"><label class="f" style="margin:0"><input type="password" id="pdf-password-${i}" aria-label="PDF password" autocomplete="off"></label><button class="pill" data-unlock="${i}">Unlock</button></div>` : ''}`;
    return `<div class="file"><b>${esc(f.file.name)}</b>${b}</div>`;
  }).join('');
  $('save-up').disabled = !batch.some(f => f.txns?.some(t => !have.has(t.id))) || batch.some(f => f.state === 'Reading…') || !['live', 'local'].includes(mode);
}
async function choose(fs) { const add = [...fs].map(file => ({file})); batch.push(...add); files(); for (const f of add) await take(f); }
async function saveUp() {
  const by = {}; let n = 0;
  for (const f of batch) for (const t of f.txns || []) (by[t.d.slice(0, 7)] ||= []).push(t);
  $('save-up').disabled = true;
  try {
    for (const ym in by) await Store.write('m-' + ym, doc => { const rows = doc?.rows || [], ids = new Map(rows.map(r => [r.id, r])); for (const t of by[ym]) { const o = ids.get(t.id); if (o) { o.r = t.r; if (t.b != null) o.b = t.b; } else { ids.set(t.id, t); rows.push(t); n++; } } const seen = new Set(by[ym].map(t => t.id)); return {rows, ...(doc?.v === 2 || rows.every(r => !r.r || seen.has(r.id)) ? {v: 2} : {})}; });
  } catch (e) { files(); return toast(SAVED_FAIL); }
  $('d-up').close(); batch = []; files();
  location.hash = 'm-' + Object.keys(by).sort().pop(); tab = 'sum'; toast(n ? `Added ${n} transactions.` : 'Updated.');
}

// ---------- actions ----------
let tt; function toast(s) { const t = $('toast'); ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(t); t.textContent = s; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 3500); }
const ready = () => ['live', 'local'].includes(mode) || (toast('Your saved data hasn’t loaded yet. Try again in a moment.'), false);
let armed = null;
const sure = (b, msg) => { if (armed === b) { armed = null; return true; } armed = b; toast(msg); setTimeout(() => { if (armed === b) armed = null; }, 3500); return false; };
const attempt = async fn => { try { await fn(); } catch (e) { toast(SAVED_FAIL); } };

const act = {
  close: b => b.closest('dialog').close(),
  upload: () => { files(); $('d-up').showModal(); },
  pick: () => $('file').click(),
  saveup: () => ready() && saveUp(),
  settings: () => { $('set-weekly').value = set.weekly / 100; $('set-mom').value = set.mom; $('set-sponsor').value = set.sponsor; $('set-own').value = set.own; $('set-err').textContent = ''; $('d-set').showModal(); },
  pot: () => { $('pot-amount').value = set.pot ? set.pot.amt / 100 : ''; $('pot-date').value = set.pot?.date || today(); $('pot-weekly').value = set.weekly / 100; $('pot-err').textContent = ''; $('pot-clear').hidden = !set.pot; $('d-pot').showModal(); },
  clearpot: () => ready() && attempt(async () => { await saveSet({pot: null}); $('d-pot').close(); }),
  add: () => { if (view()[0] === 'c' && calDay) $('add-date').value = calDay; else if (!$('add-date').value) { const m = openMonth(); $('add-date').value = m && m !== today().slice(0, 7) ? `${m}-${p2(days(m))}` : today(); } addCats(); $('add-err').textContent = ''; $('d-add').showModal(); },
  poke: b => { const l = facts(); fact = (fact + 1) % l.length; $('say').textContent = l[fact]; act.wob(b); },
  wob: b => { const s = b.querySelector('svg'); s.classList.remove('wob'); void s.getBoundingClientRect(); s.classList.add('wob'); },
  newowe: () => openOwe(null),
  payall: () => { const p = owes.find(x => x.id === oweId); if (p) $('pay-amount').value = owed(p) / 100; },
  delper: b => { if (ready() && sure(b, 'Tap Delete again to remove this person and their history.')) attempt(async () => { await saveOwe(l => l.filter(p => p.id !== oweId)); $('d-per').close(); toast('Deleted.'); }); },
  newgoal: () => openGoal(null),
  delgoal: b => { if (ready() && sure(b, 'Tap Delete again to remove this goal.')) attempt(async () => { await saveGoals(l => l.filter(g => g.id !== goalId)); $('d-goal').close(); }); },
  cats: () => { allCats = !allCats; render(); },
  sort: () => { const q = months[openMonth() || shown()].filter(t => t.cat === 'unknown').map(t => t.id); if (q.length) openTx(find(q[0]), q); },
  newcat: () => openCat(null, editing.up),
  newcat2: () => openCat(null, false),
  cats2: () => { catList(); $('d-cats').showModal(); $('d-cats').scrollTop = 0; },
  dropcat: () => { if (ready()) attempt(async () => { await saveCat(catEdit.id, {off: true, to: $('cat-to').value}); $('d-cat').close(); toast('Removed. You can bring it back at the bottom of the list.'); }); },
  skip: () => { const [a, ...r] = editing.queue; if (r.length) openTx(find(r[0]), r); else $('d-tx').close(); },
  savetx: b => { if (ready()) { b.disabled = true; attempt(saveTx).finally(() => b.disabled = false); } },
  deltx: b => { if (ready() && sure(b, 'Tap Delete again to remove this transaction.')) attempt(async () => { await saveRow(find(editing.id), () => null); $('d-tx').close(); toast('Deleted.'); }); },
  delmonth: b => { const m = openMonth(); if (ready() && sure(b, `Tap again to delete all of ${mName(m)}, including your category changes.`)) attempt(async () => { await Store.write('m-' + m, () => null); location.hash = 'home'; toast(`${mName(m)} deleted.`); }); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.act) return act[d.act](b);
  if (d.go) { filter = null; tab = 'sum'; if (location.hash.slice(1) === d.go) render(); else location.hash = d.go; }
  else if (d.hflt) { goFilter = d.hflt; location.hash = 'm-' + shown(); }
  else if (d.tx) openTx(find(d.tx));
  else if (d.cat) { filter = d.cat; tab = 'tx'; render(); toTop(); }
  else if (d.tab) { tab = d.tab; filter = null; render(); }
  else if (d.flt) { filter = d.flt === 'all' ? null : d.flt; render(); }
  else if (d.week) { const w = +d.week; weeks.has(w) ? weeks.delete(w) : weeks.add(w); render(); }
  else if (d.day) { calDay = d.day; render(); document.querySelector(`[data-day="${calDay}"]`)?.focus({preventScroll: true}); }
  else if (d.trcat != null) { const x = document.querySelector('.slide').scrollLeft; trCat = d.trcat; render(); document.querySelector('.slide').scrollLeft = x; }
  else if (d.trm) { trMonth = d.trm; render(); }
  else if (d.sign) { plSign = +d.sign; plOpen = ''; render(); }
  else if (d.place != null) { plOpen = plOpen === d.place ? '' : d.place; $('pl-rows').innerHTML = placeRows(); }
  else if (d.sub != null) { cut.has(d.sub) ? cut.delete(d.sub) : cut.add(d.sub); render(); }
  else if (d.addbud) { if (ready()) { const used = totals(list()[0]).cats[d.addbud] || 0; attempt(() => saveSet(s => ({budgets: {...s.budgets, [d.addbud]: Math.max(5000, Math.round(used / 500) * 500)}}))); } }
  else if (d.unbud) { if (ready()) attempt(() => saveSet(s => { const x = {...s.budgets}; delete x[d.unbud]; return {budgets: x}; })); }
  else if (d.goal) openGoal(goals.find(g => g.id === d.goal));
  else if (d.per) openPer(d.per);
  else if (d.pay) openPay(d.pay);
  else if (d.more) openOwe(owes.find(p => p.id === d.more));
  else if (d.unlog) { if (ready() && sure(b, 'Tap ✕ again to remove this line.')) attempt(async () => { await saveOwe(l => l.map(p => p.id === oweId ? {...p, log: p.log.filter(x => x.id !== d.unlog)} : p).filter(p => p.log.some(x => x.a > 0))); if (owes.some(p => p.id === oweId)) perLog(); else $('d-per').close(); }); }
  else if (d.put) { if (ready()) attempt(async () => { let done = false; await saveGoals(l => l.map(g => { if (g.id !== d.id) return g; const s = g.s + d.put * 100; done = g.s < g.t && s >= g.t; return {...g, s}; })); if (done) party(); }); }
  else if (d.wish) { if (ready()) attempt(async () => { const w = wish.find(x => x.id === d.id); await saveWish(l => l.map(x => x.id === d.id ? {...x, st: d.wish} : x)); if (d.wish === 'skip') { party(); toast(`${rm(w.a)} not spent!`); } }); }
  else if (d.cedit) openCat(d.cedit);
  else if (d.cback) { if (ready()) attempt(() => saveCat(d.cback, {off: false})); }
  else if (d.art) { catEdit.art = d.art; for (const x of $('cat-arts').children) x.setAttribute('aria-pressed', x === b); }
  else if (d.chip) { editing.cat = d.chip; for (const c of $('tx-in').querySelectorAll('.chip')) c.setAttribute('aria-pressed', c === b); }
  else if (d.unlock) take(batch[d.unlock], $('pdf-password-' + d.unlock).value);
});
$('file').addEventListener('change', e => { choose(e.target.files); e.target.value = ''; });
for (const x of ['dragover', 'dragleave', 'drop']) $('drop').addEventListener(x, e => { e.preventDefault(); $('drop').classList.toggle('hot', x === 'dragover'); if (x === 'drop') choose(e.dataTransfer.files); });
function addCats() { const up = $('add-dir').value === '1', was = $('add-cat').value; const l = fits(up); $('add-cat').innerHTML = l.map(c => `<option value="${c.id}">${c.name}</option>`).join(''); if (l.some(c => c.id === was)) $('add-cat').value = was; }
$('add-dir').addEventListener('change', addCats); addCats();
$('f-add').addEventListener('submit', e => { e.preventDefault(); const a = money($('add-amount').value), d = $('add-date').value;
  if (!(a > 0)) return $('add-err').textContent = 'Enter an amount, such as 12.50.';
  if (!/^20\d\d-\d\d-\d\d$/.test(d)) return $('add-err').textContent = 'Choose a date.';
  if (ready()) attempt(async () => { await Store.write('m-' + d.slice(0, 7), doc => ({...doc, rows: [...(doc?.rows || []), {id: 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), d, a: a * $('add-dir').value, r: '', n: $('add-name').value.trim().slice(0, 48), c: $('add-cat').value}]})); $('f-add').reset(); addCats(); $('d-add').close(); calDay = d; if (openMonth() !== d.slice(0, 7)) location.hash = 'm-' + d.slice(0, 7); else render(); toast('Added.'); }); });
$('f-pot').addEventListener('submit', e => { e.preventDefault(); const raw = $('pot-amount').value.trim(), amt = money(raw), w = money($('pot-weekly').value), date = $('pot-date').value;
  if (raw && !(amt >= 0)) return $('pot-err').textContent = 'Enter the balance as a number, such as 4500.';
  if (raw && !date) return $('pot-err').textContent = 'Choose the date of that balance.';
  if (!(w > 0)) return $('pot-err').textContent = 'Enter the weekly amount, such as 250.';
  if (ready()) attempt(async () => { await saveSet({weekly: w, ...(raw ? {pot: {amt, date}} : {})}); $('d-pot').close(); toast('Saved.'); }); });
$('f-set').addEventListener('submit', e => { e.preventDefault(); const w = money($('set-weekly').value); if (!(w > 0)) return $('set-err').textContent = 'Enter a weekly limit, such as 250.';
  if (ready()) attempt(async () => { await saveSet({weekly: w, mom: $('set-mom').value.trim(), sponsor: $('set-sponsor').value.trim(), own: $('set-own').value.trim()}); $('d-set').close(); toast('Saved.'); }); });
$('f-cat').addEventListener('submit', e => { e.preventDefault(); const name = $('cat-name').value.replace(/\s+/g, ' ').trim().slice(0, 28), {id, art, pick} = catEdit;
  if (!name) return $('cat-err').textContent = 'Enter a name.';
  if (CATS.some(c => c.id !== id && c.raw.toLowerCase() === name.toLowerCase())) return $('cat-err').textContent = 'You already have a category with that name.';
  if (ready()) attempt(async () => { const at = id || 'u' + newId(), was = editing?.cat; if (pick) editing.cat = at;
    try { await saveCat(at, id ? {name, art} : {name, art, kind: $('cat-kind').value}); } catch (x) { if (pick) editing.cat = was; throw x; }
    $('d-cat').close(); toast(id ? 'Saved.' : pick ? `${name} added and picked.` : `${name} added.`); }); });
let goalId = null;
function openGoal(g) { goalId = g?.id || null; $('h-goal').textContent = g ? 'Edit goal' : 'New goal'; $('goal-name').value = g?.n || ''; $('goal-target').value = g ? g.t / 100 : ''; $('goal-saved').value = g ? g.s / 100 : '0'; $('goal-err').textContent = ''; $('goal-del').hidden = !g; $('d-goal').showModal(); }
$('f-goal').addEventListener('submit', e => { e.preventDefault(); const n = $('goal-name').value.trim().slice(0, 40), t = money($('goal-target').value), s = money($('goal-saved').value || 0);
  if (!n || !(t > 0) || !(s >= 0)) return $('goal-err').textContent = 'Enter a name and amounts, such as 500.';
  if (ready()) attempt(async () => { await saveGoals(l => goalId ? l.map(g => g.id === goalId ? {...g, n, t, s} : g) : [...l, {id: newId(), n, t, s}]); $('d-goal').close(); }); });
let oweId = null;
const isDay = d => /^20\d\d-\d\d-\d\d$/.test(d);
function openOwe(p) {
  oweId = p?.id || null; $('f-owe').reset(); $('h-owe').textContent = p ? 'Borrowed more' : 'Money I owe'; $('owe-name').value = p?.n || ''; $('owe-name').readOnly = !!p; $('owe-due').value = p?.due || ''; $('owe-date').value = today(); $('owe-err').textContent = '';
  $('owe-people').innerHTML = p ? '' : owes.map(x => `<option value="${esc(x.n)}"></option>`).join(''); $('d-owe').showModal();
}
$('f-owe').addEventListener('submit', e => { e.preventDefault(); const n = $('owe-name').value.replace(/\s+/g, ' ').trim().slice(0, 40), a = money($('owe-amount').value), w = $('owe-what').value.trim().slice(0, 60), due = $('owe-due').value, d = $('owe-date').value;
  if (!n) return $('owe-err').textContent = 'Enter who you owe.';
  if (!(a > 0)) return $('owe-err').textContent = 'Enter an amount, such as 50.';
  if (!isDay(d)) return $('owe-err').textContent = 'Choose the date you borrowed it.';
  if (ready()) attempt(async () => { const x = {id: newId(), d, a, ...(w ? {w} : {})}, at = newId(); let had = false;
    // the same name twice is the same person, so their amounts add up
    await saveOwe(l => { const old = l.find(p => oweId ? p.id === oweId : p.n.toLowerCase() === n.toLowerCase()); had = !!old; return old ? l.map(p => p === old ? {...p, due: due || (oweId ? '' : p.due) || '', log: [...p.log, x]} : p) : [...l, {id: at, n, due, log: [x]}]; });
    $('d-owe').close(); toast(had ? `Added to what you owe ${n}.` : 'Added.'); }); });
function openPay(id) { const p = owes.find(x => x.id === id); if (!p) return; oweId = id; $('f-pay').reset(); $('h-pay').textContent = `Pay back ${p.n}`; $('pay-all').textContent = `All of it, ${rm(owed(p))}`; $('pay-date').value = today(); $('pay-err').textContent = ''; $('d-pay').showModal(); }
$('f-pay').addEventListener('submit', e => { e.preventDefault(); const p = owes.find(x => x.id === oweId), a = money($('pay-amount').value), d = $('pay-date').value; if (!p) return $('d-pay').close();
  if (!(a > 0)) return $('pay-err').textContent = 'Enter an amount, such as 20.';
  if (a > owed(p)) return $('pay-err').textContent = `You only owe ${p.n} ${rm(owed(p))}.`;
  if (!isDay(d)) return $('pay-err').textContent = 'Choose the date you paid.';
  if (ready()) attempt(async () => { const left = owed(p) - a; await saveOwe(l => l.map(x => x.id === p.id ? {...x, ...(left ? {} : {due: ''}), log: [...x.log, {id: newId(), d, a: -a}]} : x)); $('d-pay').close(); if (!left) party(); toast(left ? `${rm(left)} left to pay ${p.n}.` : `${p.n} is all paid back!`); }); });
function perLog() { const p = owes.find(x => x.id === oweId); $('per-left').textContent = owed(p) > 0 ? `${rm(owed(p))} left` : 'All paid back';
  $('per-log').innerHTML = p.log.slice().reverse().sort((x, y) => x.d < y.d ? 1 : x.d > y.d ? -1 : 0).map(x => `<div class="logr"><span class="t"><b>${x.a > 0 ? 'Borrowed' : 'Paid back'}</b><span class="mono">${dName(x.d)} ${x.d.slice(0, 4)}${x.w ? ' · ' + esc(x.w) : ''}</span></span><b>${rm(Math.abs(x.a))}</b><button type="button" class="x" data-unlog="${esc(x.id)}" aria-label="Remove this line">✕</button></div>`).join(''); }
function openPer(id) { const p = owes.find(x => x.id === id); if (!p) return; oweId = id; $('per-name').value = p.n; $('per-due').value = p.due || ''; $('per-err').textContent = ''; perLog(); $('d-per').showModal(); $('d-per').scrollTop = 0; }
$('f-per').addEventListener('submit', e => { e.preventDefault(); const n = $('per-name').value.replace(/\s+/g, ' ').trim().slice(0, 40); if (!n) return $('per-err').textContent = 'Enter a name.';
  if (owes.some(p => p.id !== oweId && p.n.toLowerCase() === n.toLowerCase())) return $('per-err').textContent = 'You already have someone with that name.';
  if (ready()) attempt(async () => { await saveOwe(l => l.map(p => p.id === oweId ? {...p, n, due: $('per-due').value} : p)); $('d-per').close(); toast('Saved.'); }); });
$('detail').addEventListener('input', e => { const i = e.target, d = i.dataset;
  if (i.id === 'pl-find') { plFind = i.value; $('pl-rows').innerHTML = placeRows(); }
  else if (d.bud) { const p = i.closest('.bud'), used = +p.dataset.used, lim = i.value * 100; p.classList.toggle('overb', used > lim); p.querySelector('.trk i').style.width = Math.min(100, used / lim * 100) + '%'; p.querySelector('output').textContent = rm(lim); p.querySelector('.st').textContent = budgetLine(used, lim); }
  else if (i.id === 'want-range') { $('want-price').value = i.value; $('verdict').innerHTML = verdict(i.value * 100); }
  else if (i.id === 'want-price') { const a = money(i.value); $('want-range').value = a / 100 || 0; $('verdict').innerHTML = verdict(a); } });
$('detail').addEventListener('change', e => { const d = e.target.dataset, v = e.target.value * 100; if (d.bud && ready()) attempt(() => saveSet(s => ({budgets: {...s.budgets, [d.bud]: v}}))); });
$('detail').addEventListener('submit', e => { if (e.target.id !== 'f-want') return; e.preventDefault(); const n = $('want-name').value.trim(), a = money($('want-price').value); if (!n || !(a > 0)) { $('verdict').innerHTML = '<span class="err">Enter a price, such as 59.90</span>'; return; }
  if (ready()) attempt(async () => { await saveWish(l => [...l, {id: newId(), n, a, at: Date.now(), st: 'wait'}]); $('f-want').reset(); $('verdict').innerHTML = verdict(0); toast('Come back in 24 hours.'); }); });
// swipe the calendar to change month
let sx = null, sy = 0;
$('detail').addEventListener('touchstart', e => { sx = e.target.closest('.cal') ? e.touches[0].clientX : null; sy = e.touches[0].clientY; }, {passive: true});
$('detail').addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { const b = document.querySelectorAll('.calnav .round')[dx < 0 ? 1 : 0]; if (b && !b.disabled) b.click(); } }, {passive: true});
addEventListener('hashchange', () => { filter = goFilter === 'all' ? null : goFilter; if (goFilter) tab = 'tx'; goFilter = null; if (/^m-/.test(view())) homeYm = view().slice(2); render(); });
$('home').addEventListener('change', e => { if (e.target.id === 'home-month') { homeYm = e.target.value; fact = 0; render(); } });

render();
Store.start(load);
}
