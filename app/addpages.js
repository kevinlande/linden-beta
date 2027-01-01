// Linden Beta: Add pages: another PDF's pages, or a blank one, put into the paper being read; and its pages moved and deleted.
// (One of the app's scripts, which share one scope, loaded in order by
// index.html: files, library, apa, csl, marks, reader, figures, save, contents, bookmarks, pdflib, editing, cite, ownstyle, notes, citecheck, newpapers, ocr, split, addpages, outline, findpdf, titlesearch, typed, keywords, chapters, related, marksindex, inbox, groupnotes, trash, reviews, citecard, citein, commentsview, abstract, pdfmatch, tour, tryit, start.)
'use strict';
(self.LIBLANDE_PARTS = self.LIBLANDE_PARTS || {})['app/addpages.js'] = '2027-01-01.02';
/* ------------------------------------------------------------ add pages */
// From the + in the Pages tab's "All pages" row (a window: what, which of
// its pages, where), or PDFs dropped among the thumbnails (put in where the
// line shows). Written into the PDF itself, like a turned page (rewritePdf:
// a backup kept, the paper opened again where you were), with Undo.
// What goes by the PDF's own numbers moves with its page: bookmarks, the
// drawings and clippings in your notes and report, the pages read, your
// place. What goes by the printed page ("p. 331" in your notes) is kept by
// writing the paper's page numbers into the PDF as its page labels, the
// pages added being S1, S2... (as a supplement's are), unless they fill a
// gap in the numbers.
const AP = { busy: false, file: null, count: 0, what: 'pdf', all: true, at: 'end', cur: 1, seq: 0, fresh: null, drop: -1 };
const apReady = () => {
  if (!V.doc || !V.file || !V.viewer) return false;
  if (!gs || isOffline()) { toast('Changing a PDF\u2019s pages needs a connection.', 3500); return false; }
  if (AP.busy || ROT.busy || ROT.want.size || SPLIT.busy || V.saving) { toast('Still saving the last change. Try again in a moment.', 3500); return false; }
  return true;
};
async function apCount(file) {
  const lib = await loadPdfJs();
  let doc = null;
  try {
    doc = await openPdf(lib, { data: new Uint8Array(await file.arrayBuffer()) }).promise;
    return doc.numPages;
  } catch (err) {
    throw new Error(/password/i.test(String((err && err.name) + (err && err.message))) ? '\u201c' + file.name + '\u201d is password-protected.' : '\u201c' + file.name + '\u201d couldn\u2019t be read as a PDF.');
  } finally { if (doc) closePdf(doc).catch(() => {}); }
}

/* ---- the window */
const apSeg = (g, label, opts, on) => `<div class="seg ap-seg" role="radiogroup" aria-label="${label}" data-ap="${g}">` +
  opts.map(([k, t]) => `<button type="button" role="radio" data-v="${k}" aria-checked="${k === on}">${t}</button>`).join('') + '</div>';
function openAddPages() {
  if (!apReady()) return;
  const N = V.doc.numPages;
  Object.assign(AP, { file: null, count: 0, what: 'pdf', all: true, at: 'end', cur: V.viewer.currentPageNumber });
  AP.seq++;
  sheet = { mode: 'addpages', fileId: V.file.id };
  showSheet(sheetHead('Add pages', 'Add') +
    `<fieldset class="fld grp-fieldset"><legend>What to add</legend>${apSeg('what', 'What to add', [['pdf', 'Another PDF'], ['blank', 'A blank page']], 'pdf')}</fieldset>` +
    '<div class="ap-file" id="apFile"></div><input type="file" id="apInput" accept="application/pdf,.pdf" hidden>' +
    `<fieldset class="fld grp-fieldset" id="apWhich" hidden><legend>Which of its pages</legend>${apSeg('all', 'Which of its pages', [['all', 'All'], ['some', 'Some']], 'all')}` +
    '<div class="sp-range" id="apRange" hidden><span class="sp-unit">Pages</span><input id="apFrom" type="text" inputmode="numeric" autocomplete="off" aria-label="First page"><span class="sp-of">to</span><input id="apTo" type="text" inputmode="numeric" autocomplete="off" aria-label="Last page"></div></fieldset>' +
    `<fieldset class="fld grp-fieldset"><legend>Where</legend>${apSeg('at', 'Where', [['start', 'At the start'], ...(AP.cur < N ? [['cur', 'After page ' + AP.cur]] : []), ['end', 'At the end']], 'end')}</fieldset>` +
    '<p class="hint" id="apHint"></p>', 'Add');
  $('#sheet').classList.add('head-mode', 'compact', 'pop');
  apDraw();
}
const apRange = () => {
  if (AP.all) return [1, AP.count];
  const a = parseInt($('#apFrom').value, 10), b = parseInt($('#apTo').value, 10);
  return a >= 1 && b >= a && b <= AP.count ? [a, b] : null;
};
function apDraw() {
  if (!sheet || sheet.mode !== 'addpages') return;
  const pdf = AP.what === 'pdf', r = pdf && AP.file && AP.count ? apRange() : null, n = pdf ? (r ? r[1] - r[0] + 1 : 0) : 1;
  $('#apFile').hidden = !pdf;
  $('#apFile').innerHTML = !AP.file ? '<button type="button" class="btn" data-ap-pick>Choose a PDF\u2026</button>'
    : `<div><b>${esc(AP.file.name)}</b><small>${AP.count ? AP.count + (AP.count === 1 ? ' page' : ' pages') : 'Reading\u2026'}</small></div><button type="button" class="btn" data-ap-pick>Change\u2026</button>`;
  $('#apWhich').hidden = !pdf || AP.count < 2;
  $('#apRange').hidden = AP.all;
  document.querySelectorAll('#sheetBody [data-ap]').forEach(g => {
    const on = g.dataset.ap === 'all' ? (AP.all ? 'all' : 'some') : AP[g.dataset.ap];
    g.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === on)));
  });
  $('#apHint').textContent = AP.at === 'end' ? 'The other pages keep their places.' : 'Your bookmarks and the page links in your notes keep to their pages.';
  const go = $('#sheetBody .sheet-go'), label = n ? 'Add ' + n + (n === 1 ? ' page' : ' pages') : 'Add';
  [go, $('#sheetSave')].forEach(b => { if (b) { b.disabled = !n; b.textContent = label; } });
}
async function apChosen(file) {
  if (!file || !sheet || sheet.mode !== 'addpages') return;
  if (!isPdf(file)) { sheetMsg('That isn\u2019t a PDF.', true); return; }
  const my = ++AP.seq;
  Object.assign(AP, { file, count: 0, all: true });
  sheetMsg('');
  apDraw();
  try {
    const n = await apCount(file);
    if (my !== AP.seq) return;
    AP.count = n;
    if ($('#apFrom')) { $('#apFrom').value = '1'; $('#apTo').value = String(n); }
  } catch (err) {
    if (my !== AP.seq) return;
    AP.file = null;
    sheetMsg(errText(err), true);
  }
  apDraw();
}
function apSheetGo() {
  if (!V.doc || !V.file || V.file.id !== sheet.fileId) { closeSheet(); return; }
  const r = AP.what === 'pdf' ? AP.file && AP.count && apRange() : null;
  if (AP.what === 'pdf' && !r) return;
  const at = AP.at === 'start' ? 0 : AP.at === 'cur' ? AP.cur : V.doc.numPages;
  const part = r ? { file: AP.file, from: r[0], to: r[1] } : { blank: true, from: 1, to: 1 };
  if (!apReady()) return;
  closeSheet();
  addPages([part], at);
}
$('#sheetBody').addEventListener('click', ev => {
  if (!sheet || sheet.mode !== 'addpages') return;
  if (ev.target.closest('[data-ap-pick]')) { $('#apInput').click(); return; }
  const b = ev.target.closest('[data-ap] button');
  if (!b) return;
  const g = b.parentElement.dataset.ap;
  if (g === 'all') AP.all = b.dataset.v === 'all'; else AP[g] = b.dataset.v;
  apDraw();
});
$('#sheetBody').addEventListener('change', ev => { if (ev.target.id === 'apInput') { const f = ev.target.files[0]; ev.target.value = ''; apChosen(f); } });
$('#sheetBody').addEventListener('input', ev => { if (ev.target.id === 'apFrom' || ev.target.id === 'apTo') apDraw(); });

/* ---- adding them */
// The paper's page numbers as printed, one for each page ('' for one with
// none), to write into it; null when there's nothing to keep (none known,
// and the pages go at the end).
async function apNames(doc, at) {
  const N = doc.numPages, L = await doc.getPageLabels().catch(() => null);
  if (L && L.some((l, i) => l !== String(i + 1))) return Array.from(L, l => String(l || ''));
  const got = [];
  for (let n = 1; n <= N; n++) got.push(await printedPage(n));
  const m = /^(\d+)\s*[-\u2013\u2014]+\s*(\d+)$/.exec(((V.entry && V.entry.f.pages) || '').trim()), start = m ? +m[1] : 0;
  const sure = got.map((p, i) => (p && p.sure && /^\d+$/.test(p.page) ? i : -1)).filter(i => i >= 0);
  if (!sure.length) return at >= N ? null : got.map((p, i) => String(m ? start + i : i + 1));
  // (A page whose number isn't printed: counted from the nearest one's.)
  return got.map((p, i) => {
    if (p && p.sure) return p.page;
    const k = sure.reduce((a, b) => (Math.abs(b - i) < Math.abs(a - i) ? b : a)), v = +got[k].page + i - k;
    return v >= Math.max(1, start) ? String(v) : '';
  });
}
function apNewNames(names, at, n, blank) {
  const a = +names[at - 1], b = +names[at];
  if (a && b && b - a - 1 === n) return Array.from({ length: n }, (_, i) => String(a + 1 + i));
  if (blank) return Array(n).fill('');
  const last = names.reduce((s, x) => { const m = /^S(\d+)$/.exec(x); return m ? Math.max(s, +m[1]) : s; }, 0);
  return Array.from({ length: n }, (_, i) => 'S' + (last + 1 + i));
}
const apRoman = n => [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]
  .reduce((s, [v, t]) => { while (n >= v) { s += t; n -= v; } return s; }, '');
function apRomanValue(s) {
  const V1 = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
  const n = [...s.toLowerCase()].reduce((t, c, i, all) => t + (V1[c] < (V1[all[i + 1]] || 0) ? -V1[c] : V1[c]), 0);
  return n > 0 && apRoman(n) === s.toLowerCase() ? n : 0;
}
// The page labels, as runs that count up (PDF's own way of keeping them).
function apWriteNames(doc, names, P) {
  const { PDFName, PDFHexString } = P, nums = [];
  let run = null;
  names.forEach((name, i) => {
    const m = /^(S?)([1-9]\d*)$/.exec(name), rn = !m && /^([ivxlcdm]+|[IVXLCDM]+)$/.test(name) ? apRomanValue(name) : 0;
    const k = m ? { s: 'D', p: m[1], v: +m[2] } : rn ? { s: name === name.toLowerCase() ? 'r' : 'R', p: '', v: rn } : { s: '', p: name, v: 0 };
    if (run && run.s === k.s && run.p === k.p && (!k.s || k.v === run.v + i - run.i)) return;
    run = Object.assign(k, { i });
    const d = {};
    if (k.s) { d.S = k.s; d.St = k.v; }
    if (k.p) d.P = PDFHexString.fromText(k.p);
    nums.push(i, d);
  });
  doc.catalog.set(PDFName.of('PageLabels'), doc.context.obj({ Nums: nums }));
}
// The PDF with the parts put in after page at. Each: a PDF's pages from
// and to, or a blank page the size of the one it follows.
async function insertPagesPdf(bytes, parts, at, names) {
  const P = await loadPdfLib(), doc = await pdfLibOpen(bytes);
  let to = at;
  for (const p of parts) {
    if (p.blank) {
      const by = doc.getPage(Math.max(0, at - 1)), box = by.getCropBox(), page = doc.insertPage(to++, [box.width, box.height]);
      page.setRotation(P.degrees(by.getRotation().angle));
      continue;
    }
    const src = await P.PDFDocument.load(await pagesPdf(new Uint8Array(await p.file.arrayBuffer()), p.from, p.to), { updateMetadata: false, throwOnInvalidObject: false });
    for (const pg of await doc.copyPages(src, src.getPageIndices())) doc.insertPage(to++, pg);
  }
  if (names) apWriteNames(doc, names, P); else doc.catalog.delete(P.PDFName.of('PageLabels'));
  return doc.save();
}
// What's kept by the PDF's own page numbers: put right as the new PDF
// takes the old one's place. What it was is given back, for Undo.
// (c: a change, as apChange has it.)
function apMoveKept(id, k, c) {
  const told = store.get('pageTold', []);
  const was = { end: END_PAGES[id], pos: POS[id], prog: PROGRESS[k], told: told.find(x => x.f === id) };
  // (A printed page you gave: counted from where that page was. The new PDF
  // has each page's number written in it.)
  if (was.told) apTold(id);
  if (END_PAGES[id] > 0) END_PAGES[id] = c.end(END_PAGES[id]);
  if (POS[id]) POS[id] = Object.assign({}, POS[id], { page: c.near(POS[id].page) });
  const x = PROGRESS[k];
  // (Never less read than it was, for having more pages.)
  if (x && !x.reset) PROGRESS[k] = Object.assign({}, x, { base: Math.max(x.base || 0, x.p || 0), at: Date.now() }, x.pages ? { pages: rangesOf(new Set([...pagesOf(x.pages)].map(c.map).filter(q => q < AP_GONE))) } : null, x.n ? { n: c.count(x.n) } : null);
  apKeptSave();
  return was;
}
function apTold(id, was) {
  store.set('pageTold', store.get('pageTold', []).filter(x => x.f !== id).concat(was ? [was] : []));
  TOLD.f = null;
}
function apKeptBack(id, k, was) {
  apTold(id, was.told);
  [[END_PAGES, id, was.end], [POS, id, was.pos], [PROGRESS, k, was.prog]].forEach(([o, key, v]) => { if (v === undefined) delete o[key]; else o[key] = v; });
  if (PROGRESS[k]) PROGRESS[k] = Object.assign({}, PROGRESS[k], { at: Date.now() });
  apKeptSave();
}
function apKeptSave() {
  store.set('endPages', END_PAGES); store.set('positions', POS); store.set('progress', PROGRESS);
  // (Sent to your other devices with the next change of place; the time on
  // each page started afresh.)
  noteProgress.t = notePosition.t = 1;
  clearInterval(DWELL.timer); DWELL.timer = 0; DWELL.key = null; DWELL.page = 0;
}
// The drawings and clippings in your notes (and a draft's report): each
// says which PDF page it's from.
const AP_FIG = /\blinden:(?:file=([\w-]+);)?page=(\d+)(?=;rect=)/g;
async function apMoveNotes(k, id, only, move) {
  const text = md => String(md || '').replace(AP_FIG, (m, f, n) => ((f ? f === id : only) ? 'linden:' + (f ? 'file=' + f + ';' : '') + 'page=' + move(+n) : m));
  await rnFlush(); rpFlush();
  // (Those on screen, or the next save would put the old pages back.)
  const eds = new Set();
  document.querySelectorAll('.ink-fig[data-ink]').forEach(f => {
    const now = decodeURIComponent(f.dataset.ink), next = text(now), ed = f.closest('[contenteditable="true"]');
    if (next === now || (!/file=/.test(now) && !(f.closest('[data-notes-key]') && f.closest('[data-notes-key]').dataset.notesKey === k))) return;
    if (ed) eds.add([ed, ed._was === htmlToMd(ed)]);
    f.dataset.ink = encodeURIComponent(next);
  });
  eds.forEach(([ed, clean]) => { if (clean) ed._was = htmlToMd(ed); });
  const x = String(k).startsWith(RV_PRE) ? RV.items[rvIdOfKey(k)] : null;
  if (x) {
    if (text(x.notes) !== String(x.notes || '')) rvSet(x, { notes: text(x.notes) });
    const r = x.report || {}, next = {};
    Object.keys(r).forEach(f => { next[f] = typeof r[f] === 'string' ? text(r[f]) : r[f]; });
    if (Object.keys(r).some(f => next[f] !== r[f])) rvSet(x, { report: next });
    return true;
  }
  // (Those in its groups' notes too, which always say which file.)
  Object.values(GN.items).forEach(x => { if (x.gone || x.lib !== gnLib()) return; const md = String(x.md || '').replace(AP_FIG, (m, f, n) => (f === id ? 'linden:file=' + f + ';page=' + move(+n) : m)); if (md !== x.md) gnSet(x.name, md); });
  const e = BYKEY.get(k), md = e ? notesRaw(e) : '';
  return !e || text(md) === md ? true : notesSave(k, text(md), true);
}
const apSame = (a, b) => { if (!a || !b || a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
// (A page deleted: its number, this much higher. A clipping from it in your
// notes then shows no picture, never another page's, and Undo can tell
// which it was.)
const AP_GONE = 100000;
// The paper's pages changed, saved, and said, with Undo. c:
//   pages: how many there are after
//   map(n): page n's number after (AP_GONE + n: deleted)
//   near(n): the page to be on after, for one who was on page n
//   end(n): the same for where its references start; count(n): for its length
//   at: they're after this page (as apNames has it); names(list): its labels
//   make(bytes, names): the PDF, changed
//   doing, undoing, failed: what's said meanwhile, or if it can't be
//   said(noted): what's said once it's done; undone(): more to put back
async function apChange(c) {
  if (!apReady()) return false;
  const file = V.file, doc = V.doc, k = V.entry.k, N = doc.numPages, cur = V.viewer.currentPageNumber;
  const only = !!V.entry.review || readablePdfs(V.entry).length < 2, inv = new Map();
  let was = null, out = null, kept = null, still = true;
  for (let q = 1; q <= N; q++) { inv.set(c.map(q), q); if (c.map(q) !== q) still = false; }
  AP.busy = true;
  saveUI('saving');
  toast(c.doing, 0, null, true);
  try {
    let names = await apNames(doc, c.at);
    if (doc !== V.doc) throw new Error('the paper was closed.');
    if (names) names = c.names(names);
    await rewritePdf(file, async bytes => {
      was = bytes;
      const marks = new Set([...BM.pages].map(c.map).filter(q => q < AP_GONE)), any = BM.pages.size > 0;
      out = await c.make(bytes, names);
      if (any) out = await withBookmarks(out, marks, true);
      return out;
    }, { pages: c.pages, page: c.near(cur) === cur ? 0 : c.near(cur), saved: () => { kept = apMoveKept(file.id, k, c); if (c.saved) c.saved(file); } });
    const noted = still || await apMoveNotes(k, file.id, only, c.map);
    if (noted) toast(c.said(), 12000, { label: 'Undo', run: undo });
    return true;
  } catch (err) {
    toast(c.failed + errText(err), 6000);
    return false;
  } finally {
    AP.busy = false;
    saveUI();
  }
  async function undo() {
    if (!apReady()) return;
    const here = V.viewer.currentPageNumber;
    // (On a page that goes again: the one before it.)
    let back = here;
    while (back > 1 && !inv.has(back)) back--;
    back = inv.get(back) || 1;
    AP.busy = true;
    saveUI('saving');
    toast(c.undoing, 0, null, true);
    try {
      await rewritePdf(file, async bytes => {
        if (!apSame(bytes, out)) throw new Error('you\u2019ve marked the PDF since. The PDF as it was is in LibLande \u203a Backups.');
        return was;
      }, { pages: N, page: back === here ? 0 : back, saved: () => { apKeptBack(file.id, k, kept); AP.fresh = null; } });
      if (!still) await apMoveNotes(k, file.id, only, q => inv.get(q) || q);
      if (c.undone) c.undone();
      toast('Undone', 2000);
    } catch (err) {
      toast('Couldn\u2019t undo it: ' + errText(err), 6000);
    } finally {
      AP.busy = false;
      saveUI();
    }
  }
}
async function addPages(parts, at) {
  if (!apReady()) return;
  const N = V.doc.numPages, n = parts.reduce((s, p) => s + p.to - p.from + 1, 0), move = q => (q > at ? q + n : q);
  const where = at === 0 ? ' at the start' : at >= N ? ' at the end' : ' after page ' + at;
  const ok = await apChange({ pages: N + n, map: move, near: move, end: move, count: move, at,
    names: L => { L.splice(at, 0, ...apNewNames(L, at, n, parts.every(p => p.blank))); return L; },
    make: (bytes, names) => insertPagesPdf(bytes, parts, at, names),
    saved: file => { AP.fresh = { file: file.id, from: at + 1, n, t: Date.now() }; },
    doing: n === 1 ? 'Adding a page\u2026' : 'Adding ' + n + ' pages\u2026', undoing: 'Taking them out again\u2026',
    failed: 'Couldn\u2019t add the page' + (n === 1 ? '' : 's') + ': ', said: () => 'Added ' + (n === 1 ? 'a page' : n + ' pages') + where + '.' });
  if (ok) apShowFresh();
}
// The pages just added, said so under their thumbnails, and brought into view.
function apMarkFresh(list) {
  const f = AP.fresh;
  if (!f || f.file !== V.docOf || Date.now() - f.t > 120000) return;
  list.querySelectorAll('.v-thumb').forEach(b => b.classList.toggle('added', +b.dataset.page >= f.from && +b.dataset.page < f.from + f.n));
}
function apShowFresh() {
  setTimeout(() => {
    const b = SIDE.tab === 'pages' && sideOpen() && $('#vSideBody .v-thumb.added');
    if (b) b.scrollIntoView({ block: 'center' });
  }, 450);
}

/* ---- PDFs dropped among the thumbnails */
const apOver = ev => hasFiles(ev) && !!V.doc && !!gs && SIDE.tab === 'pages' && !!$('#vSideBody .v-thumbs');
// The page they'd go after (0: the start), and the line there.
function apPlace(x, y) {
  const boxes = [...document.querySelectorAll('#vSideBody .v-thumb-box')];
  const i = boxes.findIndex(b => { const r = b.getBoundingClientRect(); return y < r.top + r.height / 2 || (y < r.bottom && x < r.left + r.width / 2 && b.offsetWidth < b.parentElement.clientWidth * 0.7); });
  return i < 0 ? boxes.length : i;
}
function apLine(at) {
  AP.drop = at;
  apMark(at);
  if (at < 0) { $('#dropHint').hidden = true; return; }
  const last = document.querySelectorAll('#vSideBody .v-thumb-box').length;
  $('#dropHint').textContent = at === 0 ? 'Drop to add its pages at the start' : at === last ? 'Drop to add its pages at the end' : 'Drop to add its pages after page ' + at;
  $('#dropHint').hidden = false;
}
function apMark(at) {
  let line = $('#apLine');
  if (at < 0) { if (line) line.remove(); return; }
  const list = $('#vSideBody .v-thumbs'), boxes = [...list.querySelectorAll('.v-thumb-box')];
  if (!line) { line = document.createElement('div'); line.id = 'apLine'; line.className = 'ap-line'; }
  if (line.parentElement !== list) list.append(line);
  const next = boxes[at], prev = boxes[at - 1];
  line.style.top = (next ? next.offsetTop - 8 : prev.offsetTop + prev.offsetHeight + 6) + 'px';
}
$('#vSideBody').addEventListener('dragover', ev => {
  if (!apOver(ev)) return;
  ev.preventDefault();
  ev.dataTransfer.dropEffect = 'copy';
  const body = $('#vSideBody'), r = body.getBoundingClientRect(), edge = 44;
  // (Near the top or bottom: scrolled on.)
  if (ev.clientY < r.top + edge) body.scrollTop -= 14; else if (ev.clientY > r.bottom - edge) body.scrollTop += 14;
  AP.drop = apPlace(ev.clientX, ev.clientY);
});
// (After the library's own look at the drag, which puts its hint away.)
document.addEventListener('dragover', ev => { if (AP.drop >= 0) apLine(ev.target.closest && ev.target.closest('#vSideBody') ? AP.drop : -1); });
document.addEventListener('dragleave', ev => { if (!ev.relatedTarget && AP.drop >= 0) apLine(-1); });
document.addEventListener('dragend', () => { if (AP.drop >= 0) apLine(-1); });
$('#vSideBody').addEventListener('drop', async ev => {
  if (!apOver(ev)) return;
  ev.preventDefault();
  const at = apPlace(ev.clientX, ev.clientY), files = Array.from(ev.dataTransfer.files || []).filter(isPdf), id = V.file.id;
  apLine(-1);
  if (!files.length) { toast('That isn\u2019t a PDF.', 3000); return; }
  if (!apReady()) return;
  try {
    const parts = [];
    for (const file of files) parts.push({ file, from: 1, to: await apCount(file) });
    if (V.file && V.file.id === id) addPages(parts, at);
  } catch (err) { toast('Couldn\u2019t add the pages: ' + errText(err), 6000); }
});

/* ---------------------------------------------- move and delete pages */
// In the Pages tab: hold a page till it lifts and drag it (with a mouse,
// just drag); the line shows where it goes. Several: Shift-click for a run,
// Command-click (Ctrl) for one more, or the Select icon and tap them; then
// hold one of them, and they gather and go together. With pages chosen, a
// row at the foot has Move (to after a page, by number), Rotate, Delete.
// Saved as Add pages is (apChange), with Undo. The pages deleted go to the
// Trash first, as a PDF of their own, with the marks on them.
const PK = { on: false, sel: new Set(), anchor: 0, file: null, doc: null, keep: false, near: false, d: null, dropped: 0 };
const pkSome = () => PK.on || PK.sel.size > 0;
const pkPages = n => (n === 1 ? 'a page' : n + ' pages');
const pkIcon = p => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>';
const PK_MOVE = pkIcon('<path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4"/>'), PK_TURN = pkIcon('<path d="M19.5 9.5A8 8 0 1 0 18 16.5"/><path d="M20 4.5v5h-5"/>');
function pkHead() {
  if (pkSome()) return `<span aria-live="polite">${PK.sel.size ? PK.sel.size + ' selected' : 'Choose pages'}</span><button type="button" class="txt" data-pk="all">${V.doc && PK.sel.size === V.doc.numPages ? 'None' : 'All'}</button><button type="button" class="txt" data-pk="done">Done</button>`;
  return '<span>All pages</span><button type="button" data-add-pages class="add" aria-label="Add pages" title="Add pages">' + pkIcon('<path d="M12 5v14M5 12h14"/>') + '</button>' +
    '<button type="button" data-split-all aria-label="Split all wide pages in two" title="Split two-page scans">' + pkIcon('<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M12 2.5v19" stroke-dasharray="2.2 2"/>') + '</button>' +
    '<button type="button" data-pk="on" aria-label="Select pages" title="Select pages, to move, rotate or delete">' + pkIcon('<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><path d="M5.5 7l1.5 1.5 2.5-3"/><path d="M14 7h7M14 17h7"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/>') + '</button>';
}
// The list made anew: what was chosen kept only through a move or a turn.
function pkFresh() {
  // (Built more than once as a paper opens again, the first time perhaps
  // still for the old copy: kept until the new one's here.)
  const file = V.file ? V.file.id : null, anew = PK.doc !== V.doc;
  if (PK.file !== file || (anew && !PK.keep)) { PK.on = false; PK.sel.clear(); PK.anchor = 0; }
  if (anew) PK.keep = false;
  PK.file = file; PK.doc = V.doc;
  pkDraw();
}
function pkDraw() {
  const list = SIDE.list;
  if (!list) return;
  const some = pkSome(), n = PK.sel.size, head = list.querySelector('.v-thumbs-head'), html = pkHead();
  if (head._html !== html) {
    const had = head.contains(document.activeElement);
    head.innerHTML = head._html = html;
    if (had) { const b = head.querySelector('button:last-child'); if (b) b.focus({ preventScroll: true }); }
  }
  list.classList.toggle('picking', some);
  list.querySelectorAll('.v-thumb').forEach(b => {
    const on = PK.sel.has(+b.dataset.page);
    b.classList.toggle('picked', on);
    if (some) b.setAttribute('aria-pressed', String(on)); else b.removeAttribute('aria-pressed');
  });
  let acts = list.querySelector('.v-thumbs-acts');
  if (!some) { if (acts) acts.remove(); return; }
  if (!acts) {
    acts = document.createElement('div');
    acts.className = 'v-thumbs-acts';
    acts.innerHTML = `<button type="button" data-pk="move">${PK_MOVE}<span>Move\u2026</span></button><button type="button" data-pk="turn">${PK_TURN}<span>Rotate</span></button><button type="button" class="danger" data-pk="delete">${ICON.trash}<span>Delete</span></button>`;
    list.append(acts);
  }
  acts.querySelectorAll('button').forEach(b => { b.disabled = !n || (b.dataset.pk === 'delete' && !!V.doc && n >= V.doc.numPages); });
}
function pkDone() { PK.on = false; PK.sel.clear(); PK.anchor = 0; pkDraw(); }
const pkChosen = () => [...PK.sel].sort((a, b) => a - b);
$('#vSideBody').addEventListener('click', ev => {
  if (SIDE.tab !== 'pages' || !V.doc || !ev.target.closest('.v-thumbs')) return;
  const stop = () => { ev.preventDefault(); ev.stopPropagation(); };
  // (Letting go of a page isn't a click on it.)
  if (Date.now() - PK.dropped < 400) { stop(); return; }
  const act = ev.target.closest('[data-pk]');
  if (act) {
    stop();
    const w = act.dataset.pk, all = V.doc.numPages;
    if (w === 'on') { PK.on = true; pkDraw(); }
    else if (w === 'done') pkDone();
    else if (w === 'all') { const none = PK.sel.size === all; PK.on = true; PK.sel = new Set(none ? [] : Array.from({ length: all }, (_, i) => i + 1)); pkDraw(); }
    else if (AP.busy) toast('Still saving the last change. Try again in a moment.', 3000);
    else if (w === 'turn') { PK.keep = true; rotatePages(pkChosen(), 90); }
    else if (w === 'move') pkAskMove();
    else if (w === 'delete') pkDelete(pkChosen());
    return;
  }
  const b = ev.target.closest('.v-thumb');
  if (!b) return;
  const n = +b.dataset.page;
  if (ev.shiftKey) {
    stop();
    const from = PK.anchor || V.viewer.currentPageNumber;
    if (!PK.on) PK.sel.clear();
    for (let q = Math.min(from, n); q <= Math.max(from, n); q++) PK.sel.add(q);
    PK.anchor = from;
    pkDraw();
  } else if (PK.on || ev.metaKey || ev.ctrlKey) {
    stop();
    if (PK.sel.has(n)) PK.sel.delete(n); else PK.sel.add(n);
    PK.anchor = n;
    pkDraw();
  } else {
    // (An ordinary click: to that page, and nothing chosen.)
    if (PK.sel.size) { PK.sel.clear(); pkDraw(); }
    PK.anchor = n;
  }
});
// Escape lets go of a page held, or of those chosen; Delete deletes them
// (only when it's the thumbnails you were last at, not a mark on the page).
document.addEventListener('pointerdown', ev => { PK.near = !!(ev.target.closest && ev.target.closest('#vSideBody .v-thumbs')); }, true);
document.addEventListener('keydown', ev => {
  if (PK.d && PK.d.on && ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); pkEnd(false); return; }
  if (!pkSome() || sheet || $('#viewer').hidden || !sideOpen() || SIDE.tab !== 'pages' || AP.busy) return;
  const at = document.activeElement, here = at && at.closest && at.closest('#vSideBody .v-thumbs');
  if (!PK.near && !here) return;
  if (at && !here && at.matches('input, textarea, select, [contenteditable="true"]')) return;
  if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); pkDone(); }
  else if ((ev.key === 'Delete' || ev.key === 'Backspace') && PK.sel.size && PK.sel.size < V.doc.numPages) { ev.preventDefault(); ev.stopImmediatePropagation(); if (!ev.repeat) pkDelete(pkChosen()); }
}, true);

/* ---- holding and dragging */
const pkBox = n => { const t = SIDE.thumbs[n - 1]; return t ? t.el.parentElement : null; };
function pkStart() {
  const d = PK.d;
  if (!d || d.on) return;
  if (!d.el.isConnected || !apReady()) { pkEnd(false); return; }
  d.on = true;
  d.pages = PK.sel.has(d.n) ? pkChosen() : [d.n];
  // (All of them: nowhere to go.)
  if (d.pages.length >= V.doc.numPages) { pkEnd(false); return; }
  // What's carried: the page, two more behind it at most, and how many.
  const g = document.createElement('div'), img = d.el.querySelector('.v-thumb-img'), r = img.getBoundingClientRect(), w = Math.min(150, r.width), s = w / r.width;
  g.className = 'pk-ghost';
  g.setAttribute('aria-hidden', 'true');
  g.style.width = w + 'px';
  for (const n of [...d.pages.filter(p => p !== d.n).slice(0, 2), d.n]) {
    const from = SIDE.thumbs[n - 1].el.querySelector('canvas'), c = document.createElement('canvas');
    c.width = from ? from.width : 10; c.height = from ? from.height : Math.round(10 * r.height / r.width);
    if (from) c.getContext('2d').drawImage(from, 0, 0);
    g.append(c);
  }
  if (d.pages.length > 1) { const b = document.createElement('b'); b.textContent = d.pages.length; g.append(b); }
  d.dx = Math.max(0, Math.min(r.width, d.x0 - r.left)) * s; d.dy = Math.max(0, Math.min(r.height, d.y0 - r.top)) * s;
  document.body.append(g);
  d.ghost = g;
  d.pages.forEach(n => { const b = pkBox(n); if (b) b.classList.add('pk-held'); });
  $('#vSideBody .v-thumbs').classList.add('pk-dragging');
  if (navigator.vibrate) { try { navigator.vibrate(8); } catch (err) { /* (none) */ } }
  pkPlace();
  d.raf = requestAnimationFrame(pkRoll);
}
function pkPlace() {
  const d = PK.d;
  if (!d || !d.on) return;
  if (!d.el.isConnected) { pkEnd(false); return; }
  d.ghost.style.transform = `translate(${d.x - d.dx}px, ${d.y - d.dy}px)`;
  // (Carried well away from the thumbnails: let go there, nothing moves.)
  const b = $('#vSideBody').getBoundingClientRect();
  d.to = d.moved && d.x > b.left - 70 && d.x < b.right + 70 ? apPlace(d.x, Math.max(b.top, Math.min(b.bottom, d.y))) : -1;
  apMark(d.to);
}
// Near the top or bottom: scrolled on, faster nearer the edge.
function pkRoll() {
  const d = PK.d;
  if (!d || !d.on) return;
  const body = $('#vSideBody'), b = body.getBoundingClientRect(), acts = body.querySelector('.v-thumbs-acts'), low = b.bottom - (acts ? acts.offsetHeight : 0);
  const v = !d.moved ? 0 : d.y < b.top + 60 ? -Math.min(18, (b.top + 60 - d.y) / 4) : d.y > low - 60 ? Math.min(18, (d.y - low + 60) / 4) : 0;
  if (v) { body.scrollTop += v; pkPlace(); }
  if (PK.d) d.raf = requestAnimationFrame(pkRoll);
}
function pkEnd(drop) {
  const d = PK.d;
  if (!d) return;
  PK.d = null;
  clearTimeout(d.hold); cancelAnimationFrame(d.raf);
  window.removeEventListener('pointermove', pkMove);
  window.removeEventListener('pointerup', pkUp);
  window.removeEventListener('pointercancel', pkCancel);
  if (!d.on) return;
  PK.dropped = Date.now();
  if (d.ghost) d.ghost.remove();
  document.querySelectorAll('.pk-held').forEach(b => b.classList.remove('pk-held'));
  document.querySelectorAll('.pk-dragging').forEach(b => b.classList.remove('pk-dragging'));
  apMark(-1);
  if (drop && d.to >= 0) pkMoveTo(d.pages, d.to);
}
const pkMove = ev => {
  const d = PK.d;
  if (!d || ev.pointerId !== d.id) return;
  d.x = ev.clientX; d.y = ev.clientY;
  const far = Math.hypot(d.x - d.x0, d.y - d.y0);
  if (!d.on) {
    if (far < 6) return;
    // (By touch, moved before it lifted: a scroll.)
    if (d.touch) { pkEnd(false); return; }
    d.moved = true;
    pkStart();
    return;
  }
  if (far >= 6) d.moved = true;
  ev.preventDefault();
  pkPlace();
};
const pkUp = ev => { if (PK.d && ev.pointerId === PK.d.id) pkEnd(true); };
const pkCancel = ev => { if (PK.d && ev.pointerId === PK.d.id) pkEnd(false); };
$('#vSideBody').addEventListener('pointerdown', ev => {
  PK.dropped = 0;
  const el = SIDE.tab === 'pages' && V.doc && ev.target.closest('.v-thumb');
  // (A second finger: not a drag.)
  if (PK.d) { if (ev.pointerId !== PK.d.id) pkEnd(false); return; }
  if (!el || ev.button !== 0 || ev.shiftKey || ev.metaKey || ev.ctrlKey || V.doc.numPages < 2 || AP.busy) return;
  PK.d = { el, n: +el.dataset.page, id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, x: ev.clientX, y: ev.clientY, touch: ev.pointerType !== 'mouse', on: false, moved: false, to: -1, hold: setTimeout(pkStart, 350) };
  window.addEventListener('pointermove', pkMove);
  window.addEventListener('pointerup', pkUp);
  window.addEventListener('pointercancel', pkCancel);
});
// (While a page is held by touch, the list doesn't scroll instead.)
$('#vSideBody').addEventListener('touchmove', ev => { if (PK.d && PK.d.on) ev.preventDefault(); }, { passive: false });
$('#vSideBody').addEventListener('contextmenu', ev => { if (PK.d) ev.preventDefault(); });

/* ---- the change itself */
// keep: the pages there'll be, by their numbers now, in their new order.
function pkChange(keep, set, more) {
  const N = V.doc.numPages, to = new Map(keep.map((q, i) => [q, i + 1])), map = q => to.get(q) || (q <= N ? AP_GONE + q : q);
  const near = q => { for (let i = q; i <= N; i++) if (to.has(i)) return to.get(i); for (let i = Math.min(q, N); i > 0; i--) if (to.has(i)) return to.get(i); return 1; };
  // (Where the references start: just after the last page before it that
  // stayed where it was among the rest.)
  const end = q => { if (to.has(q) && !set.has(q)) return to.get(q); for (let i = q - 1; i > 0; i--) if (to.has(i) && !set.has(i)) return Math.min(keep.length, to.get(i) + 1); return 1; };
  return apChange(Object.assign({ pages: keep.length, map, near, end, count: q => Math.max(1, q - (N - keep.length)), at: 0, names: L => keep.map(q => L[q - 1]) }, more));
}
// The thumbnails as they'll be, at once; back in order if it isn't saved.
function pkShow(keep) {
  const list = SIDE.list, foot = list && list.querySelector('.v-thumbs-acts'), all = SIDE.thumbs.map(t => t.el.parentElement);
  if (!list) return;
  const order = keep || all.map((_, i) => i + 1), shown = new Set(order);
  order.forEach(n => list.insertBefore(all[n - 1], foot));
  all.forEach((b, i) => { b.hidden = !shown.has(i + 1); });
  list.classList.toggle('pk-saving', !!keep);
}
async function pkMoveTo(pages, at) {
  if (!apReady()) return;
  const N = V.doc.numPages, set = new Set(pages), rest = [], n = pages.length;
  let to = 0;
  for (let q = 1; q <= N; q++) if (!set.has(q)) { rest.push(q); if (q <= at) to++; }
  const keep = rest.slice(0, to).concat(pages, rest.slice(to));
  if (keep.every((q, i) => q === i + 1)) return;
  const list = SIDE.list;
  pkShow(keep);
  const ok = await pkChange(keep, set, { make: (bytes, names) => orderPagesPdf(bytes, keep, names).then(x => x.bytes),
    // (Those chosen stay so, by their new numbers.)
    saved: file => { if (PK.sel.size) { PK.sel = new Set([...PK.sel].map(q => keep.indexOf(q) + 1)); PK.keep = true; PK.file = file.id; } PK.anchor = 0; },
    doing: 'Moving ' + pkPages(n) + '\u2026', undoing: 'Moving ' + (n === 1 ? 'it' : 'them') + ' back\u2026', failed: 'Couldn\u2019t move the page' + (n === 1 ? '' : 's') + ': ',
    said: () => 'Moved ' + pkPages(n) + (to === 0 ? ' to the start' : to === rest.length ? ' to the end' : ' to after page ' + to) + '.' });
  if (!ok && SIDE.list === list) pkShow(null);
}
// "3", "3 and 5", "1, 3-6 and 9": pages in a few words.
const pkList = pages => rangesOf(new Set(pages)).replace(/-/g, '\u2013').replace(/,\s*/g, ', ').replace(/, ([^,]*)$/, ' and $1');
function pkDelete(pages, sure) {
  if (!apReady() || !pages.length || pages.length >= V.doc.numPages) return;
  const e = V.entry, n = pages.length, trash = !e.review && !!BYKEY.get(e.k);
  // (Not a publication's PDF: there's nowhere in the Trash to put them back from.)
  if (!trash && !sure) {
    if (sheet) return;
    showSheet(`<h2>Delete ${n === 1 ? 'page ' + pages[0] : n + ' pages'}?</h2><p class="sheet-note">Pages of ${e.review ? 'a draft' : 'this PDF'} don\u2019t go to the Trash. You can only undo this right after.</p>`, 'Delete');
    sheet = { mode: 'editpages', what: 'delete', pages, fileId: V.file.id };
    $('#sheetSave').classList.add('danger');
    return;
  }
  return pkDeleteNow(pages, trash);
}
async function pkDeleteNow(pages, trash) {
  const N = V.doc.numPages, set = new Set(pages), n = pages.length, e = V.entry, file = V.file, keep = [], list = SIDE.list;
  for (let q = 1; q <= N; q++) if (!set.has(q)) keep.push(q);
  const only = !!e.review || readablePdfs(e).length < 2;
  const md = e.review ? '' : notesRaw(BYKEY.get(e.k) || e), figs = [...String(md || '').matchAll(AP_FIG)].filter(m => (m[1] ? m[1] === file.id : only) && set.has(+m[2])).length;
  let marks = 0, item = null, md5 = null, made = false;
  pkShow(keep);
  const ok = await pkChange(keep, set, {
    make: async (bytes, names) => {
      const gone = await orderPagesPdf(bytes, pages, null);
      const left = await orderPagesPdf(bytes, keep, names);
      marks = gone.marks; md5 = V.md5;
      if (trash) {
        const of = String(e.f.title || '').replace(/[{}]/g, '') || e.k, info = await callServer('getInboxUploadInfo');
        const name = (e.k + ' - deleted pages ' + rangesOf(set)).replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 90) + '.pdf';
        const up = await uploadPdf(new File([gone.bytes], name, { type: 'application/pdf' }), name, info);
        const res = await callServer('trashThing', { kind: 'pdf', item: { key: e.k, pages: n, title: 'Page' + (n === 1 ? ' ' : 's ') + pkList(pages) + ' of ' + of, who: e.authorsShort || '', year: e.f.year || '' }, files: [{ id: up.id }] });
        if (!res.item.files.length) throw new Error('they couldn\u2019t be put in the Trash first.');
        item = res.item; trSet(res.trash);
      }
      return left.bytes;
    },
    saved: () => { made = true; PK.on = false; PK.sel.clear(); PK.anchor = 0; },
    doing: 'Deleting ' + pkPages(n) + '\u2026', undoing: 'Putting ' + (n === 1 ? 'it' : 'them') + ' back\u2026', failed: 'Couldn\u2019t delete the page' + (n === 1 ? '' : 's') + ': ',
    said: () => 'Deleted ' + pkPages(n) + (marks ? ', with ' + (marks === 1 ? 'a mark' : marks + ' marks') : '') + '.' + (trash ? ' In the Trash for ' + TR_DAYS + ' days.' : '') +
      (figs ? ' ' + (figs === 1 ? 'A clipping in your notes came from there: it' : figs + ' clippings in your notes came from there: they') + ' won\u2019t show.' : ''),
    undone: () => pkForget(item) });
  if (ok) return;
  if (SIDE.list === list && !made) pkShow(null);
  // (Not deleted after all, as far as Drive says: their copy isn't needed.)
  if (item && !made && md5 && await pdfMd5(file).catch(() => null) === md5) pkForget(item);
}
const pkForget = item => { if (item) callServer('deleteFromTrash', { ids: [item.id] }).then(trSet, () => {}); };
// Move, by number (a long book; or by the keyboard).
function pkAskMove() {
  if (!PK.sel.size || sheet || !apReady()) return;
  const n = PK.sel.size;
  sheet = { mode: 'editpages', what: 'move', pages: pkChosen(), fileId: V.file.id };
  showSheet(sheetHead('Move ' + (n === 1 ? 'page ' + pkChosen()[0] : n + ' pages'), 'Move') +
    `<div class="fld"><label for="pkAfter">After page</label><input id="pkAfter" type="text" inputmode="numeric" autocomplete="off" placeholder="1 to ${V.doc.numPages}, or 0 for the start"></div>`, 'Move');
  $('#sheet').classList.add('head-mode', 'compact', 'pop');
  setTimeout(() => { const i = $('#pkAfter'); if (i) i.focus(); }, 60);
}
function pkSheetGo() {
  const s = sheet;
  if (!V.file || V.file.id !== s.fileId) { closeSheet(); return; }
  if (s.what === 'delete') { closeSheet(); pkDelete(s.pages, true); return; }
  const v = ($('#pkAfter') || {}).value || '', at = /^\s*\d+\s*$/.test(v) ? +v : -1;
  if (at < 0 || at > V.doc.numPages) { sheetMsg('Give a page from 1 to ' + V.doc.numPages + ', or 0 for the start.', true); return; }
  closeSheet();
  pkMoveTo(s.pages, at);
}

/* ---- in the PDF */
// The PDF with just these of its pages, in this order: the pages themselves,
// not copies, so their marks and links stay as they are. Those left out are
// really gone from the file: contents entries and links to them are taken
// out, and then everything that nothing uses any more. {bytes, marks: how
// many marks are on the pages kept}
async function orderPagesPdf(bytes, keep, names) {
  const P = await loadPdfLib(), { PDFName, PDFArray, PDFDict, PDFRef, PDFNumber, PDFStream } = P;
  const doc = await pdfLibOpen(bytes), cx = doc.context, cat = doc.catalog, N = k => PDFName.of(k), pages = doc.getPages();
  const rootRef = cat.get(N('Pages')), root = cx.lookup(rootRef), list = keep.map(q => pages[q - 1]);
  if (list.some(p => !p)) throw new Error('its pages have changed.');
  // Each with its own of what it may take from the pages above it, then all
  // straight under the first.
  for (const p of list) {
    const node = p.node;
    for (const k of ['Resources', 'MediaBox', 'CropBox', 'Rotate']) if (!node.get(N(k))) { const v = node.getInheritableAttribute(N(k)); if (v) node.set(N(k), v); }
    node.set(N('Parent'), rootRef);
  }
  for (const k of ['Resources', 'MediaBox', 'CropBox', 'Rotate']) root.delete(N(k));
  root.set(N('Kids'), cx.obj(list.map(p => p.ref)));
  root.set(N('Count'), PDFNumber.of(list.length));
  if (names) apWriteNames(doc, names, P); else cat.delete(N('PageLabels'));
  const stay = new Set(list.map(p => p.ref)), gone = new Set(pages.map(p => p.ref).filter(r => !stay.has(r)));
  let marks = 0;
  for (const p of list) {
    const an = p.node.lookup(N('Annots'));
    if (an instanceof PDFArray) for (let i = 0; i < an.size(); i++) { const a = an.lookup(i), t = a instanceof PDFDict ? String(a.get(N('Subtype')) || '').slice(1) : ''; if (MARK_NAMES[t]) marks++; }
  }
  if (gone.size) {
    // Where a destination goes: a page, or a name for one.
    let named = null;
    const word = v => { try { return v.decodeText(); } catch (err) { return null; } };
    const names2 = () => {
      named = new Map();
      const old = cat.lookup(N('Dests'));
      if (old instanceof PDFDict) for (const [k, v] of old.entries()) named.set(word(k), v);
      const tree = cat.lookup(N('Names')), seen = new Set();
      const walk = d => {
        if (!(d instanceof PDFDict) || seen.has(d)) return;
        seen.add(d);
        const ns = d.lookup(N('Names')), kids = d.lookup(N('Kids'));
        if (ns instanceof PDFArray) for (let i = 0; i + 1 < ns.size(); i += 2) named.set(word(ns.lookup(i)), ns.get(i + 1));
        if (kids instanceof PDFArray) for (let i = 0; i < kids.size(); i++) walk(kids.lookup(i));
      };
      if (tree instanceof PDFDict) walk(tree.lookup(N('Dests')));
    };
    const pageOf = (d, deep) => {
      d = cx.lookup(d);
      if (d instanceof PDFDict) d = d.lookup(N('D'));
      if (d instanceof PDFArray) return d.size() ? d.get(0) : null;
      if (!d || deep || !d.decodeText) return null;
      if (!named) names2();
      return pageOf(named.get(word(d)), true);
    };
    const lost = d => {
      if (d.get(N('Dest'))) return gone.has(pageOf(d.get(N('Dest'))));
      const a = d.lookup(N('A'));
      return a instanceof PDFDict && String(a.get(N('S'))) === '/GoTo' && gone.has(pageOf(a.get(N('D'))));
    };
    for (const p of list) {
      const an = p.node.lookup(N('Annots'));
      if (!(an instanceof PDFArray)) continue;
      const left = an.asArray().filter(x => { const a = cx.lookup(x); return !(a instanceof PDFDict && String(a.get(N('Subtype'))) === '/Link' && lost(a)); });
      if (left.length !== an.size()) p.node.set(N('Annots'), cx.obj(left));
    }
    // The contents: an entry for a page that's gone goes, unless it has
    // others under it. (How many show under each: kept right.)
    const seen = new Set();
    const prune = (up, depth) => {
      const kids = [];
      for (let ref = up.get(N('First')); ref instanceof PDFRef && !seen.has(ref);) {
        seen.add(ref);
        const d = cx.lookup(ref);
        if (!(d instanceof PDFDict)) break;
        const next = d.get(N('Next')), has = d.get(N('First')) && depth < 60;
        const under = has ? prune(d, depth + 1) : 0, off = lost(d);
        if (!off || under) {
          if (off) { d.delete(N('Dest')); d.delete(N('A')); }
          const c = d.lookup(N('Count'));
          kids.push({ ref, d, shown: 1 + (c instanceof PDFNumber && c.asNumber() > 0 ? c.asNumber() : 0) });
        }
        ref = next;
      }
      kids.forEach((x, i) => {
        if (i) x.d.set(N('Prev'), kids[i - 1].ref); else x.d.delete(N('Prev'));
        if (i < kids.length - 1) x.d.set(N('Next'), kids[i + 1].ref); else x.d.delete(N('Next'));
      });
      if (!kids.length) { ['First', 'Last', 'Count'].forEach(k => up.delete(N(k))); return 0; }
      up.set(N('First'), kids[0].ref); up.set(N('Last'), kids[kids.length - 1].ref);
      const was = up.lookup(N('Count')), sum = kids.reduce((s, x) => s + x.shown, 0);
      if (was instanceof PDFNumber) up.set(N('Count'), PDFNumber.of(was.asNumber() < 0 ? -sum : sum));
      return kids.length;
    };
    const ol = cat.lookup(N('Outlines'));
    if (ol instanceof PDFDict && ol.get(N('First')) && !prune(ol, 0)) cat.delete(N('Outlines'));
    const open = cat.lookup(N('OpenAction'));
    if (open && gone.has(pageOf(open))) cat.delete(N('OpenAction'));
    gone.forEach(r => cx.delete(r));
    // What nothing leads to now.
    const used = new Set(), todo = Object.values(cx.trailerInfo).filter(Boolean);
    while (todo.length) {
      const x = todo.pop();
      if (x instanceof PDFRef) { if (!used.has(x)) { used.add(x); const o = cx.lookup(x); if (o) todo.push(o); } }
      else if (x instanceof PDFArray) for (let i = 0; i < x.size(); i++) todo.push(x.get(i));
      else if (x instanceof PDFDict) for (const [, v] of x.entries()) todo.push(v);
      else if (x instanceof PDFStream) todo.push(x.dict);
    }
    for (const [ref] of cx.enumerateIndirectObjects()) if (!used.has(ref)) cx.delete(ref);
  }
  return { bytes: await doc.save(), marks };
}
