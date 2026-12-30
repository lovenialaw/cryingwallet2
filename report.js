// Turns saved months into a formal A4 PDF. It has its own plain layout, separate from the app's look.
const Report = (() => {
  const INK = [22, 32, 58], GREY = [98, 106, 128], RULE = [203, 208, 220], BAND = [241, 243, 248], L = 18, R = 192, W = R - L;
  const NAMES = {frommom: 'Allowance from family', tomom: 'Transfer to family', own: 'Transfer to own accounts', unknown: 'Uncategorised', tng: 'E-wallet (TNG)', grabpay: 'E-wallet (GrabPay)', refund: 'Refunds', income: 'Other income', people: 'Payments to individuals', scholar: 'Scholarship', stores: 'Retail shops', exam: 'Education and exams', fun: 'Entertainment', other: 'Other expenses'};
  // a name the person chose themselves wins over the formal one
  const label = id => { const c = CAT[id]; return NAMES[id] && Cats.original(id) === c.raw ? NAMES[id] : c.raw; };
  // the PDF's built-in fonts only cover Western European letters
  const plain = s => String(s ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, '-').replace(/[^\x20-\x7e\xa1-\xff]/g, '').replace(/\s+/g, ' ').trim();
  const amt = sen => { const t = (Math.abs(sen) / 100).toLocaleString('en-MY', {minimumFractionDigits: 2, maximumFractionDigits: 2}); return sen < 0 ? `(${t})` : t; };
  const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const mon = ym => `${M[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`, day = d => `${+d.slice(8)} ${M[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`, dayS = d => `${d.slice(8)} ${M[+d.slice(5, 7) - 1].slice(0, 3)} ${d.slice(0, 4)}`;
  const next = ym => { const [y, m] = ym.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; };
  const isBank = t => !!t.r || t.b != null;

  // Every table is built from the bank's own rows so they add up to the statement. Entries typed by hand are listed apart.
  function gather(months, from, to) {
    const keys = Object.keys(months).filter(m => m >= from && m <= to).sort(), rows = [], hand = [], per = [], gaps = [], ins = {}, outs = {};
    for (const ym of keys) {
      const all = months[ym].slice().reverse(), bank = all.filter(isBank); hand.push(...all.filter(t => !isBank(t))); if (!bank.length) continue;
      const first = bank.find(t => t.b != null), last = bank.filter(t => t.b != null).pop(), full = bank.every(t => t.b != null), p = {ym, in: 0, out: 0, open: full ? first.b - first.a : null, close: full ? last.b : null};
      for (const t of bank) { const side = t.a > 0 ? ins : outs, a = Math.abs(t.a); t.a > 0 ? p.in += a : p.out += a; (side[t.cat] ||= {n: 0, a: 0}).n++; side[t.cat].a += a; }
      per.push(p); rows.push(...bank);
    }
    if (per.length) for (let m = per[0].ym; m < per[per.length - 1].ym; m = next(m)) if (!per.some(p => p.ym === m)) gaps.push(m);
    const sort = o => Object.entries(o).sort((x, y) => y[1].a - x[1].a), sum = k => per.reduce((n, p) => n + p[k], 0);
    const joined = per.every((p, i) => p.open != null && (!i || p.open === per[i - 1].close));
    return {per, rows, hand, gaps, ins: sort(ins), outs: sort(outs), in: sum('in'), out: sum('out'), open: per[0]?.open ?? null, close: per[per.length - 1]?.close ?? null, joined, from: keys[0], to: keys[keys.length - 1], unknown: rows.filter(t => t.cat === 'unknown').length};
  }

  function build(jsPDF, g, o) {
    const doc = new jsPDF({unit: 'mm', format: 'a4', compress: true}), num = {halign: 'right'}; let y = 20, sec = 0;
    const font = (size, bold, col = INK) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...col); };
    const room = h => { if (y + h > 274) { doc.addPage(); y = 22; } };
    const title = t => { room(34); font(11.5, true); doc.text(`${++sec}. ${t}`, L, y); y += 3; };
    const table = (head, body, foot, columnStyles, extra = {}) => {
      doc.autoTable({startY: y, head: [head], body, foot: foot ? [foot] : undefined, showFoot: 'lastPage', theme: 'plain', margin: {left: L, right: 210 - R, top: 22, bottom: 24}, rowPageBreak: 'avoid', columnStyles,
        styles: {font: 'helvetica', fontSize: 9, textColor: INK, cellPadding: {top: 1.9, bottom: 1.9, left: 2, right: 2}, lineColor: RULE, lineWidth: {bottom: .15}, overflow: 'linebreak'},
        headStyles: {fillColor: INK, textColor: 255, fontStyle: 'bold', lineWidth: 0}, footStyles: {fillColor: BAND, fontStyle: 'bold', lineWidth: {top: .4}, lineColor: INK},
        didParseCell: c => { const st = columnStyles[c.column.index]; if (c.section !== 'body' && st?.halign) c.cell.styles.halign = st.halign; }, ...extra});
      y = doc.lastAutoTable.finalY + 11;
    };

    // heading
    font(18, true); doc.text('Personal Financial Report', L, y); y += 6.5;
    font(10.5, false, GREY); const span = g.from === g.to ? mon(g.from) : `${mon(g.from)} to ${mon(g.to)}`; doc.text(`Income and expenditure, ${span}`, L, y); y += 5;
    doc.setDrawColor(...INK); doc.setLineWidth(.6); doc.line(L, y, R, y); y += 7;
    const facts = [o.name && ['Prepared by', o.name], o.to && ['Prepared for', o.to], ['Period', span], ['Date prepared', day(o.today)], ['Currency', 'Malaysian ringgit (RM)']].filter(Boolean);
    for (const [k, v] of facts) { font(9.5, false, GREY); doc.text(k, L, y); font(9.5, true); const lines = doc.splitTextToSize(plain(v), W - 36); doc.text(lines, L + 36, y); y += 5.2 * lines.length; }
    y += 3;
    // headline figures
    const box = [['Opening balance', g.open], ['Total cash in', g.in], ['Total cash out', g.out], ['Closing balance', g.close]], bw = W / 4;
    doc.setFillColor(...BAND); doc.rect(L, y, W, 19, 'F');
    box.forEach(([k, v], i) => { const x = L + bw * i + 4; if (i) { doc.setDrawColor(...RULE); doc.setLineWidth(.2); doc.line(L + bw * i, y + 4, L + bw * i, y + 15); } font(8.5, false, GREY); doc.text(k, x, y + 7); font(12.5, true); doc.text(v == null ? '-' : `RM ${amt(v)}`, x, y + 13.8); });
    y += 30;

    title('Monthly summary');
    table(['Month', 'Opening (RM)', 'Cash in (RM)', 'Cash out (RM)', 'Closing (RM)'], g.per.map(p => [mon(p.ym), p.open == null ? '-' : amt(p.open), amt(p.in), amt(p.out), p.close == null ? '-' : amt(p.close)]), ['Total', '', amt(g.in), amt(g.out), ''], {0: {cellWidth: 42}, 1: num, 2: num, 3: num, 4: num});
    const split = (name, first, list, tot) => { if (!list.length) return; title(name); table([first, 'Transactions', 'Amount (RM)', 'Share'], list.map(([k, v]) => [plain(label(k)) || 'Other', v.n, amt(v.a), `${(v.a / tot * 100).toFixed(1)}%`]), ['Total', list.reduce((n, x) => n + x[1].n, 0), amt(tot), '100.0%'], {0: {cellWidth: 84}, 1: num, 2: num, 3: num}); };
    split('Cash in by source', 'Source', g.ins, g.in);
    split('Cash out by category', 'Category', g.outs, g.out);

    if (o.pot) { title(`Scholarship fund as at ${day(o.pot.last)}`); const p = o.pot, line = (k, v) => v ? [[k, amt(v)]] : [];
      table(['Item', 'Amount (RM)'], [...(o.potStart ? [[`Balance held on ${day(o.potStart.date)}`, amt(o.potStart.amt)]] : []), ...line('Scholarship received', p.got), ...line('Released to student', -p.given), ...line('Kept in student\'s bank account', -p.kept)], ['Remaining balance', amt(p.left)], {0: {cellWidth: 110}, 1: num}); }
    if (o.owes?.length) { title(`Amounts owed as at ${day(o.today)}`); table(['Owed to', 'Borrowed (RM)', 'Repaid (RM)', 'Outstanding (RM)', 'Due'], o.owes.map(p => [plain(p.n) || 'Unnamed', amt(p.lent), amt(p.lent - p.left), amt(p.left), p.due ? dayS(p.due) : '-']), ['Total', '', '', amt(o.owes.reduce((n, p) => n + p.left, 0)), ''], {0: {cellWidth: 54}, 1: num, 2: num, 3: num, 4: num}); }
    const io = t => [t.a > 0 ? amt(t.a) : '', t.a < 0 ? amt(-t.a) : ''], what = t => t.name === 'My e-wallet (QR)' ? 'QR transfer' : plain(t.name) || plain(label(t.cat));
    if (g.hand.length) { title('Entries recorded by hand'); table(['Date', 'Description', 'Category', 'Cash in (RM)', 'Cash out (RM)'], g.hand.map(t => [dayS(t.d), what(t), plain(label(t.cat)), ...io(t)]), null, {0: {cellWidth: 24}, 1: {cellWidth: 56}, 3: num, 4: num}); }

    // notes
    const notes = ['Prepared by the account holder from bank account statements. It is not an official bank document and has not been audited.', 'Transactions were grouped into categories by the account holder.'];
    if (g.gaps.length) notes.push(`No statement was included for ${g.gaps.map(mon).join(', ')}.`);
    if (!g.joined && g.per.length > 1) notes.push('Because statements are missing or do not follow on from each other, the opening balance plus total cash in less total cash out may not equal the closing balance.');
    if (g.unknown) notes.push(`${g.unknown} transaction${g.unknown === 1 ? ' is' : 's are'} uncategorised.`);
    if (g.hand.length) notes.push('Entries recorded by hand do not appear on the bank statements and are not included in the totals above.');
    if (o.pot) notes.push('The scholarship fund is held by family and released in regular instalments. Its balance is the account holder\'s own record.');
    font(9, false); const lines = notes.map(n => doc.splitTextToSize(n, W - 6)); room(12 + lines.reduce((n, l) => n + l.length * 4.3 + 1.2, 0)); title('Notes'); y += 3;
    font(9, false, GREY); lines.forEach((l, i) => { font(9, false, GREY); doc.text(`${i + 1}.`, L, y); doc.text(l, L + 6, y); y += l.length * 4.3 + 1.2; });

    if (o.rows) { doc.addPage(); y = 22; font(14, true); doc.text('Appendix: Transaction listing', L, y); y += 5;
      const bal = g.rows.some(t => t.b != null);
      table(['Date', 'Description', 'Category', 'Cash in (RM)', 'Cash out (RM)', ...(bal ? ['Balance (RM)'] : [])], g.rows.map(t => [dayS(t.d), what(t), plain(label(t.cat)), ...io(t), ...(bal ? [t.b == null ? '-' : amt(t.b)] : [])]), ['Total', '', '', amt(g.in), amt(g.out), ...(bal ? [''] : [])], {0: {cellWidth: 21}, 1: {cellWidth: 46}, 2: {cellWidth: 37}, 3: num, 4: num, 5: num}, {styles: {font: 'helvetica', fontSize: 8, textColor: INK, cellPadding: {top: 1.4, bottom: 1.4, left: 1.6, right: 1.6}, lineColor: RULE, lineWidth: {bottom: .15}, overflow: 'linebreak'}}); }

    // footer on every page
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setDrawColor(...RULE); doc.setLineWidth(.2); doc.line(L, 283, R, 283); font(8, false, GREY); doc.text(`Personal Financial Report, ${span}`, L, 288); doc.text(`Page ${i} of ${n}`, R, 288, {align: 'right'}); }
    doc.setProperties({title: `Personal Financial Report, ${span}`, author: plain(o.name)});
    return {blob: doc.output('blob'), file: `Financial report ${g.from === g.to ? mon(g.from) : `${mon(g.from)} to ${mon(g.to)}`}.pdf`, pages: n};
  }
  return {gather, build};
})();
