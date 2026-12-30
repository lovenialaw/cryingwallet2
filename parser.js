// Reads the text of a bank statement PDF and turns it into transactions.
// Works from the page layout (dates, amounts, columns, running balance), not from one bank's template.
const Parser = (() => {
  const MON = {jan:1,feb:2,mar:3,mac:3,apr:4,may:5,mei:5,jun:6,jul:7,julai:7,aug:8,ogo:8,ogos:8,sep:9,sept:9,oct:10,okt:10,nov:11,dec:12,dis:12};
  const MONEY = /^[+-]?(?:RM|MYR)?[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)?\.\d{2}(?:[+-]|CR|DR|DB|OD)?$/i;
  const OPENING = /(beginning|opening|previous|brought\s*forward|balance\s*b\/?f|b\/f|baki\s*(awal|permulaan|dibawa|b\/f|terdahulu)|last\s*statement)/i;
  const STOP = /(ending|closing)\s*balance|baki\s*(akhir|penutup|legar)|balance\s*c\/?f|carried\s*forward|total\s*(debit|credit|withdrawal|deposit)|jumlah|ledger\s*balance|(?:^|\s)page\s*\d|muka\s*surat|perhation|perhatian|\bnote\b.*:|nota\s*:|end of statement|thank you|this is a computer|please (notify|examine|note)|deposit insurance|\bpidm\b|statement date|account (no|number|summary)|no\.? akaun|tarikh penyata|continue(d)? (on|next)/i;
  const TOTAL = /^\s*(grand\s+)?(total|jumlah)\b/i;
  const p2 = n => String(n).padStart(2, '0');

  // Reads a date at the start of a list of words. Returns {d,m,y,used} with y undefined when not printed.
  function readDate(words) {
    const w0 = words[0] || '';
    let m = w0.match(/^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{4}|\d{2}))?$/);
    if (m) return ok(+m[1], +m[2], m[3], 1);
    m = w0.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return ok(+m[3], +m[2], m[1], 1);
    m = w0.match(/^(\d{1,2})[\/\- ]?([A-Za-z]{3,5})[\/\- ]?(\d{4}|\d{2})?$/);
    if (m && MON[m[2].toLowerCase()]) {
      let y = m[3], used = 1;
      if (!y && /^\d{4}$/.test(words[1] || '') && +words[1] > 2000 && +words[1] < 2100) { y = words[1]; used = 2; }
      return ok(+m[1], MON[m[2].toLowerCase()], y, used);
    }
    if (/^\d{1,2}$/.test(w0) && MON[(words[1] || '').toLowerCase()]) {
      let y, used = 2;
      if (/^20\d{2}$/.test(words[2] || '')) { y = words[2]; used = 3; }
      return ok(+w0, MON[words[1].toLowerCase()], y, used);
    }
    return null;
    function ok(d, mo, y, used) {
      if (d < 1 || d > 31 || mo < 1 || mo > 12) return null;
      y = y ? (+y < 100 ? 2000 + +y : +y) : undefined;
      if (y && (y < 2005 || y > 2100)) return null;
      return {d, m: mo, y, used};
    }
  }

  function readMoney(s) {
    if (!MONEY.test(s)) return null;
    const neg = /^-|-$|^(RM|MYR)-/i.test(s) || /(DR|DB|OD)$/i.test(s), pos = /^\+|\+$|CR$/i.test(s);
    return {v: Math.round(parseFloat(s.replace(/[^\d.]/g, '')) * 100), sign: neg ? -1 : pos ? 1 : 0};
  }

  // items: [{s, x, y, w, page}] -> lines of words, top to bottom
  function toLines(items) {
    const words = [];
    for (const it of items) {
      const per = it.s.length ? it.w / it.s.length : 0;
      for (const m of it.s.matchAll(/\S+/g)) words.push({s: m[0], x: it.x + m.index * per, x2: it.x + (m.index + m[0].length) * per, y: it.y, page: it.page});
    }
    words.sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
    const lines = [];
    for (const w of words) {
      const l = lines[lines.length - 1];
      if (l && l.page === w.page && Math.abs(l.y - w.y) <= 2.5) l.words.push(w);
      else lines.push({page: w.page, y: w.y, words: [w]});
    }
    for (const l of lines) {
      l.words.sort((a, b) => a.x - b.x);
      // join a loose sign, RM, CR or DR to the amount beside it
      const out = [];
      for (const w of l.words) {
        const p = out[out.length - 1];
        const near = p && w.x - p.x2 < 12;
        if (near && /^[+-]$/.test(w.s) && readMoney(p.s) && !readMoney(p.s).sign) { p.s += w.s; p.x2 = w.x2; }
        else if (near && /^(CR|DR)$/i.test(w.s) && readMoney(p.s)) { p.s += w.s; p.x2 = w.x2; }
        else if (near && /^([+-]|RM|MYR|[+-]RM)$/i.test(p.s) && readMoney(w.s)) { p.s += w.s; p.x2 = w.x2; }
        else out.push({...w});
      }
      l.words = out;
      l.text = out.map(w => w.s).join(' ');
    }
    return lines;
  }

  // Finds the x positions of the money columns from the table heading.
  function headings(lines) {
    const cols = {};
    const find = (l, re) => l.words.find(w => re.test(w.s));
    for (let i = 0; i < lines.length; i++) {
      const near = lines.slice(Math.max(0, i - 2), i + 3).filter(l => l.page === lines[i].page && Math.abs(l.y - lines[i].y) < 32);
      const all = near.map(l => l.text).join(' ');
      if (!/balance|baki/i.test(all) || !/date|tarikh/i.test(all) || !/(debit|withdraw|credit|deposit|amount|amaun|keluar|masuk|money)/i.test(all)) continue;
      if (near.some(l => l.words.filter(w => readMoney(w.s)).length)) { if (!find(lines[i], /balance|baki/i)) continue; }
      for (const l of near) {
        const set = (k, re) => { const w = find(l, re); if (w && cols[k] == null) cols[k] = (w.x + w.x2) / 2; };
        set('out', /^(debit|withdrawals?|pengeluaran|keluar|out)\b/i); set('in', /^(credit|kredit|deposits?|simpanan|masuk|in)\b/i);
        set('amt', /^(amount|amaun|jumlah)/i); set('bal', /^(balance|baki)/i);
      }
      if (cols.bal != null && (cols.out != null || cols.amt != null || cols.in != null)) return cols;
    }
    return cols;
  }

  function statementDate(lines) {
    const seen = [];
    lines.forEach((l, i) => {
      const w = l.words.map(x => x.s);
      const label = /statement|penyata|as at|period|tempoh|date/i.test(l.text) || /statement date|tarikh penyata|penyata/i.test(lines[i - 1]?.text || '');
      for (let k = 0; k < w.length; k++) { const d = readDate(w.slice(k)); if (d && d.y) seen.push({...d, label}); }
    });
    const pick = seen.filter(s => s.label), from = pick.length ? pick : seen;
    from.sort((a, b) => b.y - a.y || b.m - a.m || b.d - a.d);
    return from[0] || null;
  }

  function parse(items, today = new Date()) {
    const lines = toLines(items), cols = headings(lines), sd = statementDate(lines);
    const ref = sd || {y: today.getFullYear(), m: today.getMonth() + 1};
    const rows = [];
    let totals = null, cur = null, opening = null, lastDate = null, gap = 0, gapId = 0;
    const close = () => { if (cur && cur.money.length) rows.push(cur); cur = null; };
    const rightEdge = cols.out ?? cols.amt ?? cols.in ?? Infinity;

    for (const l of lines) {
      const ws = l.words.map(w => w.s);
      let start = 0, date = readDate(ws);
      // some banks number their rows before the date
      if (!date && /^\d{1,4}$/.test(ws[0] || '') && readDate(ws.slice(1))) { date = readDate(ws.slice(1)); start = 1; }
      const money = l.words.slice(start + (date ? date.used : 0)).filter(w => readMoney(w.s)).map(w => ({...readMoney(w.s), x: (w.x + w.x2) / 2}));
      if (OPENING.test(l.text) && money.length) { if (opening == null) { const m = money[money.length - 1]; opening = m.v * (m.sign < 0 ? -1 : 1); } close(); if (date) lastDate = date; continue; }
      if (!date && TOTAL.test(l.text)) { if (money.length >= 2 && cols.out != null && cols.in != null && cols.out < cols.in) totals = {out: money[0].v, in: money[1].v}; close(); continue; }
      if (STOP.test(l.text) || (/date|tarikh/i.test(l.text) && /balance|baki|description|butir|amount/i.test(l.text) && !money.length)) { close(); continue; }
      const text = l.words.slice(start + (date ? date.used : 0)).filter(w => !readMoney(w.s));
      if (date) {
        close();
        // a second date is the posting date
        const again = readDate(text.map(w => w.s)); if (again) text.splice(0, again.used);
        cur = {date, desc: text.length ? [text.map(w => w.s).join(' ')] : [], money, page: l.page, y: l.y}; cur.id = [...cur.desc];
        lastDate = date; gap = gapId = 0;
      } else if (cur || (lastDate && money.length >= 2 && cols.bal != null)) {
        if (money.length && cur && cur.money.length && money.length >= 2 && cols.bal != null) {
          close(); // several transactions printed under one date
          cur = {date: lastDate, desc: [], id: [], money, page: l.page, y: l.y}; gap = gapId = 0;
        } else if (!cur) { cur = {date: lastDate, desc: [], id: [], money, page: l.page, y: l.y}; gap = gapId = 0; }
        else if (money.length && !cur.money.length) cur.money = money;
        else if (cur.page !== l.page || cur.y - l.y > 26 || money.length) { if (cur.money.length) { close(); continue; } }
        cur.y = l.y; cur.page = l.page;
        // the receiver's name can sit in a details column to the right of the balance
        const join = ws => ws.map(w => w.s).join(' ').trim(), t = join(text.filter(w => w.x < rightEdge + 20 || w.x > (cols.bal ?? Infinity) + 20));
        if (t && ++gap <= 6) cur.desc.push(t);
        // ids keep using only the left columns, so statements saved by the first version still match
        const u = join(text.filter(w => w.x < rightEdge + 20)); if (u && ++gapId <= 6) cur.id.push(u);
      }
    }
    close();

    // money cells -> amount and balance
    for (const r of rows) {
      let m = r.money;
      if (m.length > 1 && (cols.bal != null || rows.filter(q => q.money.length > 1).length > rows.length / 2)) { const b = m[m.length - 1]; r.bal = b.v * (b.sign < 0 ? -1 : 1); m = m.slice(0, -1); }
      const live = m.filter(a => a.v); r.a = live[0] || m[0]; r.amt = r.a.v; r.sign = r.a.sign;
      if (cols.out != null && cols.in != null) r.col = Math.abs(r.a.x - cols.out) <= Math.abs(r.a.x - cols.in) ? -1 : 1;
    }
    const list = rows.filter(r => r.amt > 0);

    // the running balance says for certain whether money went in or out
    const hits = rev => list.filter((r, i) => { const p = list[i + (rev ? 1 : -1)]; const pb = p ? p.bal : (rev ? null : opening); return pb != null && r.bal != null && Math.abs(r.bal - pb) === r.amt; }).length;
    const rev = hits(true) > hits(false);
    let checked = 0, checkable = 0;
    list.forEach((r, i) => {
      const p = list[i + (rev ? 1 : -1)], pb = p ? p.bal : (rev ? null : opening);
      const delta = pb != null && r.bal != null ? r.bal - pb : null;
      if (delta != null) checkable++;
      if (delta != null && Math.abs(delta) === r.amt) { r.dir = delta > 0 ? 1 : -1; r.sure = true; checked++; }
      else if (r.sign) r.dir = r.sign;
      else if (r.col) r.dir = r.col;
      else r.dir = /\b(cr|credit|deposit|received|fr a\/c|from a\/c|masuk|salary|refund|dividend|profit|hibah|interest)\b/i.test(r.desc.join(' ')) ? 1 : -1;
    });

    // The account holder's name is printed above the table. Where it is also the receiver, store "(me)" instead.
    const at = lines.findIndex(l => readDate(l.words.map(w => w.s)) && l.words.some(w => readMoney(w.s)));
    const top = lines.slice(0, Math.max(0, at)).map(l => l.text.toUpperCase());
    const ends = list.flatMap(r => r.desc.slice(1).map(s => s.replace(/^\S*\d\S*\s+/, '').toUpperCase())).filter(s => /^[A-Z][A-Z@'.\/\- ]+ [A-Z@'.\/\- ]+$/.test(s) && !/\b(PAYMENT|TRANSFER|BANK)\b/.test(s));
    const me = ends.find(s => top.some(t => t === s || t.startsWith(s + ' ') || t.endsWith(' ' + s)));
    const holder = me && new RegExp(me.replace(/[^A-Z0-9 ]/g, '\\$&'), 'gi');
    const count = {}, txns = list.map(r => {
      let y = r.date.y;
      if (!y) y = r.date.m > ref.m ? ref.y - 1 : ref.y;
      const d = `${y}-${p2(r.date.m)}-${p2(r.date.d)}`;
      const raw = r.desc.map(s => holder ? s.replace(holder, '(me)') : s).join(' | ').slice(0, 220);
      const key = [d, r.dir, r.amt, r.bal ?? '', r.id.join(' | ').slice(0, 220)].join('~');
      count[key] = (count[key] || 0) + 1;
      return {id: hash(key + '~' + count[key]), d, a: r.dir * r.amt, r: raw, ...(r.bal != null ? {b: r.bal} : {})};
    });
    if (rev) txns.reverse(); // always oldest first, so the last balance is the closing one
    const sum = s => txns.reduce((n, t) => t.a * s > 0 ? n + t.a * s : n, 0);
    const totalsOk = totals ? totals.out === sum(-1) && totals.in === sum(1) : null;
    return {txns, checked, checkable, totalsOk, lines: lines.length};
  }

  function hash(s) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return ((b >>> 0).toString(36) + (a >>> 0).toString(36));
  }

  return {parse, hash};
})();
if (typeof module !== 'undefined') module.exports = Parser;
