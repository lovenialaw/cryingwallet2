// The wide layout: the page is one giant wallet and every section is a card you pull out of it.
// app.js does all the work and calls these three functions when it draws.
const WalletWeb = window.WalletWeb = (() => {
  let up = 'm', first = true; // the card that is pulled out
  const NAV = [['home', 'Home'], ['m', 'Spending'], ['scholarship', 'Scholarship'], ['plan-owe', 'Money I owe'], ['c', 'Diary'], ['more', 'More']];

  function nav(v, ym) {
    const on = /^[mc]-/.test(v) ? v[0] : /^trends/.test(v) ? 'more' : v;
    return NAV.map(([k, t]) => `<button data-go="${k.length === 1 ? `${k}-${ym}` : k}" ${k === on ? 'aria-current="page"' : ''}>${t}</button>`).join('');
  }

  const face = m => `<svg class="wface" viewBox="46 90 126 80" aria-hidden="true"><ellipse cx="60" cy="146" rx="9" ry="6" fill="#ff5d8f"/><ellipse cx="158" cy="146" rx="9" ry="6" fill="#ff5d8f"/>${Pet.features(m)}</svg>`;
  const clasp = '<span class="clasp" aria-hidden="true"></span>';

  function home(a) {
    const {mode, now, rm, esc, dName} = a, ym = now || a.today.slice(0, 7);
    const s = now && a.totals(now), left = s ? s.limit - s.net : 0, p = a.pot(), debt = a.unpaid[0], late = debt?.due && debt.due < a.today, rows = now ? a.months[now] : [];
    const wk = p && a.set.weekly > 0 ? Math.max(0, Math.floor(p.left / a.set.weekly)) : 0, whole = n => 'RM ' + Math.round(n / 100).toLocaleString('en-MY');
    const cards = [
      {k: 'm', go: 'm-' + ym, t: 'Spending', big: s ? `${rows.length} payment${rows.length === 1 ? '' : 's'}` : 'Nothing yet', pic: 'shopping', fx: 'coin', c: '#ffcf33', lines: s ? s.top.slice(0, 3).map(([k, v]) => [CAT[k].name, whole(v)]) : [['Add a statement first', '']]},
      {k: 's', go: 'scholarship', t: 'Scholarship', big: p ? rm(p.left) : 'Set up', pic: 'scholar', fx: 'star', c: '#cdbcff', lines: p ? [['Weeks left', wk], ['Every week', rm(a.set.weekly)], ['Given so far', rm(p.given)]] : [['Track what Mom is holding', '']]},
      {k: 'o', go: 'plan-owe', t: 'Money I owe', big: debt ? rm(a.oweAll()) : 'Nothing', pic: 'people', fx: 'heart', c: '#ffd9e6', lines: !debt ? [['No one to pay back', '']] : a.unpaid.slice(0, 3).map(x => [esc(x.n) + (x.due && x.due < a.today ? ', overdue' : ''), rm(a.owed(x))])},
      {k: 'c', go: 'c-' + ym, t: 'Diary', big: rows[0] ? dName(rows[0].d) : 'No days yet', pic: 'calendar', fx: 'tear', c: '#b5d3ff', lines: !rows.length ? [['Your days will show here', '']] : rows.slice(0, 3).map(t => [esc(t.name), (t.a > 0 ? '+' : '−') + whole(Math.abs(t.a))])},
    ];
    const mood = !s ? 'sob' : late || left < 0 ? 'sob' : a.feel(s.net / s.limit), unk = s?.unknown;
    const say = mode === 'loading' ? '<p class="wnum">Opening up…</p>'
      : !s ? '<p class="wnum small">Feed me a statement.</p><p>I’ll tell you where it all went.</p><button class="dark" data-act="upload">Upload bank statement</button>'
      : `<p>You spent${s.refunds || s.back ? ', after refunds' : ''}</p><p class="wnum">${rm(s.net)}</p><p>${left < 0 ? `${rm(-left)} over your weekly money` : `${rm(left)} of your weekly money left`}</p>
        <div class="wdo">${unk ? `<button class="pill" data-act="sort">Sort ${unk} unknown payment${unk === 1 ? '' : 's'}</button>` : ''}<button class="pill alt2" data-act="story">See the month’s story</button></div>`;
    const enter = first && mode !== 'loading'; if (mode !== 'loading') first = false;
    return `<div class="whome ${enter ? 'winto' : ''}"><div class="whead"><h1 class="ft">Pull out a card</h1>${now ? a.monthBar(now, 'home') : ''}</div>${a.status}
      <div class="wal"><div class="wback" aria-hidden="true"></div>
      <div class="wcards">${cards.map(c => `<article class="wcard ${c.k === up ? 'up' : ''}" style="--c:${c.c}" data-k="${c.k}"><button class="wpull" data-pull="${c.k}" data-burst="${c.fx}" aria-expanded="${c.k === up}"><span class="wt">${c.t}${icon(c.pic)}</span><span class="wbig ft">${c.big}</span></button><div class="wlines" ${c.k === up ? '' : 'inert'}>${c.lines.map(([x, y]) => `<p><span>${x}</span><b>${y}</b></p>`).join('')}<button class="wopen" data-go="${c.go}">Open ${c.t}</button></div></article>`).join('')}</div>
      <section class="pocket" aria-label="This month"><div class="stitch wfront"><div class="wsay">${say}</div><button class="poke" data-act="wob" aria-label="Poke the wallet">${face(mood)}</button></div>${clasp}</section></div></div>`;
  }

  // Inside a section, its coloured top is the pulled-out card and everything else sits in the pocket.
  function page(sheet) {
    const top = sheet.querySelector(':scope > .top'); if (!top) return;
    const pocket = document.createElement('div'), body = document.createElement('div'), days = [...sheet.querySelectorAll(':scope > .dday')];
    pocket.className = 'pocket'; body.className = 'stitch';
    while (top.nextSibling) body.append(top.nextSibling);
    if (days.length) { const box = document.createElement('div'); box.className = 'days'; days[0].before(box); box.append(...days); }
    if (body.querySelector(':scope > .cal')) body.classList.add('wdiary');
    pocket.append(body); pocket.insertAdjacentHTML('beforeend', clasp); sheet.append(pocket);
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-pull]'); if (!b) return;
    up = up === b.dataset.pull ? '' : b.dataset.pull;
    for (const c of document.querySelectorAll('.wcard')) { const on = c.dataset.k === up; c.classList.toggle('up', on); c.querySelector('.wpull').setAttribute('aria-expanded', on); c.querySelector('.wlines').inert = !on; }
  });
  // a statement can be dropped anywhere on the page
  const files = e => [...(e.dataTransfer?.types || [])].includes('Files');
  document.addEventListener('dragover', e => { if (files(e)) { e.preventDefault(); document.body.classList.add('dropping'); } });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
  document.addEventListener('drop', e => {
    document.body.classList.remove('dropping'); if (!files(e) || e.defaultPrevented) return; e.preventDefault();
    if (document.querySelector('dialog[open]:not(#d-up)')) return;
    const up = document.getElementById('d-up'); if (!up.open) up.showModal();
    const f = document.getElementById('file'); f.files = e.dataTransfer.files; f.dispatchEvent(new Event('change'));
  });
  return {nav, home, page};
})();
