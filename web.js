// The wide layout: a light page where the wallet is a little pet that talks, with the whole month in view.
// app.js does all the work and calls these three functions when it draws.
const WalletWeb = window.WalletWeb = (() => {
  let first = true, now = null, day = '', cat = '', say = 0; // what Home is showing: the chosen day and category, and what the wallet last said
  const NAV = [['home', 'Home'], ['m', 'Spending'], ['scholarship', 'Scholarship'], ['plan-owe', 'Money I owe'], ['c', 'Diary'], ['more', 'More']];

  function nav(v, ym) {
    const on = /^[mc]-/.test(v) ? v[0] : /^trends/.test(v) ? 'more' : v;
    return NAV.map(([k, t]) => `<button data-go="${k.length === 1 ? `${k}-${ym}` : k}" ${k === on ? 'aria-current="page"' : ''}>${t}</button>`).join('');
  }

  // the wallet says something new each time it is poked
  const lines = () => {
    const {a, s, left, late, debt} = now, top = s?.top[0];
    return !s ? ['Feed me a statement. I’ll tell you where it all went.', 'Still hungry.', 'Ow! Poking is not food.']
      : [late ? `${a.esc(debt.n)} is still waiting for their money.` : left < 0 ? `We went over by ${a.rm(-left)}. I need a tissue.` : `We still have ${a.rm(left)}. Easy, okay?`, ...(top ? [`${CAT[top[0]].name} again? That was ${a.rm(top[1])}.`] : []), 'Ow! Stop poking me.'];
  };

  function home(a) {
    const {mode, rm, esc, dName, set} = a, ym = a.now || a.today.slice(0, 7), ready = mode !== 'loading';
    const s = a.now && a.totals(a.now), left = s ? s.limit - s.net : 0, p = a.pot(), debt = a.unpaid[0], late = !!debt?.due && debt.due < a.today, rows = a.now ? a.months[a.now] : [], unk = s?.unknown;
    const wk = p && set.weekly > 0 ? Math.max(0, Math.floor(p.left / set.weekly)) : 0, count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    if (now?.ym !== ym) { day = ''; cat = ''; say = 0; }
    if (!s?.cats[cat]) cat = '';
    if (!rows.some(t => t.d === day)) day = day.slice(0, 7) === ym ? day : rows[0]?.d || '';
    now = {a, s, left, late, debt, ym, mood: !s || late || left < 0 ? 'sob' : a.feel(s.net / s.limit)};
    const tile = (c, go, fx, t, big, sub, pic) => `<button class="wtile" style="--c:${c}" data-go="${go}" data-burst="${fx}"><b>${t}</b><span class="ft">${big}</span><small>${sub}</small>${icon(pic)}</button>`;
    const box = (t, body, more = '') => `<section class="wbox"><div class="cardh"><h2>${t}</h2>${more}</div>${body}</section>`;
    const enter = first && ready; if (ready) first = false;
    return `<div class="whome ${enter ? 'winto' : ''}">${a.status}<section class="whello"><div class="wsum">${!ready ? '<h1 class="wnum small">Opening up…</h1>' : !s ? '<h1 class="wnum small">Where did your money go?</h1><button class="dark" data-act="upload">Upload bank statement</button>' : `${a.monthBar(a.now, 'home')}<h1>You spent${s.refunds || s.back ? ', after refunds' : ''}</h1><p class="wnum">${rm(s.net)}</p>`}</div>
      <div class="wpet">${ready ? `<p class="wsays" aria-live="polite">${lines()[say % lines().length]}</p>` : ''}<button class="poke" data-act="wob" aria-label="Poke the wallet">${Pet.stand(ready ? now.mood : 'side')}</button></div></section>
      ${s ? `<div class="wbar" aria-hidden="true"><i style="width:${Math.max(2, Math.min(100, s.net / s.limit * 100))}%"></i></div><p class="wbl"><span>${left < 0 ? `${rm(-left)} over` : `${rm(left)} left`}</span><span>${rm(s.limit)} weekly money</span></p>
      <div class="wdo">${unk ? `<button data-act="sort">Sort ${count(unk, 'unknown payment')}</button>` : ''}<button data-act="story">See the month’s story</button></div>` : ''}
      <div class="wtiles">${tile('#ffcf33', 'm-' + ym, 'coin', 'Spending', s ? count(rows.length, 'payment') : 'Nothing yet', s ? unk ? `${unk} to sort` : 'All sorted' : 'Add a statement first', 'shopping')}${tile('#cdbcff', 'scholarship', 'star', 'Scholarship', p ? rm(p.left) : 'Set up', p ? `${count(wk, 'week')} left` : 'Track what’s left', 'scholar')}${tile('#ffb0c9', 'plan-owe', 'heart', 'Money I owe', debt ? rm(a.oweAll()) : 'Nothing', debt ? late ? `${esc(debt.n)} is overdue` : `to ${a.people(a.unpaid.length)}` : 'Tap to add', 'people')}${tile('#b5d3ff', 'c-' + ym, 'tear', 'Diary', rows[0] ? dName(rows[0].d) : 'No days yet', rows[0] ? 'Your latest day' : 'Your days show here', 'calendar')}</div>
      ${s ? `<div class="wcols">${went(box)}${days(box)}<div class="wstack">${oneDay(box)}${owing(box)}</div></div>` : debt ? owing(box) : ''}</div>`;
  }

  const went = box => { const {a, s, ym} = now, top = s.top.slice(0, 7); return box('Where it went', top.map(([k, v]) => `<button class="cat" data-hcat="${k}" aria-pressed="${k === cat}">${icon(k)}<span class="t"><span><em>${CAT[k].name}</em><em>${a.rm(v)}</em></span><span class="trk"><i class="rd" style="width:${Math.max(1.5, v / top[0][1] * 100)}%"></i></span></span></button>`).join('') || '<p class="empty">No cash out</p>', `<button class="more" data-go="m-${ym}">See all</button>`); };
  // the same teardrops as the Diary, but only the days with the chosen category fill up
  const days = box => {
    const {a, ym} = now, by = {}, n = new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate(), pad = new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1).getDay(), tear = 'M23 3C30 15 42 23 42 36a19 18 0 0 1-38 0C4 23 16 15 23 3z';
    for (const t of a.months[a.now]) if (t.a < 0 && (cat ? t.cat === cat : !['tomom', 'own'].includes(t.cat))) by[t.d] = (by[t.d] || 0) - t.a;
    const cells = Array.from({length: n}, (_, i) => { const d = `${ym}-${String(i + 1).padStart(2, '0')}`, x = by[d]; return `<button class="cell ${d === a.today ? 'now' : ''}" data-hday="${d}" aria-pressed="${d === day}" aria-label="${a.dName(d)}, ${x ? `${a.rm(x)} spent` : 'nothing spent'}"><svg viewBox="0 0 48 56" aria-hidden="true"><clipPath id="h${i}"><path d="${tear}"/></clipPath><path d="${tear}" fill="#fff"/><g clip-path="url(#h${i})"><rect y="${x ? 43 - Math.min(1, x / (a.set.weekly / 7 * 3)) * 36 : 60}" width="46" height="60" fill="#5f9bff"/></g><path class="tl" d="${tear}" fill="none" stroke="#141d4d" stroke-width="2.5"/><text x="23" y="42" text-anchor="middle" fill="#141d4d">${i + 1}</text></svg></button>`; }).join('');
    return box(cat ? `Days with ${CAT[cat].name}` : 'Day by day', `<div class="wk mono" aria-hidden="true">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(x => `<span>${x}</span>`).join('')}</div><div class="grid">${'<span></span>'.repeat(pad)}${cells}</div>`, `<button class="more" data-go="c-${ym}">Open diary</button>`);
  };
  const oneDay = box => { const {a} = now; if (!day) return ''; const l = a.months[a.now].filter(t => t.d === day), w = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(day + 'T12:00').getDay()], out = l.reduce((n, t) => t.a < 0 ? n - t.a : n, 0); return box(`${w} ${a.dName(day)}`, l.slice(0, 5).map(t => a.txRow(t)).join('') + (l.length > 5 ? `<p class="mono">and ${l.length - 5} more in the diary</p>` : '') || '<p class="empty">No payments</p>', out ? `<b>${a.rm(out)}</b>` : ''); };
  const owing = box => { const {a} = now; return box('Money I owe', a.unpaid.slice(0, 3).map(x => `<div class="wwho"><span><b>${a.esc(x.n)}, ${a.rm(a.owed(x))}</b><span class="mono">${!x.due ? 'No date' : x.due < a.today ? 'Overdue' : `Pay by ${a.dName(x.due)}`}</span></span><button data-pay="${a.esc(x.id)}">Pay back</button></div>`).join('') || '<p class="empty">Nobody. Well done.</p>', a.unpaid.length > 3 ? '<button class="more" data-go="plan-owe">See all</button>' : ''); };

  // Inside a section, the coloured banner stays on top and the rest flows in two columns.
  function page(sheet) {
    const top = sheet.querySelector(':scope > .top'); if (!top) return;
    const body = document.createElement('div'), list = [...sheet.querySelectorAll(':scope > .dday')]; body.className = 'wbody';
    while (top.nextSibling) body.append(top.nextSibling);
    if (list.length) { const box = document.createElement('div'); box.className = 'days'; list[0].before(box); box.append(...list); }
    sheet.append(body);
    // The banner sits on the left with its extras, and the list is beside it
    const v = document.getElementById('detail').dataset.v, one = s => body.querySelector(':scope > ' + s), owe = v === 'plan-owe' && one('.owel'), sch = v === 'scholarship' && one('.card:has(>.lines)'), cal = one('.cal');
    if (one('.solo')) sheet.classList.add('slim');
    if (!owe && !sch && !cal && v !== 'more' && !(/^m-/.test(v) && one('.card'))) return;
    const side = document.createElement('div'); side.className = 'wside'; sheet.classList.add('split'); top.before(side); side.append(top);
    if (owe) { const add = one('.acts'), b = add.firstElementChild; b.className = 'wnew'; top.append(b); add.remove(); }
    else if (cal) { side.append(cal); pickDay(cal, top, body); }
    else if (v === 'more') { top.insertAdjacentHTML('beforeend', `<div class="ans"><div><p class="q">Look back, make a report or change your settings.</p></div>${Pet.stand('joy')}</div>`); one('.brand')?.remove(); if (one('.note')) side.append(one('.note')); }
    else if (sch) {
      side.append(sch);
      const rows = [...body.lastElementChild.querySelectorAll('.tx')]; // the latest five, and the rest on request
      if (rows.length > 6) { const d = document.createElement('details'); d.className = 'wmore'; d.innerHTML = `<summary>Show ${rows.length - 5} older</summary>`; rows[4].after(d); d.append(...rows.slice(5)); }
    } else side.append(...['.flow', '.storyb'].map(one).filter(Boolean));
  }

  // The day chosen in the calendar comes first and stands out, and the other days follow it
  function pickDay(cal, top, body) {
    const d = cal.querySelector('[aria-pressed=true]')?.dataset.day, box = body.querySelector('.days'); if (!d || !box || body.querySelector('.picked')) return;
    let on = box.querySelector('#d-' + d);
    if (!on) { on = document.createElement('section'); on.className = 'dday'; on.id = 'd-' + d; on.innerHTML = `<div class="ddh"><h2>${top.querySelector('.q').textContent}</h2></div><p class="empty">No payments this day</p>`; }
    on.classList.add('on'); if (box.firstElementChild === on) return;
    box.prepend(on); on.insertAdjacentHTML('afterend', '<h2 class="wrest">Other days</h2>');
  }

  // Settings has the same two sides: the wallet on the left, the form beside it
  document.addEventListener('click', e => { const b = e.target.closest('[data-act=settings]') && document.querySelector('#f-set>.bar'); if (b && !b.querySelector('.pet')) b.insertAdjacentHTML('beforeend', `<p>I use these to work out what’s yours to spend.</p>${Pet.stand('joy')}`); });

  let calm = 0;
  document.addEventListener('click', e => {
    const b = e.target.closest('#home button'); if (!b || !now) return; const d = b.dataset;
    if (b.matches('.poke') && now.a.mode !== 'loading') {
      say++; b.previousElementSibling.innerHTML = lines()[say % lines().length]; b.innerHTML = Pet.stand('sob');
      clearTimeout(calm); calm = setTimeout(() => { if (b.isConnected) b.innerHTML = Pet.stand(now.mood); }, 1600);
    }
    if (!d.hcat && !d.hday) return;
    if (d.hcat) cat = cat === d.hcat ? '' : d.hcat; else day = d.hday;
    const el = document.getElementById('home'), [k, v] = d.hcat ? ['hcat', d.hcat] : ['hday', d.hday]; el.innerHTML = home(now.a); el.querySelector(`[data-${k}="${v}"]`)?.focus({preventScroll: true});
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
