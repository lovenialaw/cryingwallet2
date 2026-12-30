// Saves to the viewer's own private space: one document per month, plus one for settings.
// Outside claude.ai it falls back to this browser's storage.
const Store = (() => {
  const LOCAL = 'crying-wallet-1';
  let col = null, docs = {}, mode = 'loading', tell = () => {}, queue = Promise.resolve();
  const emit = () => tell(docs, mode);

  async function start(fn) {
    tell = fn;
    const slow = setTimeout(() => { if (mode === 'loading') { mode = 'slow'; emit(); } }, 10000);
    let db = null, id = null;
    try { if (window.claude?.use) { const [d, u] = await Promise.all([claude.use('db'), claude.use('user')]); db = d; id = u && await u.id(); } } catch (e) {}
    if (!db || !id) {
      clearTimeout(slow);
      try { docs = JSON.parse(localStorage.getItem(LOCAL)) || {}; mode = 'local'; } catch (e) { mode = 'none'; }
      return emit();
    }
    col = db.collection('data/users/' + id);
    col.onSnapshot(s => {
      docs = Object.fromEntries(s.docs.map(d => [d.id, d.data()]));
      // a cached copy may be old, so nothing is written until the store itself has answered
      if (!s.metadata.fromCache) { clearTimeout(slow); mode = 'live'; }
      emit();
    }, () => { clearTimeout(slow); mode = 'lost'; emit(); });
  }

  // One write at a time. `change` gets the newest copy of the document; returning null deletes it.
  function write(id, change) {
    const run = async () => {
      if (mode !== 'live' && mode !== 'local') throw new Error('not ready');
      const next = change(structuredClone(docs[id] || null));
      if (col) {
        const go = () => next ? col.doc(id).set(next) : col.doc(id).delete();
        try { await go(); } catch (e) { if (e?.code !== 'unavailable') throw e; await new Promise(r => setTimeout(r, 600 + Math.random() * 600)); await go(); }
      }
      docs = {...docs}; if (next) docs[id] = next; else delete docs[id];
      if (!col) localStorage.setItem(LOCAL, JSON.stringify(docs));
      emit();
    };
    const p = queue.then(run); queue = p.catch(() => {}); return p;
  }
  return {start, write, get mode() { return mode; }};
})();
