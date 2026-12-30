// Categories, and the rules that guess one from the receiver's name.
// kind: spend = real spending, move = money that only changes hands, in = cash in
const CATS = [
  ['food', 'Food & drinks', 'spend'], ['groceries', 'Groceries', 'spend'], ['shopping', 'Online shopping', 'spend'], ['stores', 'Shops', 'spend'],
  ['tng', 'TNG transfer', 'spend'], ['grabpay', 'GrabPay top-up', 'spend'], ['transport', 'Transport', 'spend'], ['exam', 'Exam & study', 'spend'], ['bills', 'Phone & bills', 'spend'],
  ['health', 'Health', 'spend'], ['subs', 'Apps & subscriptions', 'spend'], ['fun', 'Entertainment', 'spend'], ['people', 'Paid to a person', 'spend'], ['cash', 'Cash withdrawal', 'spend'],
  ['fees', 'Bank fees', 'spend'], ['other', 'Other', 'spend'], ['tomom', 'Sent to Mom', 'move'], ['own', 'My own accounts', 'move'],
  ['scholar', 'Scholarship', 'in'], ['frommom', 'Weekly from Mom', 'in'], ['refund', 'Refund', 'in'], ['income', 'Other cash in', 'in'], ['unknown', 'Unknown', 'any'],
].map(([id, name, kind]) => ({id, name, kind}));
const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));

// The person's own changes to the list, kept in settings as [{id, name, art, kind, off, to}].
// An entry with a built-in id renames it. `off` hides a category and `to` says where its payments show instead,
// so nothing saved on a payment is ever rewritten and a removed category can come back.
const Cats = (() => {
  const BASE = CATS.map((c, i) => ({...c, raw: c.name, art: c.id, i}));
  // the app counts these ones specially, so they can be renamed but not removed
  const FIXED = new Set(['tng', 'tomom', 'own', 'scholar', 'frommom', 'refund', 'income', 'unknown']);
  const safe = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const mix = id => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  let every = BASE;
  function apply(edits = []) {
    const by = new Map(edits.map(e => [e.id, e]));
    every = [...BASE.map(c => ({...c})), ...edits.filter(e => !BASE.some(b => b.id === e.id)).map(e => ({id: e.id, raw: e.name || 'My category', kind: e.kind === 'in' ? 'in' : 'spend', art: e.art, i: mix(e.id), mine: true}))];
    for (const c of every) { const e = by.get(c.id) || {}; if (e.name) c.raw = e.name; if (e.art) c.art = e.art; c.off = !!e.off && !FIXED.has(c.id); c.to = e.to; c.name = safe(c.raw); }
    const live = every.filter(c => !c.off), own = live.filter(c => c.mine), last = live.findIndex(c => c.id === 'other' || c.kind === 'move');
    CATS.length = 0; CATS.push(...live.slice(0, last).filter(c => !c.mine), ...own.filter(c => c.kind === 'spend'), ...live.slice(last).filter(c => !c.mine && c.id !== 'unknown'), ...own.filter(c => c.kind === 'in'), live.find(c => c.id === 'unknown'));
    for (const k in CAT) delete CAT[k]; for (const c of CATS) CAT[c.id] = c;
  }
  // which category a payment shows under; empty when the id means nothing
  function live(id) { for (let n = 0; id && n < 30; n++) { if (Object.hasOwn(CAT, id)) return id; const c = every.find(x => x.id === id); if (!c) return ''; id = c.to || 'unknown'; } return id ? 'unknown' : ''; }
  return {apply, live, original: id => BASE.find(c => c.id === id)?.name, fixed: id => FIXED.has(id), get removed() { return every.filter(c => c.off); }};
})();

const Sorter = (() => {
  // First match wins, so the specific names come before the general words.
  const OUT = [
    ['fees', /service charge|annual fee|debit card fee|card fee|\bcaj\b|stamp duty|commission|atm fee|\bsst\b/],
    ['cash', /cash withdrawal|atm withdrawal|withdrawal atm|\batm\b|pengeluaran tunai|cash wdl/],
    ['grabpay', /grab ?pay/],
    ['subs', /cursor|hostinger|apple\.com|icloud|google|openai|chatgpt|anthropic|claude|netflix|spotify|youtube|disney|canva|notion|github|microsoft|adobe|namecheap|godaddy|patreon|discord|viu\b|iqiyi/],
    ['food', /tao ?bin\b|grab ?food|food ?panda|shopee ?food/],
    ['tng', /touch ?n ?go|touch and go|\btng\b|tngdmy|tngd|tng digital/],
    ['exam', /exam|peperiksaan|ielts|toefl|\bmuet\b|\bspm\b|british council|cambridge|pearson|\bacca\b|\bsat\b|college ?board|universit|\buni\b|kolej|college|school|sekolah|academy|akademi|institut|tuition|tuisyen|yuran|bookstore|bookshop|popular book|kinokuniya|mph book|stationer|printing|photostat|udemy|coursera|\bupm\b|\bukm\b|\butm\b|\buitm\b|unimas|taylor|sunway edu|\binti\b/],
    ['shopping', /shopee|lazada|tik ?tok|shein|temu|taobao|zalora|amazon|ali ?express|alipay|carousell|\bpgmall\b/],
    ['bills', /maxis|celcom|\bdigi\b|celcomdigi|u ?mobile|unifi|\btm\b|yes 4g|yoodo|hotlink|tune ?talk|redone|tenaga|\btnb\b|sarawak energy|sesco|syarikat air|\bair selangor|water board|astro|insurance|insurans|takaful|prudential|\baia\b|great eastern|rent(al)?\b|sewa|\bjmb\b|\bmgmt?\b|condo|residenc|hostel|jompay/],
    ['fun', /steam|playstation|nintendo|tgv|\bgsc\b|golden screen|cinema|mbo |karaoke|concert|ticket|bowling|arcade|\bgym\b|fitness/],
    ['transport', /\bgrab\b|maxim|airasia ?ride|\bride\b|indrive|\bbolt\b|petron|petronas|\bshell\b|\bcaltex\b|\bbhp\b|parking|parkir|\bktm\b|\bktmb\b|rapid ?kl|prasarana|\bmrt\b|\blrt\b|\berl\b|\bbus\b|\bbas\b|airasia|malaysia airlines|batik air|firefly|easybook|redbus|setel|\btaxi\b|\btoll\b|\bplus\b/],
    ['groceries', /aeon|lotus|tesco|giant|mydin|econsave|jaya grocer|village grocer|cold storage|mercato|everrise|ngiu kee|emart|farley|boulevard|servay|99 ?speed|kk (super)?mart|7 ?-? ?eleven|family ?mart|\bmynews\b|cu mart|supermarket|hypermarket|grocer|mini ?mart|pasar|\bmart\b|kedai runcit/],
    ['health', /guardian|watson|caring|big pharmacy|alpro|pharmac|farmasi|clinic|klinik|hospital|dental|pergigian|medical|optic|dr\.? /],
    ['food', /mcdonald|\bmcd\b|\bkfc\b|burger|pizza|domino|subway|starbucks|zus|\bcoffee\b|kopi|chagee|tealive|gong ?cha|mixue|\btea\b|\bteh\b|boba|cafe|café|restoran|restaurant|nasi|\bmee\b|\bmi\b|laksa|kitchen|dapur|food|makan|bakery|bakeri|baker|cake|\broti\b|mamak|kopitiam|kafeteria|cafeteria|canteen|kantin|warung|gerai|bistro|sushi|ramen|korean|bbq|grill|chicken|ayam|satay|dim sum|steamboat|hot ?pot|secret recipe|marrybrown|texas|nando|old ?town|oriental kopi|dessert|ice cream|llao|famous amos|juice|noodle|\brice\b|seafood|marketplace catering|catering/],
    ['stores', /\bkkv\b|uniqlo|\bh ?& ?m\b|cotton on|padini|\bmr\.? ?d\.?i\.?y|\bdiy\b|\beco[- ]?shop|daiso|miniso|kaison|ikea|decathlon|sports direct|\bbata\b|parkson|brands outlet|machines|switch|harvey norman|senheng|boutique|fashion|salon|barber|sephora|laundry|dobi/],
    ['shopping', /ipay88|\brazer\b|billplz|senangpay|toyyib|stripe|paypal|atome|\bspaylater\b|e-?commerce/],
  ];
  const IN = [
    ['frommom', /weekly allowance|duit minggu/],
    ['refund', /drc credit|refund|reversal|bayaran balik|cashback|cash back/],
    ['tng', /tngdmy|touch ?n ?go|\btng\b/],
    ['income', /salary|gaji|profit|hibah|interest|dividend|bonus|cash deposit|\bcdm\b|\bptptn\b/],
  ];
  const COMPANY = /sdn|bhd|berhad|enterprise|ent\b|trading|\bplt\b|\bltd\b|\binc\b|\bshop\b|kedai|store|company|\bco\b|holdings|services|resources|marketing|persatuan|kelab|club|council|majlis|jabatan|\bmart\b|global|\bpay\b|payment|digital|studio|centre|center/i;
  // Tidy names for receivers that banks print in a messy way
  const BRANDS = [[/grab ?pay/, 'GrabPay top-up'], [/grab ?food/, 'GrabFood'], [/\bgrab(\b|\*)/, 'Grab'], [/taobao/, 'Taobao'], [/tao ?bin\b/, 'Tao Bin'], [/\bcursor\b/, 'Cursor'], [/apple\.com/, 'Apple'], [/hostinger/, 'Hostinger'],
    [/shopee ?food/, 'ShopeeFood'], [/shopee/, 'Shopee'], [/lazada/, 'Lazada'], [/tik ?tok/, 'TikTok Shop'], [/shein/, 'Shein'], [/food ?panda/, 'foodpanda'], [/touch ?n ?go|tngdmy|tng digital/, 'Touch \'n Go'], [/netflix/, 'Netflix'], [/spotify/, 'Spotify'], [/\bkkv\b/, 'KKV'], [/weekly allowance/, 'Weekly allowance'], [/hibah/, 'Hibah']];
  // Card machines and banks that stand in for a shop's name tell us nothing about the shop
  const HIDDEN = /mydebit purchase.*(public bank|rhb bank|maybank|\bmbb\b|cimb|hong leong|ambank|bank islam|bsn|global payments|\bghl\b)/i;
  // Words the bank prints around the receiver's name
  const NOISE = /\b(drc|purchase|ibk|mbb|m2u|mae|rpp|ibg|ibft|dnqr|duitnow|qr|pos|fpx|jompay|myde?bit|visa|mastercard|debit|credit|card|sale|sales|purchase|payment|pymt|pay|paid|via|fund|funds|tfr|trf|transfer|transf|instant|interbank|online|e-?banking|internet|mobile|to|from|fr|frm|a\/c|acct|account|pre-?auth|refund|autopay|direct|giro|ref(erence)?|no|cr|dr|txn|transaction|pindahan|bayaran|kepada|daripada|esi|other|others|recipient|third|party|3rd|own|bank|wallet|ewallet|e-wallet|dana)\b\.?/gi;
  const GENERIC = /^(fund transfer|transfer|payment|gift|food|others?|bayar|test|na|nil|-|qr payment|sales?)$/i;

  const clean = s => s.replace(/[*_]+/g, ' ').replace(NOISE, ' ').replace(/\b[A-Z]{0,4}\d{5,}[A-Z\d]*\b/gi, ' ').replace(/\b[a-f\d]{12,}\b/gi, ' ').replace(/(^|\s)[\/\-.,:&#()]+(?=\s|$)/g, ' ').replace(/\b\d+\b(?!\s*(speed|eleven))/gi, ' ').replace(/\s*[\/\-:,]+\s*$/g, '').replace(/^\s*[\/\-:,]+\s*/, '').replace(/\s+/g, ' ').trim();
  const good = s => (s.match(/[a-zÀ-ÿ\u4e00-\u9fff]/gi) || []).length >= 3 && !GENERIC.test(s);

  // The receiver is the first printed line that still says something once the bank's own words are gone.
  function payee(raw) {
    const low = String(raw).toLowerCase(), b = BRANDS.find(([re]) => re.test(low));
    if (b) return b[1];
    if (/\(me\)/.test(low)) return /\bqr\b/.test(low) ? 'My e-wallet (QR)' : 'My own account';
    let parts = String(raw).split('|').map(s => s.trim()).filter(Boolean);
    if (HIDDEN.test(parts[0])) parts = parts.slice(1); // the shop is on the line below the card machine's bank
    const done = parts.map(clean);
    const starred = parts.findIndex((p, i) => /\*\s*$/.test(p) && good(done[i]));
    // with a DuitNow reference, the note comes first and the name after it
    const i = starred >= 0 ? starred : /\d{8}[a-z]{8}\d{3}/i.test(raw) ? done.findLastIndex(good) : done.findIndex(good);
    return i < 0 ? '' : title(done[i]);
  }
  const KEEP = /^(tng|kfc|cimb|rhb|tnb|tm|kk|cu|aeon|mph|diy|gsc|tgv|mrt|lrt|ktm|bhp|ielts|muet|spm|qr|upm|ukm|utm|uitm|bbq|acca|mcd|seb|aia|atm)$/i;
  const title = s => s.split(' ').map(w => KEEP.test(w) ? w.toUpperCase() : /[a-z]/.test(w) && /[A-Z]/.test(w) ? w : w.toLowerCase().replace(/(^|[\-\/.(&'])([a-z])/g, (m, a, b) => a + b.toUpperCase())).join(' ').slice(0, 48);

  // What to show when the statement gives no receiver
  function label(raw) {
    if (/\bqr\b/i.test(raw)) return 'QR payment';
    if (/mydebit|my debit|drc debit|\bpos\b|visa|mastercard/i.test(raw)) return 'Card payment';
    if (/transfer|tfr|trf|duitnow/i.test(raw)) return 'Transfer';
    return 'No name on statement';
  }

  const words = s => String(s || '').toLowerCase().split(',').map(x => x.replace(/\s+/g, ' ').trim()).filter(x => x.length >= 3);
  function guess(raw, amount, set) {
    const all = ' ' + String(raw).toLowerCase().replace(/[|*_]/g, ' ').replace(/\s+/g, ' ') + ' ', squash = all.replace(/ /g, '');
    const has = list => words(list).some(n => all.includes(n) || (n.length >= 8 && squash.includes(n.replace(/ /g, ''))));
    if (amount > 0) {
      if (has(set.sponsor)) return 'scholar';
      if (has(set.mom)) return 'frommom';
      for (const [c, re] of IN) if (re.test(all)) return c;
      if (/\(me\)/.test(all)) return 'own';
      return payee(raw) ? 'income' : 'unknown';
    }
    if (has(set.mom)) return 'tomom';
    if (/\(me\)/.test(all)) return /\bqr\b/.test(all) ? 'tng' : 'own';
    if (has(set.own)) return 'own';
    for (const [c, re] of OUT) if (re.test(all)) return c;
    const who = payee(raw);
    if (who && !COMPANY.test(raw) && !/\bqr\b|\bpos\b|sale debit|mydebit|my debit/.test(all) && (/\b(bin|binti|bt|bte|a\/l|a\/p|anak|ak)\b/.test(all) || (/transfer|tfr|trf|duitnow/.test(all) && who.split(' ').length >= 2))) return 'people';
    return 'unknown';
  }
  const key = (raw, amount) => { const p = payee(raw).toLowerCase(); return p ? (amount > 0 ? 'in:' : 'out:') + p : ''; };
  return {guess, payee, key, label};
})();
if (typeof module !== 'undefined') module.exports = {CATS, CAT, Sorter};
