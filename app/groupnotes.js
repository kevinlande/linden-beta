// Linden Beta: notes on a static group as a whole (kept in LibLande/group-notes.json, as a .bib's groups have no place for them): the line above a group's publications, its notes in the details pane, and choosing whose notes show, a paper's or a group's it's in, in the details and beside the paper.
// (One of the app's scripts, which share one scope, loaded in order by
// index.html: files, library, apa, csl, marks, reader, figures, save, contents, bookmarks, pdflib, editing, cite, ownstyle, notes, citecheck, newpapers, ocr, split, addpages, outline, findpdf, titlesearch, typed, keywords, chapters, related, marksindex, inbox, groupnotes, trash, reviews, citecard, citein, commentsview, abstract, pdfmatch, tour, tryit, start.)
'use strict';
(self.LIBLANDE_PARTS = self.LIBLANDE_PARTS || {})['app/groupnotes.js'] = '2027-01-02.02';
/* ------------------------------------------------------------ group notes */
// A group stands in for a publication where notes are shown and saved
// (notes.js): an entry with gnote, its name, and a key starting gn:. So it
// has the same editor, Cite, pop-out and saving as a paper's notes.
//
// Each group's notes: { id: library|name, lib, name, md, at, by (the device
// that wrote them), base (when what they were written over was from) }, or
// gone: 1 once the group's deleted or renamed. Kept here at once, sent a
// moment later, the latest kept; but written over by two devices apart,
// both are kept, joined (putGroupNotes in pages/edits.js).
const GN_PRE = 'gn:';
const GN = { items: store.get('groupNotes', {}), pending: store.get('groupNotesPending', {}), held: new Map(), busy: null, timer: 0, loadedAt: 0, stamp: '',
  open: null, pane: '', reader: '' };
const gnDevice = () => { let d = store.get('gnDevice', ''); if (!d) { d = Math.random().toString(36).slice(2, 10); store.set('gnDevice', d); } return d; };
// (The library open: two can each have a group of the same name.)
const gnLib = () => (LIBS.current && LIBS.current.bibId) || store.get('gnLib', '');
const gnId = name => gnLib() + '|' + name;
const gnItem = name => { const x = GN.items[gnId(name)]; return x && !x.gone ? x : null; };
const gnMd = name => { const x = gnItem(name); return x ? String(x.md || '') : ''; };
const gnGroup = name => GROUPS.find(g => g.name === name && !(gs && g === readingGroup())) || null;
const gnEntry = name => ({ k: GN_PRE + name, gnote: name, t: 'group', f: { title: name }, a: [], e: [], files: null });
const gnByKey = k => (String(k || '').startsWith(GN_PRE) && gnGroup(k.slice(GN_PRE.length)) ? gnEntry(k.slice(GN_PRE.length)) : null);
// (The groups a paper's in; and those with notes, or whose notes are open.)
const gnOf = e => (gs && gnLib() && e && !e.ib && !e.inbox && !e.review && !e.gnote ? GROUPS.filter(g => gnGroup(g.name) === g && g.items.some(x => x.k === e.k)).map(g => g.name) : []);
const gnWith = e => gnOf(e).filter(n => gnMd(n).trim() || n === GN.pane);
const gnCount = name => { const n = ((gnGroup(name) || {}).items || []).length; return n.toLocaleString() + (n === 1 ? ' publication' : ' publications'); };

/* ---- kept in Drive */
function gnStore() { store.set('groupNotes', GN.items); store.set('groupNotesPending', GN.pending); }
function gnPut(x) {
  const was = GN.items[x.id], wait = GN.pending[x.id];
  // (What it was written over: as last had from Drive, or as shown in an
  // editor since changed elsewhere.)
  x.base = wait ? wait.base : GN.held.has(x.id) ? GN.held.get(x.id) : (was && was.at) || 0;
  GN.held.delete(x.id);
  x.at = Math.max(Date.now(), ((was && was.at) || 0) + 1);
  x.by = gnDevice();
  GN.items[x.id] = GN.pending[x.id] = x;
  gnStore();
  gnSendSoon();
}
function gnSet(name, md) {
  if (!gnLib() || md === gnMd(name).trim()) return;
  const had = !!gnMd(name).trim();
  gnPut({ id: gnId(name), lib: gnLib(), name, md });
  if (had !== !!md) renderGroups();
  renderGnBar();
}
function gnSendSoon() { clearTimeout(GN.timer); GN.timer = setTimeout(gnSend, 600); }
async function gnSend() {
  if (!gs || isOffline()) return;
  if (GN.busy) { await GN.busy; }
  const items = GN.pending;
  if (GN.busy || !Object.keys(items).length) return;
  GN.pending = {};
  gnStore();
  GN.busy = callServer('putGroupNotes', { items }).then(gnMerge, () => {
    // (Not sent: kept, with what's been changed since written over the same.)
    Object.entries(items).forEach(([id, x]) => { if (!GN.pending[id]) GN.pending[id] = x; else GN.pending[id].base = x.base; });
    gnStore();
  }).finally(() => { GN.busy = null; });
  await GN.busy;
}
window.addEventListener('online', gnSendSoon);
window.addEventListener('liblande-reach', ev => { if (ev.detail && ev.detail.ok) gnSendSoon(); });
function gnMerge(r) {
  const changed = [];
  Object.entries((r && r.items) || {}).forEach(([id, x]) => {
    const mine = GN.items[id];
    // (One waiting to go here: joined with it there, as it's sent.)
    if (!x || GN.pending[id] || (mine && (mine.at || 0) >= (x.at || 0))) return;
    const same = !!mine && !mine.gone === !x.gone && mine.md === x.md;
    GN.items[id] = x;
    if (!same) changed.push([x, (mine && mine.at) || 0]);
  });
  gnStore();
  if (!changed.length) return;
  changed.forEach(([x, was]) => { if (x.lib === gnLib()) gnShown(x, was); });
  if (!ENTRIES.length) return;
  renderGroups();
  renderGnBar();
}
// Changed on another device while they're open here: shown as they are now;
// or, if they're being changed here too, left, and joined as they're saved.
function gnShown(x, was) {
  document.querySelectorAll('.notes-rich[data-notes-key]').forEach(ed => {
    if (ed.dataset.notesKey !== GN_PRE + x.name) return;
    if (ed._was != null && htmlToMd(ed) !== ed._was) { if (!GN.held.has(x.id)) GN.held.set(x.id, was); return; }
    const s = getSelection(), at = document.activeElement === ed && s.rangeCount && ed.contains(s.anchorNode) ? nvOffset(ed, s.getRangeAt(0)) : -1;
    ed.innerHTML = mdToHtml(x.gone ? '' : x.md) || '<p><br></p>';
    nvEmpty(ed);
    inkFigs(ed);
    ed._was = htmlToMd(ed);
    if (at >= 0) { s.removeAllRanges(); s.addRange(nvAtOffset(ed, Math.min(at, ed.textContent.length))); }
  });
}
function gnLoad(force) {
  if (!gs || (!force && Date.now() - GN.loadedAt < 60 * 1000)) return Promise.resolve();
  GN.loadedAt = Date.now();
  return Promise.resolve().then(() => callServer('getGroupNotes', force ? '' : GN.stamp)).then(r => { gnMerge(r); GN.stamp = (r && r.stamp) || ''; }, () => {}).then(gnSendSoon);
}
// (The library that's open, known: kept for the next opening offline.)
function gnLibNow() {
  if (!LIBS.current || !LIBS.current.bibId) return;
  store.set('gnLib', LIBS.current.bibId);
  if (ENTRIES.length) { renderGnBar(); sizeList(); }
}
// The group renamed: its notes go with it (and any kept under the new name,
// from a group once called that, after them). Deleted: put away, for Undo.
function gnRename(name, to) {
  const x = gnItem(name);
  ['open', 'pane', 'reader'].forEach(k => { if (GN[k] === name) GN[k] = to; });
  if (!x) return;
  const old = gnMd(to).trim();
  gnPut(Object.assign({}, x, { gone: 1 }));
  gnPut({ id: gnId(to), lib: gnLib(), name: to, md: [x.md, old].filter(Boolean).join('\n\n') });
}
function gnGone(name) {
  const x = gnItem(name);
  if (!x) return null;
  gnPut(Object.assign({}, x, { gone: 1 }));
  return () => { const y = Object.assign({}, GN.items[x.id]); delete y.gone; gnPut(y); };
}

/* ---- in the library */
// The group whose publications are listed (for its line and its notes).
const gnHere = () => { const n = gs && gnLib() && String(state.group).startsWith('s:') ? state.group.slice(2) : ''; return n && gnGroup(n) ? n : ''; };
// Its own notes in the details pane, rather than a publication.
const gnOpen = () => !!GN.open && GN.open === gnHere() && !state.selKey && !state.picking;
function renderGnBar() {
  const bar = $('#gnBar'), name = gnHere();
  bar.hidden = !name || state.picking;
  if (bar.hidden) return;
  // (On one line: its first words, without the marks of formatting.)
  const words = notesPlain(gnMd(name)).split('\n').map(l => l.replace(/^\s*(#{1,6}|>|[-*]|\d+\.)\s+/, '').trim()).filter(Boolean).slice(0, 6)
    .map((l, i, all) => (i < all.length - 1 && !/[.!?:;,]$/.test(l) ? l + '.' : l)).join(' ').replace(/\]\([^)]*\)/g, '').replace(/[*_\[\]]/g, '').slice(0, 300);
  const h = NOTE_ICON + (words ? '<b>Group notes</b><span>' + esc(words) + '</span>' : '<span>Add notes on this group</span>');
  if (bar.gnHtml !== h) { bar.innerHTML = h; bar.gnHtml = h; }
  bar.setAttribute('aria-pressed', String(gnOpen()));
}
function gnShow(name) {
  if (state.picking) setPicking(false);
  if (state.group !== 's:' + name) setGroup('s:' + name);
  GN.open = name;
  state.selKey = null;
  paint();
  if (phoneMQ.matches) go('detail'); else renderDetail();
  renderGnBar();
  const box = detailEl.querySelector('[data-nv-box]');
  // (Nothing written yet: ready to type. On a touch screen, by a tap.)
  if (box && !gnMd(name).trim() && !coarseMQ.matches) box.focus({ preventScroll: true });
}
$('#gnBar').addEventListener('click', () => { const n = gnHere(); if (n) gnShow(n); });
function gnPaneDraw() {
  const e = gnEntry(GN.open);
  detailEl.innerHTML = '<div class="d-inner gn-pane"><div class="d-kicker"><span class="d-type">Static group \u00b7 ' + esc(gnCount(GN.open)) + '</span></div><h2 class="d-title">' + esc(GN.open) + '</h2>' + notesBoxHTML(e, 'Notes on the group', '') + '</div>';
  detailEl.dataset.wide = '';
  notesMount(e);
}

/* ---- whose notes: the paper's, or a group's */
// In the details pane (gnPaneOf) and beside the paper in the reader (rnEntry).
const gnPaneOf = e => (e && GN.pane && gnWith(e).includes(GN.pane) ? GN.pane : '');
// (Whose notes the details' box should have now.)
function gnBoxKey() {
  if (gnOpen()) return GN_PRE + GN.open;
  const g = gnPaneOf(BYKEY.get(state.selKey));
  return g ? GN_PRE + g : state.selKey;
}
function rnEntry() {
  const e = notesEntry();
  return e && GN.reader && gnOf(e).includes(GN.reader) ? gnEntry(GN.reader) : e;
}
const gnWhose = e => (e && e.gnote ? 'the notes on \u201c' + e.gnote + '\u201d' : 'your notes');
// The button that says which, and opens the choice.
function gnPick(list, now, where) {
  if (!list.length) return '';
  return '<button type="button" class="gn-which" data-gn-which="' + where + '" aria-haspopup="menu" aria-expanded="false" title="Whose notes: this paper\u2019s, or a group\u2019s">' +
    (now ? ICON.folder : NOTE_ICON) + '<span>' + (now ? esc(now) : 'This paper') + '</span>' + ICON.chev + '</button>';
}
document.addEventListener('mousedown', ev => { if (ev.target.closest && ev.target.closest('[data-gn-which]')) ev.preventDefault(); });
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-gn-which]');
  if (!b) return;
  if (b.getAttribute('aria-expanded') === 'true') { rvMenuClose(true); return; }
  const pane = b.dataset.gnWhich === 'pane', e = pane ? BYKEY.get(state.selKey) : notesEntry();
  if (!e) return;
  const list = pane ? gnWith(e) : gnOf(e), now = pane ? gnPaneOf(e) : (rnEntry().gnote || '');
  rvMenu('gnMenu', 'Whose notes', [{ k: '-', icon: NOTE_ICON, title: 'This paper', checked: !now }, { head: 'Groups it\u2019s in' }]
    .concat(list.map((n, i) => ({ k: String(i), icon: ICON.folder, title: n, sub: gnMd(n).trim() ? '' : 'No notes yet', checked: now === n }))), b, k => {
    const to = k === '-' ? '' : list[+k];
    if (to === now) return;
    if (pane) {
      // (What's in the box kept first, and shown as left if you come back.)
      const box = detailEl.querySelector('[data-nv-box]');
      if (box && box._save) box._save();
      GN.pane = to;
      if (box && box.contains(document.activeElement)) box.blur();
      renderDetail();
    } else {
      rnFlush();
      GN.reader = to;
      rnMount(RN.host, rnEntry(), RN.where);
    }
  }, { btn: b });
});
