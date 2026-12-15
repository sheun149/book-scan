/* 책 스캔 — 실제 동작하는 책 스캐너 웹앱
   자동 넘김 스캔 · 4점 원근 보정 · 문서 필터 · 한글 OCR · PDF · IndexedDB · PWA */
(function () {
  'use strict';

  /* ============================ utils ============================ */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const VERSION = '1.1.0';
  const MONTH = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  function fmtSize(bytes) {
    if (!bytes) return '0MB';
    const mb = bytes / 1048576;
    return mb >= 1 ? mb.toFixed(1) + 'MB' : Math.max(1, Math.round(bytes / 1024)) + 'KB';
  }
  function fmtWhen(ts) {
    const d = new Date(ts), n = new Date();
    const sameDay = d.toDateString() === n.toDateString();
    const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (sameDay) return '오늘 ' + hm;
    const y = new Date(n.getTime() - 86400000);
    if (d.toDateString() === y.toDateString()) return '어제 ' + hm;
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }
  function downloadBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }

  /* ============================ icons ============================ */
  const P = {
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    flash: '<path d="M13.2 2.6L4.6 13.4h5.2l-.9 8 8.7-11.2h-5.3l.9-7.6z"/>',
    timer: '<circle cx="12" cy="13.2" r="7.3"/><path d="M12 9.6v3.7l2.3 1.7"/><path d="M9.4 2.8h5.2"/>',
    scan: '<path d="M3.6 8.6V5.4A1.8 1.8 0 015.4 3.6h3.2M20.4 8.6V5.4a1.8 1.8 0 00-1.8-1.8h-3.2M3.6 15.4v3.2a1.8 1.8 0 001.8 1.8h3.2M20.4 15.4v3.2a1.8 1.8 0 01-1.8 1.8h-3.2"/><path d="M8.4 12h7.2"/>',
    play: '<path d="M8 5.4l10 6.6-10 6.6z" fill="currentColor" stroke="none"/>',
    back: '<path d="M15 4.8L7.6 12 15 19.2"/>',
    next: '<path d="M9 4.8L16.4 12 9 19.2"/>',
    check: '<path d="M4.8 12.4l4.6 4.6L19.4 6.8"/>',
    plus: '<path d="M12 5.4v13.2M5.4 12h13.2"/>',
    info: '<circle cx="12" cy="12" r="8.4"/><path d="M12 11.2v5"/><circle cx="12" cy="8.1" r=".95" fill="currentColor" stroke="none"/>',
    spread: '<rect x="3.2" y="5" width="7.4" height="14" rx="1.4"/><rect x="13.4" y="5" width="7.4" height="14" rx="1.4"/>',
    text: '<path d="M5 6.4h14M5 12h9.5M5 17.6h11.5"/>',
    pdf: '<path d="M13.6 3.2H7.4A1.6 1.6 0 005.8 4.8v14.4a1.6 1.6 0 001.6 1.6h9.2a1.6 1.6 0 001.6-1.6V8.2l-4.6-5z"/><path d="M13.4 3.4v4.8h4.6"/>',
    camera: '<path d="M4.6 8.4h2.9l1.4-2.2h5.6l1.4 2.2h2.9a1.3 1.3 0 011.3 1.3v7.6a1.3 1.3 0 01-1.3 1.3H4.6a1.3 1.3 0 01-1.3-1.3v-7.6a1.3 1.3 0 011.3-1.3z"/><circle cx="11.9" cy="13.5" r="3.2"/>',
    books: '<path d="M12 4.2H5.6A1.4 1.4 0 004.2 5.6v13.6a1.4 1.4 0 001.4 1.4H12M12 4.2h6.4a1.4 1.4 0 011.4 1.4v13.6a1.4 1.4 0 01-1.4 1.4H12M12 3.4v17.6"/>',
    more: '<circle cx="5.6" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="18.4" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
    search: '<circle cx="11" cy="11" r="6.4"/><path d="M15.8 15.8L20 20"/>',
    copy: '<rect x="8.6" y="8.6" width="11" height="11" rx="2.2"/><path d="M15.4 5.4H6A1.6 1.6 0 004.4 7v9.4"/>',
    download: '<path d="M12 4.2v11M7.4 10.8L12 15.4l4.6-4.6M4.8 19.4h14.4"/>',
    lock: '<rect x="4.8" y="10.6" width="14.4" height="9.6" rx="2.4"/><path d="M8.4 10.4V8a3.6 3.6 0 017.2 0v2.4"/>',
    sparkle: '<path d="M12 3.2l1.9 5.4 5.4 1.9-5.4 1.9L12 17.8l-1.9-5.4L4.7 10.5l5.4-1.9z"/>',
    image: '<rect x="3.6" y="5" width="16.8" height="14" rx="2.2"/><circle cx="8.9" cy="10" r="1.5"/><path d="M4.4 16.6l4.3-4.1 3.6 3.3 2.6-2.2 4.2 3.7"/>',
    trash: '<path d="M4.6 7.2h14.8M9.4 7.2V5.4A1.4 1.4 0 0110.8 4h2.4a1.4 1.4 0 011.4 1.4v1.8M6.6 7.2l.9 11.4a1.6 1.6 0 001.6 1.4h5.8a1.6 1.6 0 001.6-1.4l.9-11.4"/>',
    gear: '<circle cx="12" cy="12" r="3.1"/><path d="M12 3.2v2.2M12 18.6v2.2M4.8 12H2.6M21.4 12h-2.2M6.9 6.9L5.4 5.4M18.6 18.6l-1.5-1.5M17.1 6.9l1.5-1.5M5.4 18.6l1.5-1.5"/>',
    install: '<path d="M12 3.8v10.4M7.8 10.2L12 14.4l4.2-4.2"/><path d="M4.6 16.4v1.8A1.8 1.8 0 006.4 20h11.2a1.8 1.8 0 001.8-1.8v-1.8"/>',
    refresh: '<path d="M19.4 12a7.4 7.4 0 11-2.2-5.2"/><path d="M19.8 4.2v4.2h-4.2"/>',
    split: '<path d="M12 3.4v17.2" stroke-dasharray="2.4 2.4"/><rect x="3.2" y="5.2" width="6.4" height="13.6" rx="1.2"/><rect x="14.4" y="5.2" width="6.4" height="13.6" rx="1.2"/>',
    sound: '<path d="M5 9.4h3.2L12.6 6v12L8.2 14.6H5z"/><path d="M16.2 9.6a3.4 3.4 0 010 4.8M18.6 7.4a6.6 6.6 0 010 9.2"/>',
    pen: '<path d="M16.6 4.2l3.2 3.2-11 11H5.6v-3.2z"/><path d="M14.4 6.4l3.2 3.2"/>'
  };
  function paintIcons(root) {
    $$('.ico[data-i]', root || document).forEach(el => {
      if (el.dataset.done) return;
      const p = P[el.dataset.i];
      if (!p) return;
      el.dataset.done = '1';
      el.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>';
    });
  }

  /* ============================ state ============================ */
  const defaultSettings = { autoScan: true, holdMs: 800, shutterSound: true, filter: 'doc', mode: 'spread', quickSave: false };
  const S = {
    settings: Object.assign({}, defaultSettings),
    book: null,
    pages: [],
    library: { books: [], folder: '', query: '' },
    cam: { stream: null, on: false, torch: false, timer: 0, flash: 'auto', det: null, res: { w: 0, h: 0 } },
    auto: { on: true, phase: 'idle', armed: false, stillSince: 0, motion: 0, prev: null, capturing: false, hold: 800, shootAt: 0, pendingArm: false, saved: 0 },
    edit: null,
    editQueue: [],
    ocr: { running: false, view: 'all', results: [], worker: null },
    pdf: { size: 'a4', quality: 'std' },
    installPrompt: null
  };

  /* ============================ IndexedDB ============================ */
  const DB_NAME = 'book-scan-db';
  let dbPromise = null;
  function db() {
    if (!dbPromise) dbPromise = new Promise((res, rej) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('books')) d.createObjectStore('books', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('pages')) {
          const ps = d.createObjectStore('pages', { keyPath: 'id' });
          ps.createIndex('bookId', 'bookId', { unique: false });
        }
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv', { keyPath: 'k' });
      };
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    return dbPromise;
  }
  function reqP(req) { return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); }); }
  async function dbGet(store, key) { return reqP((await db()).transaction(store).objectStore(store).get(key)); }
  async function dbAll(store) { return reqP((await db()).transaction(store).objectStore(store).getAll()); }
  async function dbPut(store, val) { return reqP((await db()).transaction(store, 'readwrite').objectStore(store).put(val)); }
  async function dbDel(store, key) { return reqP((await db()).transaction(store, 'readwrite').objectStore(store).delete(key)); }
  async function dbClear(store) { return reqP((await db()).transaction(store, 'readwrite').objectStore(store).clear()); }

  async function saveSettings() {
    await dbPut('kv', { k: 'settings', v: S.settings });
  }
  async function loadSettings() {
    const row = await dbGet('kv', 'settings');
    if (row && row.v) S.settings = Object.assign({}, defaultSettings, row.v);
    S.auto.on = S.settings.autoScan;
    S.auto.hold = S.settings.holdMs;
  }

  /* ============================ toast / sheets ============================ */
  let toastT;
  function toast(msg, ms) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), ms || 2400);
  }
  function openSheet(id) {
    $('#scrim').classList.add('on');
    $$('.sheet').forEach(s => s.classList.remove('on'));
    const el = $('#' + id);
    if (el) el.classList.add('on');
  }
  function closeSheets() {
    $('#scrim').classList.remove('on');
    $$('.sheet').forEach(s => s.classList.remove('on'));
  }
  let confirmCb = null;
  function askConfirm(title, body, btn, cb) {
    $('#cfTitle').textContent = title;
    $('#cfBody').textContent = body;
    $('#cfYes').textContent = btn || '삭제';
    confirmCb = cb;
    openSheet('sheetConfirm');
  }

  /* ============================ screens ============================ */
  function show(id) {
    if (id !== 's-camera') stopCamera();
    try { $('#app').scrollTop = 0; $('#app').scrollLeft = 0; } catch (e) {}
    $$('.screen').forEach(s => s.classList.toggle('on', s.id === id));
    if (id === 's-library') renderLibrary();
  }

  /* ============================ clock ============================ */
  function tickClock() {
    const d = new Date();
    const txt = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    $$('.sbar').forEach(el => { el.innerHTML = '<span>' + txt + '</span><span class="si"></span>'; });
  }

  /* ============================ library ============================ */
  const coverTints = ['c1', 'c2', 'c3'];
  const urlCache = new Map();   // id + ':t' | ':f' -> objectURL
  function blobUrl(page, key, blob) {
    if (!page || !blob) return '';
    const k = page.id + ':' + key;
    if (!urlCache.has(k)) urlCache.set(k, URL.createObjectURL(blob));
    return urlCache.get(k);
  }
  function thumbUrl(page) { return page ? blobUrl(page, 't', page.thumb) : ''; }
  function fullUrl(page) { return page ? blobUrl(page, 'f', page.blob) : ''; }
  function dropUrls(id) {
    ['t', 'f'].forEach(k => {
      const key = id + ':' + k;
      if (urlCache.has(key)) { URL.revokeObjectURL(urlCache.get(key)); urlCache.delete(key); }
    });
  }
  async function pagesOf(book) {
    const all = await dbAll('pages');
    const byId = {};
    all.forEach(p => { byId[p.id] = p; });
    return (book.pageIds || []).map(id => byId[id]).filter(Boolean);
  }

  async function renderLibrary() {
    const books = (await dbAll('books')).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    S.library.books = books;
    const allPages = await dbAll('pages');
    const month = MONTH();
    const monthPages = allPages.filter(p => (p.createdAt || '').slice(0, 7) === month);
    const totalBytes = allPages.reduce((n, p) => n + (p.size || 0), 0);

    $('#statPages').textContent = monthPages.length;
    $('#statBooks').textContent = books.length;
    $('#statSize').textContent = fmtSize(totalBytes);
    $('#statCard').classList.toggle('zero', monthPages.length === 0);

    const dayMs = 86400000, today = new Date(); today.setHours(0, 0, 0, 0);
    const counts = [];
    for (let i = 6; i >= 0; i--) {
      const d0 = today.getTime() - i * dayMs;
      counts.push(allPages.filter(p => p.createdAt && new Date(p.createdAt).setHours(0, 0, 0, 0) === d0).length);
    }
    const mx = Math.max(1, ...counts);
    $$('#statBars i').forEach((el, i) => {
      const v = counts[i];
      el.style.height = (v ? Math.max(8, Math.round(v / mx * 100)) : 0) + '%';
      el.classList.toggle('hi', i === counts.length - 1 && v > 0);
    });

    const ocrCount = monthPages.filter(p => p.ocrAt).length;
    $('#proSub').textContent = '지금은 무료로 전부 쓸 수 있어요 · 이번 달 OCR ' + ocrCount + '장';

    const q = S.library.query.trim().toLowerCase();
    let list = books.filter(b => !S.library.folder || b.folder === S.library.folder);
    if (q) list = list.filter(b => (b.title || '').toLowerCase().includes(q));
    $('#listCount').textContent = list.length + '권';
    $('#listTitle').textContent = S.library.folder ? S.library.folder + ' 스캔' : '최근 스캔';

    const listEl = $('#bookList');
    listEl.innerHTML = list.map((b, i) => {
      const first = allPages.find(p => p.id === (b.pageIds || [])[0]);
      const url = thumbUrl(first);
      const n = (b.pageIds || []).length;
      const bytes = (b.pageIds || []).reduce((s, id) => { const p = allPages.find(x => x.id === id); return s + (p ? (p.size || 0) : 0); }, 0);
      const txtPages = allPages.filter(p => p.bookId === b.id && p.text).length;
      const tint = coverTints[i % 3];
      const bg = url ? 'background-image:url(' + url + ')' : '';
      const initial = (b.title || '책').replace(/\s+/g, '').slice(0, 2);
      return '<div class="bookcard" data-id="' + b.id + '">' +
        '<span class="cover ' + tint + '" style="' + bg + '">' + (url ? '' : '<span>' + esc(initial) + '</span>') + '</span>' +
        '<div class="bc-t">' +
          '<b>' + esc(b.title || '제목 없는 책') + '</b>' +
          '<span>' + fmtWhen(b.updatedAt || b.createdAt) + ' · ' + n + '장 · ' + fmtSize(bytes) + '</span>' +
          '<div class="bc-badges">' +
            (n === 0 ? '<span class="bdg sync">비어 있음</span>' : '<span class="bdg live">' + (txtPages === n ? '텍스트 완료' : '스캔 ' + n + '장') + '</span>') +
            (txtPages ? '<span class="bdg sync">텍스트 ' + txtPages + '장</span>' : '') +
            (b.folder ? '<span class="bdg sync">' + esc(b.folder) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<span class="ico bc-ch" data-i="next"></span>' +
      '</div>';
    }).join('');
    paintIcons(listEl);

    const empty = books.length === 0;
    $('#emptyCard').hidden = !empty;
    if (empty) {
      $('#emptyCard').hidden = false;
    } else if (list.length === 0) {
      listEl.innerHTML = '<div class="emptycard"><b>해당하는 책이 없어요</b><p>다른 분류를 골라 보거나 새로 스캔해 보세요.</p></div>';
      $('#emptyCard').hidden = true;
    }
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  $('#bookList').addEventListener('click', e => {
    const card = e.target.closest('.bookcard');
    if (!card) return;
    openBook(card.dataset.id);
  });
  $('#folderBar').addEventListener('click', e => {
    const b = e.target.closest('.fold');
    if (!b) return;
    $$('#folderBar .fold').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    S.library.folder = b.dataset.folder;
    renderLibrary();
  });

  async function openBook(id) {
    const b = await dbGet('books', id);
    if (!b) return;
    S.book = b;
    S.pages = await pagesOf(b);
    $('#pageCount').textContent = S.pages.length;
    renderPages();
    show('s-pages');
  }

  /* library search */
  let searchOpen = false;
  $('#libSearchBtn').addEventListener('click', () => {
    searchOpen = !searchOpen;
    let row = $('#libSearchRow');
    if (!row) {
      row = document.createElement('div');
      row.id = 'libSearchRow';
      row.className = 'field';
      row.style.margin = '0 0 4px';
      row.innerHTML = '<div class="inp"><input id="libSearchInput" type="search" placeholder="책 제목으로 찾기" autocomplete="off"/></div>';
      $('#libScan').after(row);
      $('#libSearchInput').addEventListener('input', ev => { S.library.query = ev.target.value; renderLibrary(); });
    }
    row.hidden = !searchOpen;
    if (searchOpen) $('#libSearchInput').focus();
    else { S.library.query = ''; renderLibrary(); }
  });

  /* ============================ new book ============================ */
  function openNewBook() {
    $('#newTitle').value = '';
    $$('#newFolder button').forEach((b, i) => b.classList.toggle('on', i === 0));
    openSheet('sheetNew');
    setTimeout(() => { try { $('#newTitle').focus(); } catch (e) {} }, 260);
  }
  $('#newFolder').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $$('#newFolder button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
  });
  $('#newStart').addEventListener('click', async () => {
    const title = $('#newTitle').value.trim() || ('새 책 ' + new Date().getMonth() + 1 + '/' + new Date().getDate());
    const folder = ($('#newFolder button.on') || {}).dataset ? $('#newFolder button.on').dataset.folder : '';
    const book = { id: uid(), title, folder, createdAt: Date.now(), updatedAt: Date.now(), pageIds: [] };
    await dbPut('books', book);
    S.book = book;
    S.pages = [];
    closeSheets();
    openCamera();
  });
  $('#newTitle').addEventListener('keydown', e => { if (e.key === 'Enter') $('#newStart').click(); });

  /* ============================ camera ============================ */
  const video = $('#cam');
  const camStage = $('#camStage');
  const quadCanvas = $('#camQuad');
  const quadCtx = quadCanvas ? quadCanvas.getContext('2d') : null;
  const camHint = $('#camHint');
  const camHintTxt = $('#camHintTxt');
  let loopT = null;

  function syncCamHeader() {
    if (!S.book) { $('#camBook').textContent = '스캔할 책을 골라 주세요'; return; }
    const n = (S.book.pageIds || []).length;
    $('#camBook').textContent = '《' + S.book.title + '》' + (n ? ' ' + (n + 1) + '장째부터' : ' 첫 장부터');
  }
  function applyModeUI() {
    const single = S.settings.mode === 'single';
    $('#modeTxt').textContent = single ? '1면' : '2면';
    $('#modeBtn').classList.toggle('on', !single);
    updateCamHint();
  }
  function syncAutoSwitch() {
    const on = S.auto.on && S.cam.on;
    const sw = $('#autoSwitch');
    sw.classList.toggle('on', S.auto.on);
    sw.setAttribute('aria-checked', S.auto.on ? 'true' : 'false');
    $('#autocard').classList.toggle('on', S.auto.on);
    $$('#holdChips .hchip').forEach(c => c.classList.toggle('on', +c.dataset.ms === S.auto.hold));
  }

  const PHASE = {
    idle: { t: '카메라를 준비하는 중', s: '잠시만요', icon: 'scan' },
    detect: { t: '책 넘김 감지 중', s: '책장을 넘기면 자동으로 찍어요', icon: 'scan' },
    hold: { t: '정지 확인중', s: '페이지가 멈췄는지 확인하는 중', icon: 'timer' },
    shot: { t: '찰칵 · 저장했어요', s: '다음 장을 넘겨 주세요', icon: 'check' },
    off: { t: '자동 스캔 꺼짐', s: '셔터를 눌러 직접 찍어 주세요', icon: 'scan' },
    nocam: { t: '카메라 꺼짐', s: '사진을 불러와 스캔할 수 있어요', icon: 'image' },
    wait: { t: '넘김을 기다리는 중', s: '책장을 한 번 넘겨 주세요', icon: 'scan' }
  };
  function setPhase(p) {
    S.auto.phase = p;
    const conf = PHASE[p] || PHASE.idle;
    const badge = $('#autoBadge');
    badge.classList.remove('hold', 'shot', 'off');
    if (p === 'off' || p === 'nocam') badge.classList.add('off');
    else if (p === 'hold') badge.classList.add('hold');
    else if (p === 'shot') badge.classList.add('shot');
    const dots = (p === 'detect' || p === 'wait') ? '<span class="dots"><i></i><i></i><i></i></span>' : '';
    const holdLbl = (S.auto.hold / 1000).toFixed(1).replace('.0', '.0');
    $('#abTitle').innerHTML = (p === 'hold' ? '정지 확인 (' + holdLbl + '초)' : conf.t) + dots;
    $('#abSub').textContent = conf.s;
    $('#abIc').innerHTML = '<span class="ico s16"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + (P[conf.icon] || '') + '</svg></span>';
    const bar = $('#abBar');
    if (p !== 'hold') { bar.style.transition = 'none'; bar.style.width = '0%'; }
  }

  let audioCtx = null;
  function shutterSound() {
    if (!S.settings.shutterSound) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const t0 = audioCtx.currentTime;
      const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * 0.055), audioCtx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) {
        const k = i / ch.length;
        ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, 3.2) * 0.5;
      }
      const src = audioCtx.createBufferSource(); src.buffer = buf;
      const hp = audioCtx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1600;
      const g = audioCtx.createGain(); g.gain.value = 0.55;
      src.connect(hp); hp.connect(g); g.connect(audioCtx.destination);
      src.start(t0);
      // 두 번째 '찰칵'
      const src2 = audioCtx.createBufferSource(); src2.buffer = buf;
      const g2 = audioCtx.createGain(); g2.gain.value = 0.3;
      src2.connect(hp); hp.connect(g2); g2.connect(audioCtx.destination);
      src2.start(t0 + 0.075);
    } catch (e) { /* 소리는 없어도 된다 */ }
  }
  function flashFx() {
    const f = $('#flashFx');
    f.classList.remove('go');
    void f.offsetWidth;
    f.classList.add('go');
  }

  function camFail(err) {
    S.cam.on = false;
    camStage.classList.add('nocam');
    camStage.classList.remove('live');
    $('#camFallback').hidden = false;
    const name = (err && err.name) || '';
    let msg = '권한이 막혔거나 PC예요. 사진을 불러와도 스캔·보정·OCR·PDF를 똑같이 쓸 수 있어요.';
    if (name === 'NotAllowedError' || name === 'SecurityError') msg = '카메라 권한이 거부됐어요. 주소창의 자물쇠에서 카메라를 허용하거나, 사진을 불러와 주세요.';
    else if (name === 'NotFoundError' || name === 'OverconstrainedError') msg = '이 기기에서 쓸 수 있는 카메라를 찾지 못했어요. 사진을 불러와 주세요.';
    else if (name === 'NotReadableError') msg = '다른 앱이 카메라를 쓰고 있어요. 그 앱을 닫고 다시 시도해 주세요.';
    else if (name === 'NoAPI') msg = '이 브라우저는 카메라를 지원하지 않아요. 사진을 불러와 스캔해 주세요.';
    else if (name === 'TimeoutError') msg = '카메라가 응답하지 않아요. 권한 창이 떠 있으면 허용을 눌러 주세요. 사진을 불러와도 똑같이 스캔할 수 있어요.';
    $('#cfMsg').textContent = msg;
    setPhase('nocam');
    syncAutoSwitch();
  }

  /* --- 고해상도 + 연속 자동초점 요청 --- */
  const CAM_ATTEMPTS = [
    { audio: false, video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 2160 }, height: { ideal: 3840 },
      frameRate: { ideal: 30 },
      focusMode: { ideal: 'continuous' },
      resizeMode: { ideal: 'none' }
    } },
    { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } },
    { audio: false, video: { facingMode: 'environment' } },
    { audio: false, video: true }
  ];
  function withTimeout(p, ms) {
    return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej({ name: 'TimeoutError' }), ms))]);
  }
  async function openStream() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw { name: 'NoAPI' };
    let last = null;
    for (let i = 0; i < CAM_ATTEMPTS.length; i++) {
      try { return await withTimeout(navigator.mediaDevices.getUserMedia(CAM_ATTEMPTS[i]), 9000); }
      catch (e) {
        last = e;
        const n = (e && e.name) || '';
        if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'TimeoutError') throw e;
      }
    }
    throw last || { name: 'NotFoundError' };
  }
  /* 스트림이 저해상도로 열렸으면 기기가 지원하는 최대치까지 끌어올리고, 연속 자동초점을 요청 */
  async function boostStream(stream) {
    const track = stream.getVideoTracks()[0];
    if (!track) return;
    let caps = {};
    try { caps = (track.getCapabilities ? track.getCapabilities() : {}) || {}; } catch (e) { caps = {}; }
    let cur = {};
    try { cur = (track.getSettings ? track.getSettings() : {}) || {}; } catch (e) {}
    const longNow = Math.max(cur.width || 0, cur.height || 0);
    const longMax = Math.max((caps.width && caps.width.max) || 0, (caps.height && caps.height.max) || 0);
    if (longMax && longNow && longNow < longMax * 0.88) {
      const ar = (cur.width && cur.height) ? cur.width / cur.height : 9 / 16;
      const longWant = Math.min(longMax, 2600);
      const w = Math.round(longWant * Math.min(1, ar));
      const h = Math.round(longWant * Math.min(1, 1 / ar));
      try { await track.applyConstraints({ width: { ideal: w }, height: { ideal: h } }); } catch (e) {}
    }
    const fm = caps.focusMode || [];
    if (fm.indexOf('continuous') >= 0) {
      try { await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) {}
    }
    const exp = caps.exposureMode || [];
    if (exp.indexOf('continuous') >= 0) {
      try { await track.applyConstraints({ advanced: [{ exposureMode: 'continuous' }] }); } catch (e) {}
    }
  }

  async function startCamera() {
    stopCamera();
    $('#camFallback').hidden = true;
    camStage.classList.add('nocam');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { camFail({ name: 'NoAPI' }); return false; }
    setPhase('idle');
    try {
      const stream = await openStream();
      S.cam.stream = stream;
      S.cam.on = true;
      S.cam.track = stream.getVideoTracks()[0];
      const caps = (S.cam.track && S.cam.track.getCapabilities) ? (S.cam.track.getCapabilities() || {}) : {};
      S.cam.torchCap = !!caps.torch;
      S.cam.res = { w: 0, h: 0 };
      try { video.srcObject = stream; } catch (e) {}
      try { await Promise.race([video.play(), sleep(1600)]); } catch (e) { /* 자동재생 실패해도 프레임은 온다 */ }
      for (let i = 0; i < 14 && !video.videoWidth; i++) await sleep(120);
      camStage.classList.remove('nocam');
      camStage.classList.add('live');
      $('#camFallback').hidden = true;
      await boostStream(stream);
      await sleep(240);
      S.cam.res = { w: video.videoWidth, h: video.videoHeight };
      syncAutoSwitch();
      if (S.auto.on) setPhase('wait'); else setPhase('off');
      startLoop();
      startOverlay();
      updateCamHint();
      return true;
    } catch (err) {
      camFail(err);
      return false;
    }
  }
  function stopCamera() {
    if (loopT) { clearInterval(loopT); loopT = null; }
    stopOverlay();
    if (S.cam.stream) { S.cam.stream.getTracks().forEach(t => { try { t.stop(); } catch (e) {} }); }
    S.cam.stream = null; S.cam.on = false; S.cam.track = null;
    S.cam.det = null;
    S.auto.prev = null; S.auto.armed = false; S.auto.stillSince = 0; S.auto.motion = 0;
    S.auto.capturing = false; S.auto.pendingArm = false;
    camDet.quad = null; camDet.at = 0; camDet.fills = false;
    disp.quad = null; disp.alpha = 0;
    if (quadCtx) quadCtx.clearRect(0, 0, quadCanvas.width, quadCanvas.height);
    if (camHint) camHint.hidden = true;
    try { video.srcObject = null; } catch (e) {}
  }

  /* ============================ 책 영역 실시간 인식 ============================ */
  /* 고정 네모 대신, 프레임에서 가장 큰 밝은 종이 덩어리를 찾아 4점 외곽선을 그린다 */
  const detCanvas = document.createElement('canvas');
  const detCtx = detCanvas.getContext('2d', { willReadFrequently: true });
  let detGray = null, detMask = null, detLab = null, detStack = null, detN = 0;
  const camDet = { quad: null, at: 0, fills: false, score: 0 };
  const disp = { quad: null, alpha: 0 };

  function otsuThresh(hist, total) {
    let sum = 0;
    for (let v = 0; v < 256; v++) sum += v * hist[v];
    let sumB = 0, wB = 0, best = -1, th = 128;
    for (let v = 0; v < 256; v++) {
      wB += hist[v];
      if (!wB) continue;
      const wF = total - wB;
      if (!wF) break;
      sumB += v * hist[v];
      const mB = sumB / wB, mF = (sum - sumB) / wF;
      const between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; th = v; }
    }
    return th;
  }
  function polyArea(q) {
    let a = 0;
    for (let i = 0; i < q.length; i++) {
      const p = q[i], r = q[(i + 1) % q.length];
      a += p[0] * r[1] - r[0] * p[1];
    }
    return Math.abs(a) / 2;
  }
  function quadConvex(q) {
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
      const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (Math.abs(cr) < 1e-6) return false;
      const s = cr > 0 ? 1 : -1;
      if (!sign) sign = s; else if (s !== sign) return false;
    }
    return true;
  }
  /* src: video 또는 canvas. 좌표는 프레임 기준 퍼센트(0~100) 4점, tl→tr→br→bl */
  function findPageQuad(src, sw, sh) {
    sw = sw || 100; sh = sh || 100;
    if (!sw || !sh) return null;
    const dw = 240;
    const dh = Math.max(120, Math.round(dw * sh / sw));
    if (detCanvas.width !== dw || detCanvas.height !== dh) { detCanvas.width = dw; detCanvas.height = dh; }
    try { detCtx.drawImage(src, 0, 0, dw, dh); } catch (e) { return null; }
    let data;
    try { data = detCtx.getImageData(0, 0, dw, dh).data; } catch (e) { return null; }
    const n = dw * dh;
    if (detN !== n) {
      detGray = new Uint8Array(n); detMask = new Uint8Array(n);
      detLab = new Int32Array(n); detStack = new Int32Array(n); detN = n;
    }
    const hist = new Uint32Array(256);
    for (let i = 0, j = 0; j < n; i += 4, j++) {
      const g = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) | 0;
      detGray[j] = g; hist[g]++;
    }
    const th = otsuThresh(hist, n);
    const lab = detLab, mask = detMask, stack = detStack;
    lab.fill(0);
    for (let j = 0; j < n; j++) mask[j] = detGray[j] > th ? 1 : 0;

    let bestId = 0, bestCount = 0, bx0 = 0, bx1 = 0, by0 = 0, by1 = 0;
    let id = 0;
    const comps = [];
    for (let s = 0; s < n; s++) {
      if (!mask[s] || lab[s]) continue;
      id++;
      let sp = 0; stack[sp++] = s; lab[s] = id;
      let count = 0, minX = dw, maxX = -1, minY = dh, maxY = -1;
      while (sp) {
        const p = stack[--sp];
        const y = (p / dw) | 0, x = p - y * dw;
        count++;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy; if (yy < 0 || yy >= dh) continue;
          const row = yy * dw;
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const xx = x + dx; if (xx < 0 || xx >= dw) continue;
            const q = row + xx;
            if (mask[q] && !lab[q]) { lab[q] = id; stack[sp++] = q; }
          }
        }
      }
      if (count >= n * 0.015) comps.push({ id: id, count: count, x0: minX, x1: maxX, y0: minY, y1: maxY });
      if (count > bestCount) { bestCount = count; bestId = id; bx0 = minX; bx1 = maxX; by0 = minY; by1 = maxY; }
    }
    if (!bestId || bestCount < n * 0.05) return null;

    /* 2면(펼친 책): 접힘선·그림자로 두 페이지가 따로 잡히면 높이가 비슷하고 옆으로 붙은 덩어리를 합칩니다 */
    let group = [{ id: bestId, count: bestCount, x0: bx0, x1: bx1, y0: by0, y1: by1 }];
    if (S.settings.mode === 'spread' && comps.length > 1) {
      comps.sort((a, b) => b.count - a.count);
      let grew = true, guard = 0;
      while (grew && guard++ < 4) {
        grew = false;
        for (let i = 0; i < comps.length; i++) {
          const c = comps[i];
          if (group.some(g => g.id === c.id)) continue;
          const ch = c.y1 - c.y0 + 1;
          if (ch < (by1 - by0 + 1) * 0.45) continue;
          for (let k = 0; k < group.length; k++) {
            const g = group[k];
            const overlap = Math.min(g.y1, c.y1) - Math.max(g.y0, c.y0);
            const minH = Math.min(g.y1 - g.y0 + 1, ch);
            const gap = Math.max(0, Math.max(g.x0, c.x0) - Math.min(g.x1, c.x1));
            if (overlap > minH * 0.55 && gap < dw * 0.07) { group.push(c); grew = true; break; }
          }
        }
      }
    }
    if (group.length > 1) {
      bestCount = 0;
      bx0 = dw; bx1 = -1; by0 = dh; by1 = -1;
      for (const g of group) {
        bestCount += g.count;
        if (g.x0 < bx0) bx0 = g.x0; if (g.x1 > bx1) bx1 = g.x1;
        if (g.y0 < by0) by0 = g.y0; if (g.y1 > by1) by1 = g.y1;
      }
      if (bestCount < n * 0.05) return null;
    }
    const inG = new Uint8Array(id + 1);
    for (const g of group) inG[g.id] = 1;
    const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1;
    if (bw < dw * 0.16 || bh < dh * 0.16) return null;
    const fills = (bw > dw * 0.96 && bh > dh * 0.96);

    // 네 꼭짓점: 덩어리 안 극값 픽셀들을 6% 범위에서 평균해 흔들림을 줄인다
    const tol = Math.max(1.6, Math.min(bw, bh) * 0.06);
    const bx = [0, 0, 0, 0], by = [0, 0, 0, 0], bc = [0, 0, 0, 0];
    let s0 = -1e9, s1 = -1e9, s2 = -1e9, s3 = -1e9;
    for (let y = by0; y <= by1; y++) {
      const row = y * dw;
      for (let x = bx0; x <= bx1; x++) {
        if (!inG[lab[row + x]]) continue;
        const a = -(x + y), b = x - y, c = x + y, d = y - x;
        if (a > s0) s0 = a; if (b > s1) s1 = b; if (c > s2) s2 = c; if (d > s3) s3 = d;
      }
    }
    for (let y = by0; y <= by1; y++) {
      const row = y * dw;
      for (let x = bx0; x <= bx1; x++) {
        if (!inG[lab[row + x]]) continue;
        if (-(x + y) >= s0 - tol) { bx[0] += x; by[0] += y; bc[0]++; }
        if (x - y >= s1 - tol) { bx[1] += x; by[1] += y; bc[1]++; }
        if (x + y >= s2 - tol) { bx[2] += x; by[2] += y; bc[2]++; }
        if (y - x >= s3 - tol) { bx[3] += x; by[3] += y; bc[3]++; }
      }
    }
    const q = [];
    for (let k = 0; k < 4; k++) {
      if (!bc[k]) return null;
      q.push([bx[k] / bc[k], by[k] / bc[k]]);
    }
    if (!quadConvex(q)) return null;
    const area = polyArea(q);
    if (area < n * 0.045) return null;
    if (area / (bw * bh) < 0.55) return null;

    const cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4;
    const cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
    const out = q.map(p => {
      const dx = p[0] - cx, dy = p[1] - cy;
      const L = Math.hypot(dx, dy) || 1;
      return [clamp((p[0] + dx / L * 1.0) / dw * 100, 0, 100), clamp((p[1] + dy / L * 1.0) / dh * 100, 0, 100)];
    });
    return { quad: out, fills: fills, score: bestCount / n, th: th };
  }

  let detAt = 0;
  function detectNow() {
    if (!S.cam.on || !video.videoWidth || video.readyState < 2) return;
    if (!S.cam.res.w) S.cam.res = { w: video.videoWidth, h: video.videoHeight };
    const now = performance.now();
    if (now - detAt < 300) return;
    detAt = now;
    let r = null;
    try { r = findPageQuad(video, video.videoWidth, video.videoHeight); } catch (e) { r = null; }
    if (r && !r.fills) {
      camDet.quad = r.quad; camDet.at = now; camDet.fills = false; camDet.score = r.score;
    } else {
      camDet.quad = null;
      camDet.fills = !!(r && r.fills);
      camDet.at = r ? now : 0;
      camDet.score = r ? r.score : 0;
    }
    S.cam.det = { quad: camDet.quad, at: camDet.at, fills: camDet.fills, score: camDet.score };
    updateCamHint();
  }

  function updateCamHint() {
    if (!camHint || !camHintTxt) return;
    if (!S.cam.on) { camHint.hidden = true; return; }
    camHint.hidden = false;
    const fresh = camDet.quad && performance.now() - camDet.at < 1500;
    if (fresh) {
      camHint.classList.add('found');
      camHintTxt.textContent = '책을 잡았어요 · 넘기면 자동으로 찍혀요';
    } else if (camDet.fills) {
      camHint.classList.add('found');
      camHintTxt.textContent = '화면 전체가 책이에요 · 넘기면 찍혀요';
    } else {
      camHint.classList.remove('found');
      camHintTxt.textContent = '책을 화면 안에 비추면 알아서 잡아요 · 네모 칸에 맞출 필요 없어요';
    }
  }

  let rafT = null, lastDraw = 0;
  function startOverlay() {
    if (rafT || !quadCtx) return;
    const step = t => {
      rafT = requestAnimationFrame(step);
      if (t - lastDraw < 32) return;
      lastDraw = t;
      drawOverlay();
    };
    rafT = requestAnimationFrame(step);
  }
  function stopOverlay() {
    if (rafT) cancelAnimationFrame(rafT);
    rafT = null; lastDraw = 0;
  }
  function drawOverlay() {
    if (!quadCtx || !S.cam.on) return;
    const st = camStage.getBoundingClientRect();
    const W = Math.round(st.width), H = Math.round(st.height);
    if (!W || !H) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (quadCanvas.width !== Math.round(W * dpr) || quadCanvas.height !== Math.round(H * dpr)) {
      quadCanvas.width = Math.round(W * dpr); quadCanvas.height = Math.round(H * dpr);
    }
    const ctx = quadCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const now = performance.now();
    const tgt = (camDet.quad && now - camDet.at < 1500) ? camDet.quad : null;
    if (tgt) {
      if (!disp.quad) disp.quad = tgt.map(p => p.slice());
      else disp.quad = disp.quad.map((p, i) => [p[0] + (tgt[i][0] - p[0]) * 0.24, p[1] + (tgt[i][1] - p[1]) * 0.24]);
      disp.alpha = Math.min(1, disp.alpha + 0.1);
    } else if (disp.alpha > 0) {
      disp.alpha = Math.max(0, disp.alpha - 0.09);
      if (disp.alpha === 0) disp.quad = null;
    }
    if (disp.quad && disp.alpha > 0.03) {
      const vw = video.videoWidth || 1, vh = video.videoHeight || 1;
      const scale = Math.max(W / vw, H / vh);
      const ox = (W - vw * scale) / 2, oy = (H - vh * scale) / 2;
      const pts = disp.quad.map(p => [p[0] / 100 * vw * scale + ox, p[1] / 100 * vh * scale + oy]);
      ctx.save();
      ctx.globalAlpha = disp.alpha;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fillStyle = 'rgba(96,146,255,.10)';
      ctx.fill();
      ctx.shadowColor = 'rgba(96,150,255,.9)';
      ctx.shadowBlur = 14;
      ctx.strokeStyle = '#9CC4FF';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = disp.alpha;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(pts[i][0], pts[i][1], 4.4, 0, Math.PI * 2);
        ctx.fillStyle = '#fff'; ctx.fill();
        ctx.lineWidth = 2.2; ctx.strokeStyle = '#5B93FF'; ctx.stroke();
      }
      ctx.restore();
    } else if (S.settings.mode === 'spread') {
      /* 인식 전: 네모 대신 화면 전체 안내 + 얇은 중앙 분할선만 */
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.20)';
      ctx.lineWidth = 1;
      ctx.setLineDash([7, 8]);
      ctx.beginPath();
      ctx.moveTo(W / 2, 84);
      ctx.lineTo(W / 2, H - 250);
      ctx.stroke();
      ctx.restore();
    }
  }

  /* ---- motion detection ---- */
  const mCanvas = document.createElement('canvas');
  mCanvas.width = 160; mCanvas.height = 120;
  const mCtx = mCanvas.getContext('2d', { willReadFrequently: true });
  const MOVE_T = 7.0, STILL_T = 3.2;

  function startLoop() {
    if (loopT) clearInterval(loopT);
    loopT = setInterval(tick, 140);
  }
  function tick() {
    if (!S.cam.on || !video.videoWidth) return;
    try { mCtx.drawImage(video, 0, 0, 160, 120); } catch (e) { return; }
    const d = mCtx.getImageData(0, 0, 160, 120).data;
    const gray = new Uint8Array(160 * 120);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) gray[j] = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    let mad = 0;
    if (S.auto.prev) {
      let s = 0;
      for (let j = 0; j < gray.length; j++) s += Math.abs(gray[j] - S.auto.prev[j]);
      mad = s / gray.length;
    }
    S.auto.prev = gray;
    S.auto.motion = S.auto.motion * 0.5 + mad * 0.5;
    $('#motionBar').style.transform = 'scaleX(' + Math.min(1, S.auto.motion / 30).toFixed(3) + ')';
    detectNow();
    autoStateTick();
  }
  function autoStateTick() {
    if (!S.cam.on) return;
    const now = performance.now();
    const m = S.auto.motion;
    if (S.auto.capturing) {
      // 저장하는 동안 책장을 넘겼으면 이번 장까지 찍을 수 있게 준비
      if (m > MOVE_T) S.auto.pendingArm = true;
      return;
    }
    if (!S.auto.on) return;
    if (m > MOVE_T) {
      S.auto.armed = true;
      S.auto.stillSince = 0;
      if (S.auto.phase !== 'shot') setPhase('detect');
    } else if (m < STILL_T && S.auto.armed) {
      if (!S.auto.stillSince) S.auto.stillSince = now;
      const el = now - S.auto.stillSince;
      if (el < S.auto.hold) {
        if (S.auto.phase !== 'hold') setPhase('hold');
        $('#abBar').style.width = (el / S.auto.hold * 100).toFixed(0) + '%';
      } else {
        autoCapture();
      }
    }
    if (S.auto.phase === 'shot' && now - S.auto.shootAt > 1800) setPhase(S.auto.armed ? 'detect' : 'wait');
  }

  /* 자동 스캔 촬영 — 카메라 화면을 벗어나지 않고 그 자리에서 저장한다(찰각·찰각·찰각) */
  async function autoCapture() {
    if (S.auto.capturing || !S.book) return;
    S.auto.capturing = true;
    S.auto.armed = false;
    S.auto.pendingArm = false;
    S.auto.stillSince = 0;
    S.auto.shootAt = performance.now();
    setPhase('shot');
    try {
      const n = await doCapture('auto');
      S.auto.saved = (S.book.pageIds || []).length;
      $('#abTitle').textContent = '찰각 · ' + S.auto.saved + '장째';
      $('#abSub').textContent = '다음 장을 넘겨 주세요';
    } catch (e) {
      console.error(e);
      toast('저장하지 못했어요: ' + (e && e.message ? e.message : e));
    } finally {
      S.auto.capturing = false;
      if (S.auto.pendingArm) {
        S.auto.pendingArm = false;
        S.auto.armed = true;
        S.auto.stillSince = 0;
      }
    }
  }

  /* ---- capture ---- */
  /* 화면에 보이는 대신 카메라 원본 프레임에서 찍되, 인식된 책 영역만(여유 있게) 잘라낸다 */
  function grabFrame(quadPct) {
    const vw = video.videoWidth || 1, vh = video.videoHeight || 1;
    let q = quadPct;
    if (!q) q = [[2, 2], [98, 2], [98, 98], [2, 98]];
    q = q.map(p => [clamp(p[0], 0, 100), clamp(p[1], 0, 100)]);
    const px = q.map(p => [p[0] / 100 * vw, p[1] / 100 * vh]);
    const xs = px.map(p => p[0]), ys = px.map(p => p[1]);
    const x0r = Math.min.apply(null, xs), x1r = Math.max.apply(null, xs);
    const y0r = Math.min.apply(null, ys), y1r = Math.max.apply(null, ys);
    const padX = (x1r - x0r) * 0.045 + 10, padY = (y1r - y0r) * 0.045 + 10;
    const x0 = Math.round(clamp(x0r - padX, 0, vw - 32));
    const y0 = Math.round(clamp(y0r - padY, 0, vh - 32));
    const x1 = Math.round(clamp(x1r + padX, x0 + 32, vw));
    const y1 = Math.round(clamp(y1r + padY, y0 + 32, vh));
    const cw = Math.max(32, x1 - x0), ch = Math.max(32, y1 - y0);
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    c.getContext('2d').drawImage(video, x0, y0, cw, ch, 0, 0, cw, ch);
    const mapped = px.map(p => [clamp((p[0] - x0) / cw * 100, 0, 100), clamp((p[1] - y0) / ch * 100, 0, 100)]);
    return { canvas: c, quad: mapped, detected: !!quadPct, vw: vw, vh: vh, crop: [x0, y0, cw, ch] };
  }
  function currentDetQuad() {
    const d = S.cam.det;
    if (!d || !d.quad) return null;
    if (performance.now() - d.at > 2200) return null;
    return d.quad;
  }
  function buzz(ms) {
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
  }
  function bumpBadge() {
    const b = $('#pageCount');
    if (!b) return;
    b.classList.remove('bump');
    void b.offsetWidth;
    b.classList.add('bump');
  }
  async function doCapture(kind) {
    if (!S.book) { openNewBook(); return 0; }
    const shot = grabFrame(currentDetQuad());
    flashFx();
    shutterSound();
    buzz(kind === 'auto' ? 14 : 10);
    if (kind === 'auto' || S.settings.quickSave) {
      const added = await quickSave(shot.canvas, shot.detected ? shot.quad : null);
      if (added) bumpBadge();
      if (kind === 'auto') {
        toast(added + '장째 담았어요 · 다음 장을 넘겨 주세요', 1500);
      } else {
        toast(added + '장 저장됨 · 책장을 넘겨 주세요');
        // 수동으로 찍었으면 같은 페이지를 또 찍지 않게 — 다음 넘김을 기다린다
        S.auto.armed = false; S.auto.stillSince = 0;
        if (S.auto.on) { setPhase('shot'); S.auto.shootAt = performance.now(); }
      }
      return added;
    }
    openEdit(shot.canvas, shot.detected ? shot.quad : null);
    return 0;
  }

  /* ---- camera controls ---- */
  $('#autoSwitch').addEventListener('click', () => {
    S.auto.on = !S.auto.on;
    S.settings.autoScan = S.auto.on;
    saveSettings();
    syncAutoSwitch();
    if (!S.cam.on) { setPhase('nocam'); return; }
    if (S.auto.on) { S.auto.armed = false; setPhase('wait'); }
    else setPhase('off');
  });
  $('#holdChips').addEventListener('click', e => {
    const b = e.target.closest('.hchip');
    if (!b) return;
    S.auto.hold = +b.dataset.ms;
    S.settings.holdMs = S.auto.hold;
    saveSettings();
    $$('#holdChips .hchip').forEach(c => c.classList.toggle('on', c === b));
    $$('#setHold button').forEach(c => c.classList.toggle('on', +c.dataset.ms === S.auto.hold));
    S.auto.stillSince = 0;
    toast('정지 확인 ' + (S.auto.hold >= 1000 ? (S.auto.hold / 1000).toFixed(1) : (S.auto.hold / 1000).toFixed(1)) + '초');
  });
  $('#testBtn').addEventListener('click', () => {
    if (!S.cam.on) { toast('카메라가 꺼져 있어요 · 사진 불러오기로도 스캔할 수 있어요'); return; }
    if (!S.auto.on) {
      S.auto.on = true; S.settings.autoScan = true; saveSettings(); syncAutoSwitch();
    }
    // 실제 감지 → 정지 확인 → 촬영 순서를 한 번 보여 준다
    setPhase('detect');
    S.auto.armed = true;
    S.auto.stillSince = performance.now();
    toast('지금 화면을 멈추면 ' + (S.auto.hold / 1000).toFixed(1) + '초 뒤 찍혀요');
  });
  $('#limitPill').addEventListener('click', () => {
    toast('곡면 펴기·손가락 지우기는 약식 보정이에요. AI API를 붙이면 딥러닝으로 정식 지원할 수 있어요.', 3200);
  });
  $$('.frow .fchip[data-f]').forEach(ch => {
    ch.addEventListener('click', () => {
      $$('.frow .fchip').forEach(c => c.classList.remove('on'));
      ch.classList.add('on');
      S.settings.filter = ch.dataset.f;
      saveSettings();
      toast(ch.dataset.f === 'orig' ? '원본 그대로 저장해요' : ch.dataset.f === 'doc' ? '문서 선명 · 배경을 밝게, 글자를 또렷하게' : '흑백 · 종이를 흰색, 글자를 검정으로');
    });
  });
  $('#modeBtn').addEventListener('click', () => {
    S.settings.mode = S.settings.mode === 'spread' ? 'single' : 'spread';
    saveSettings();
    applyModeUI();
    toast(S.settings.mode === 'single' ? '1면 모드 · 한 장에 한 페이지' : '2면 모드 · 펼친 책을 좌우 두 장으로 나눠요');
  });
  $('#btnFlash').addEventListener('click', async () => {
    const order = ['auto', 'on', 'off'];
    S.cam.flash = order[(order.indexOf(S.cam.flash) + 1) % 3];
    const on = S.cam.flash !== 'off';
    $('#btnFlash').classList.toggle('on', on);
    if (S.cam.flash === 'auto') { toast('플래시 자동'); return; }
    if (!S.cam.on || !S.cam.track) { toast('카메라를 먼저 켜 주세요'); return; }
    if (!S.cam.torchCap) { toast('이 기기·브라우저에서는 플래시를 켤 수 없어요. 화면 밝기를 올려 주세요.'); return; }
    try {
      await S.cam.track.applyConstraints({ advanced: [{ torch: S.cam.flash === 'on' }] });
      toast(S.cam.flash === 'on' ? '플래시 켜짐' : '플래시 꺼짐');
    } catch (e) { toast('플래시를 켜지 못했어요'); }
  });
  $('#btnTimer').addEventListener('click', () => {
    S.cam.timer = S.cam.timer === 0 ? 3 : S.cam.timer === 3 ? 5 : 0;
    $('#timerNum').textContent = S.cam.timer === 0 ? '끔' : S.cam.timer;
    $('#btnTimer').classList.toggle('on', S.cam.timer !== 0);
    toast(S.cam.timer === 0 ? '타이머 끔' : '타이머 ' + S.cam.timer + '초');
  });
  $('#shutter').addEventListener('click', async () => {
    if (!S.cam.on) { pickFiles(); return; }
    if (S.cam.timer > 0) {
      const cd = $('#countdown');
      cd.style.opacity = 1;
      for (let n = S.cam.timer; n > 0; n--) { cd.textContent = n; await sleep(700); }
      cd.textContent = ''; cd.style.opacity = 0;
    }
    const added = await doCapture('manual');
    if (added && S.cam.on) { /* 수동 촬영도 바로 저장됐다면 카메라에 그대로 */ }
  });
  $('#camClose').addEventListener('click', () => { stopCamera(); show('s-library'); });
  $('#cfRetry').addEventListener('click', () => startCamera());
  $('#cfPick').addEventListener('click', pickFiles);
  $('#pickBtn').addEventListener('click', pickFiles);
  $('#thumbsBtn').addEventListener('click', () => { renderPages(); show('s-pages'); });

  /* ---- file import ---- */
  function pickFiles() { const f = $('#fileInput'); f.value = ''; f.click(); }
  async function fileToCanvas(file) {
    let bmp = null;
    if (window.createImageBitmap) {
      try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { bmp = null; }
    }
    if (!bmp) {
      bmp = await new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = () => rej(new Error('이미지를 열 수 없어요'));
        img.src = URL.createObjectURL(file);
      });
    }
    const w = bmp.width, h = bmp.height;
    const sc = Math.min(1, 2400 / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * sc); c.height = Math.round(h * sc);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    if (bmp.close) bmp.close();
    return c;
  }
  $('#fileInput').addEventListener('change', async e => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    if (!S.book) { openNewBook(); return; }
    toast(files.length + '장을 불러오는 중…');
    const canvases = [];
    for (const f of files) {
      try { canvases.push(await fileToCanvas(f)); } catch (err) { console.warn(err); toast('읽지 못한 사진: ' + f.name); }
    }
    if (!canvases.length) return;
    S.editQueue = canvases.slice(1);
    openEdit(canvases[0]);
  });

  /* ============================ image processing ============================ */
  function solveH(dst, src) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const X = dst[i][0], Y = dst[i][1], x = src[i][0], y = src[i][1];
      A.push([X, Y, 1, 0, 0, 0, -X * x, -Y * x]); b.push(x);
      A.push([0, 0, 0, X, Y, 1, -X * y, -Y * y]); b.push(y);
    }
    const n = 8;
    for (let i = 0; i < n; i++) {
      let p = i;
      for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      if (p !== i) { const t = A[i]; A[i] = A[p]; A[p] = t; const tb = b[i]; b[i] = b[p]; b[p] = tb; }
      const piv = A[i][i] || 1e-9;
      for (let r = i + 1; r < n; r++) {
        const f = A[r][i] / piv;
        if (!f) continue;
        for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
        b[r] -= f * b[i];
      }
    }
    const h = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let s = b[i];
      for (let c = i + 1; c < n; c++) s -= A[i][c] * h[c];
      h[i] = s / (A[i][i] || 1e-9);
    }
    return h;
  }

  /* quad: [[x%,y%] ×4] tl,tr,br,bl  →  새 캔버스 (호모그래피 투시 변환) */
  function warpCanvas(src, quad, outW, outH) {
    const sw = src.width, sh = src.height;
    const pts = quad.map(p => [p[0] / 100 * sw, p[1] / 100 * sh]);
    const h = solveH([[0, 0], [outW, 0], [outW, outH], [0, outH]], pts);
    const sd = src.getContext('2d').getImageData(0, 0, sw, sh).data;
    const out = document.createElement('canvas');
    out.width = outW; out.height = outH;
    const octx = out.getContext('2d');
    const img = octx.createImageData(outW, outH);
    const od = img.data;
    const rowN = h[6], stepX0 = h[0], stepX1 = h[3], stepXd = h[6];
    for (let y = 0; y < outH; y++) {
      let nx = h[1] * y + h[2], ny = h[4] * y + h[5], nd = rowN * y + 1;
      let o = y * outW * 4;
      for (let x = 0; x < outW; x++) {
        const inv = 1 / nd;
        const sx = nx * inv, sy = ny * inv;
        nx += stepX0; ny += stepX1; nd += stepXd;
        if (sx < 0 || sy < 0 || sx > sw - 1.001 || sy > sh - 1.001) { o += 4; continue; }
        const x0 = sx | 0, y0 = sy | 0;
        const fx = sx - x0, fy = sy - y0;
        const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
        const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
        od[o] = sd[i00] * w00 + sd[i10] * w10 + sd[i01] * w01 + sd[i11] * w11;
        od[o + 1] = sd[i00 + 1] * w00 + sd[i10 + 1] * w10 + sd[i01 + 1] * w01 + sd[i11 + 1] * w11;
        od[o + 2] = sd[i00 + 2] * w00 + sd[i10 + 2] * w10 + sd[i01 + 2] * w01 + sd[i11 + 2] * w11;
        od[o + 3] = 255;
        o += 4;
      }
    }
    octx.putImageData(img, 0, 0);
    return out;
  }

  function smallOf(src, max) {
    const sc = Math.min(1, max / Math.max(src.width, src.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(src.width * sc));
    c.height = Math.max(1, Math.round(src.height * sc));
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return c;
  }

  /* 실제 Canvas 픽셀 연산 필터: orig / doc(대비·샤픈·배경 정규화) / mono(적응형 이진화) + 곡면·그림자 */
  function applyOps(src, opt) {
    const w = src.width, h = src.height;
    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    const ctx = out.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(src, 0, 0);
    const filter = opt.filter || 'orig';
    const curve = opt.curve == null ? 0 : opt.curve;
    const shade = opt.shade == null ? 0 : opt.shade;
    if (filter === 'orig' && curve <= 0 && shade <= 0) return out;

    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const n = w * h;

    if (filter === 'doc' || filter === 'mono') {
      const gray = new Uint8Array(n);
      for (let i = 0, j = 0; j < n; i += 4, j++) gray[j] = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;
      if (filter === 'doc') {
        /* 종이(배경) 밝기를 국소적으로 추정해 그 기준으로 나눈다.
           조명 얼룩·그림자는 지우고, 가는 한글 획은 살린다. */
        const bgW = Math.max(8, Math.round(w / 14)), bgH = Math.max(8, Math.round(h / 14));
        const bgC = document.createElement('canvas');
        bgC.width = bgW; bgC.height = bgH;
        const bgX = bgC.getContext('2d', { willReadFrequently: true });
        bgX.drawImage(out, 0, 0, bgW, bgH);
        let bgD = null;
        try { bgD = bgX.getImageData(0, 0, bgW, bgH).data; } catch (e) { bgD = null; }
        const bg = new Float32Array(bgW * bgH);
        if (bgD) {
          const raw = new Float32Array(bgW * bgH);
          for (let i = 0, j = 0; j < raw.length; i += 4, j++) raw[j] = bgD[i] * 0.299 + bgD[i + 1] * 0.587 + bgD[i + 2] * 0.114;
          for (let y = 0; y < bgH; y++) {
            for (let x = 0; x < bgW; x++) {
              let s = 0, c = 0;
              for (let dy = -1; dy <= 1; dy++) {
                const yy = y + dy; if (yy < 0 || yy >= bgH) continue;
                for (let dx = -1; dx <= 1; dx++) {
                  const xx = x + dx; if (xx < 0 || xx >= bgW) continue;
                  s += raw[yy * bgW + xx]; c++;
                }
              }
              bg[y * bgW + x] = s / c;
            }
          }
        }
        const bxi = new Int32Array(w);
        for (let x = 0; x < w; x++) bxi[x] = Math.min(bgW - 1, (x * bgW / w) | 0);
        // 중간톤만 살짝 세우는 완만한 S커브 (흰 종이·검은 글씨를 날리지 않게)
        const LUT = new Uint8Array(256);
        for (let v = 0; v < 256; v++) {
          const t = v / 255;
          const s = t < 0.5 ? 0.5 * Math.pow(t * 2, 1.22) : 1 - 0.5 * Math.pow((1 - t) * 2, 1.22);
          LUT[v] = Math.round(clamp(s * 255, 0, 255));
        }
        const gn = new Uint8Array(n);
        for (let y = 0; y < h; y++) {
          const row = Math.min(bgH - 1, (y * bgH / h) | 0) * bgW;
          for (let x = 0; x < w; x++) {
            const o = (y * w + x) * 4;
            const bv = bgD ? Math.max(26, bg[row + bxi[x]]) : 200;
            const k = 250 / bv;
            const r = LUT[clamp((d[o] * k) | 0, 0, 255)];
            const g2 = LUT[clamp((d[o + 1] * k) | 0, 0, 255)];
            const b2 = LUT[clamp((d[o + 2] * k) | 0, 0, 255)];
            d[o] = r; d[o + 1] = g2; d[o + 2] = b2;
            gn[y * w + x] = (r * 3 + g2 * 6 + b2) / 10;
          }
        }
        // 언샤프 — 반경 1, 세기 0.45
        const bl = new Uint8Array(n);
        for (let y = 0; y < h; y++) {
          const y0 = y > 0 ? y - 1 : 0, y1 = y < h - 1 ? y + 1 : h - 1;
          const r0 = y0 * w, r1 = y * w, r2 = y1 * w;
          for (let x = 0; x < w; x++) {
            const x0 = x > 0 ? x - 1 : 0, x1 = x < w - 1 ? x + 1 : w - 1;
            bl[r1 + x] = (gn[r0 + x0] + gn[r0 + x] + gn[r0 + x1] + gn[r1 + x0] + gn[r1 + x] + gn[r1 + x1] + gn[r2 + x0] + gn[r2 + x] + gn[r2 + x1]) / 9;
          }
        }
        for (let j = 0; j < n; j++) {
          const delta = (gn[j] - bl[j]) * 0.45;
          if (!delta) continue;
          const o = j * 4;
          d[o] = clamp(d[o] + delta, 0, 255);
          d[o + 1] = clamp(d[o + 1] + delta, 0, 255);
          d[o + 2] = clamp(d[o + 2] + delta, 0, 255);
        }
      } else {
        // 적응형 이진화 (적분 이미지 + 국소 평균 - C)
        const win = Math.max(9, (Math.min(w, h) / 22) | 0);
        const half = win >> 1;
        const integ = new Float64Array((w + 1) * (h + 1));
        for (let y = 0; y < h; y++) {
          let rowSum = 0;
          for (let x = 0; x < w; x++) {
            rowSum += gray[y * w + x];
            integ[(y + 1) * (w + 1) + (x + 1)] = integ[y * (w + 1) + (x + 1)] + rowSum;
          }
        }
        const C = 9;
        for (let y = 0; y < h; y++) {
          const y0 = Math.max(0, y - half), y1 = Math.min(h - 1, y + half);
          for (let x = 0; x < w; x++) {
            const x0 = Math.max(0, x - half), x1 = Math.min(w - 1, x + half);
            const area = (x1 - x0 + 1) * (y1 - y0 + 1);
            const sum = integ[(y1 + 1) * (w + 1) + (x1 + 1)] - integ[y0 * (w + 1) + (x1 + 1)]
              - integ[(y1 + 1) * (w + 1) + x0] + integ[y0 * (w + 1) + x0];
            const mean = sum / area;
            const v = gray[y * w + x] < mean - C ? 0 : 255;
            const o = (y * w + x) * 4;
            d[o] = d[o + 1] = d[o + 2] = v;
          }
        }
      }
    }

    if (curve > 0) {
      const amt = 0.62 * (1 - curve / 100);
      const edge = Math.max(8, w * 0.16);
      for (let x = 0; x < w; x++) {
        const ex = x < edge ? (edge - x) / edge : (x > w - edge ? (x - (w - edge)) / edge : 0);
        if (ex <= 0) continue;
        const k = 1 - amt * Math.min(1, ex);
        for (let y = 0; y < h; y++) {
          const o = (y * w + x) * 4;
          d[o] *= k; d[o + 1] *= k; d[o + 2] *= k;
        }
      }
    }
    if (shade > 0) {
      const amt = 0.55 * (shade / 100);
      const y0 = h * 0.5;
      for (let y = Math.floor(y0); y < h; y++) {
        const f = (y - y0) / (h - y0);
        const k = 1 + amt * f;
        for (let x = 0; x < w; x++) {
          const o = (y * w + x) * 4;
          d[o] = clamp(d[o] * k, 0, 255);
          d[o + 1] = clamp(d[o + 1] * k, 0, 255);
          d[o + 2] = clamp(d[o + 2] * k, 0, 255);
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return out;
  }

  function canvasToBlob(canvas, type, quality) {
    return new Promise(res => canvas.toBlob(b => res(b), type || 'image/jpeg', quality == null ? 0.86 : quality));
  }

  /* 펼친 책 접힘선 위치 — 가운데 근처에서 가장 어두운 세로줄과 그 그림자 폭 */
  function findGutter(src) {
    const sw = Math.min(180, src.width);
    const sc = sw / src.width;
    const sh = Math.max(40, Math.round(src.height * sc));
    const c = document.createElement('canvas'); c.width = sw; c.height = sh;
    const cx = c.getContext('2d', { willReadFrequently: true });
    let d = null;
    try { cx.drawImage(src, 0, 0, sw, sh); d = cx.getImageData(0, 0, sw, sh).data; } catch (e) { return { a: 0.5, b: 0.5 }; }
    const cols = new Float32Array(sw);
    for (let x = 0; x < sw; x++) {
      let s = 0;
      for (let y = 0; y < sh; y++) {
        const i = (y * sw + x) * 4;
        s += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      }
      cols[x] = s / sh;
    }
    const from = Math.floor(sw * 0.36), to = Math.ceil(sw * 0.64);
    let mean = 0, cnt = 0;
    for (let x = from; x <= to; x++) { mean += cols[x]; cnt++; }
    mean /= Math.max(1, cnt);
    let bi = -1, bv = 1e9;
    for (let x = from; x <= to; x++) if (cols[x] < bv) { bv = cols[x]; bi = x; }
    if (bi < 0 || bv > mean * 0.9) return { a: 0.5, b: 0.5 };
    /* 그림자 띠 전체를 잘라 내도록 좌우로 늘린다 */
    let g0 = bi, g1 = bi;
    const lim = mean * 0.93;
    while (g0 > from && cols[g0 - 1] < lim) g0--;
    while (g1 < to && cols[g1 + 1] < lim) g1++;
    return { a: g0 / sw, b: Math.min(1, (g1 + 1) / sw) };
  }

  /* 페이지 영역 자동 인식: 밝은 영역의 바운딩 박스 (실패하면 null) */
  /* 페이지 영역 자동 인식 — 실시간 인식기(findPageQuad)를 캔버스에도 그대로 쓴다 */
  function autoDetectQuad(src) {
    if (!src || !src.width) return null;
    try {
      const r = findPageQuad(src, src.width, src.height);
      if (r && r.quad) return r.quad;
    } catch (e) { /* 인식 실패는 직접 조정으로 */ }
    return null;
  }

  function quadAspect(quad, src) {
    /* 퍼센트 좌표를 실제 픽셀로 바꿔 종횡비를 구한다 */
    const W = (src && src.width) || 100, H = (src && src.height) || 100;
    const p = quad.map(q => [q[0] / 100 * W, q[1] / 100 * H]);
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const wq = (d(p[0], p[1]) + d(p[3], p[2])) / 2;
    const hq = (d(p[0], p[3]) + d(p[1], p[2])) / 2;
    return { w: Math.max(1, wq), h: Math.max(1, hq) };
  }

  /* ============================ EDIT ============================ */
  const pgframe = $('#pgframe'), editCanvas = $('#editCanvas');
  const DEFAULT_QUAD = [[1.5, 1.2], [98.5, 0.9], [98.8, 98.6], [1.2, 98.4]];

  function openEdit(src, quad0) {
    const found = (quad0 && quad0.length === 4) ? quad0.map(p => p.slice()) : autoDetectQuad(src);
    const detected = !!found;
    S.edit = {
      src,
      small: smallOf(src, 1100),
      quad: detected ? found : DEFAULT_QUAD.map(p => p.slice()),
      detected: detected,
      filter: S.settings.filter,
      view: 'src',
      split: S.settings.mode === 'spread',
      curve: 65,
      shade: 40,
      cache: {},
      warpPrev: null,
      busy: false
    };
    show('s-edit');
    $('#detectPill').classList.toggle('warn', !detected);
    $('#detectPill').innerHTML = '<span class="ico" data-i="' + (detected ? 'check' : 'pen') + '"></span>' + (detected ? '4점 자동 인식' : '4점 직접 조정');
    paintIcons($('#detectPill'));
    $('#splitPill').classList.toggle('on', S.edit.split);
    $('#splitPill').style.background = S.edit.split ? '#EAF0FF' : '#F1F3F7';
    $('#splitPill').style.color = S.edit.split ? '#2E6BFF' : '#7B8697';
    $('#curve').value = 65; $('#shade').value = 40;
    syncEditMeta();
    placeCorners(); drawQuad();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      layoutFrame();
      placeCorners(); drawQuad();
      renderEdit(true);
      buildFilterThumbs();
      if (window.ResizeObserver && !S.edit._ro) {
        S.edit._ro = new ResizeObserver(() => {
          if (!S.edit) { S.edit._ro && S.edit._ro.disconnect(); return; }
          layoutFrame(); placeCorners(); drawQuad(); renderEdit(true);
        });
        S.edit._ro.observe($('#editStage'));
      }
    }));
    setSliders();
  }
  function syncEditMeta() {
    const e = S.edit; if (!e) return;
    const n = (S.book ? (S.book.pageIds || []).length : 0);
    $('#editMeta').textContent = (e.split ? '양면 · 2장 저장' : '1면 · 1장 저장') + (n ? ' · 지금 ' + n + '장' : '');
    $('#splitline').style.display = e.split ? '' : 'none';
  }
  function layoutFrame() {
    const e = S.edit; if (!e) return;
    const stage = $('#editStage');
    const pad = 24;
    const availW = Math.max(80, stage.clientWidth - pad * 2);
    const availH = Math.max(80, stage.clientHeight - 16);
    let ar;
    if (e.view === 'warp') {
      const a = quadAspect(e.quad, e.src);
      ar = a.w / a.h;
      if (e.split) ar = a.w / a.h;
    } else {
      ar = e.src.width / e.src.height;
    }
    let w = availW, h = w / ar;
    if (h > availH) { h = availH; w = h * ar; }
    pgframe.style.width = Math.round(w) + 'px';
    pgframe.style.height = Math.round(h) + 'px';
  }
  function placeCorners() {
    const e = S.edit; if (!e) return;
    $$('.corner').forEach((el, i) => {
      el.style.left = e.quad[i][0] + '%';
      el.style.top = e.quad[i][1] + '%';
      el.style.display = e.view === 'warp' ? 'none' : '';
    });
  }
  function drawQuad() {
    const e = S.edit; if (!e) return;
    const pts = e.quad.map(p => p.join(','));
    $('#qpoly').setAttribute('points', pts.join(' '));
    $('#qshade').setAttribute('d', 'M0,0 H100 V100 H0 Z M' + pts.join(' L') + ' Z');
    const show = e.view === 'src';
    $('#qpoly').style.display = show ? '' : 'none';
    $('#qshade').style.display = show ? '' : 'none';
  }

  function editKey() { const e = S.edit; return e.filter + '|' + e.curve + '|' + e.shade + '|' + e.view; }
  function editBase() {
    const e = S.edit;
    if (e.view === 'warp') {
      if (!e.warpPrev) {
        const a = quadAspect(e.quad, e.src);
        const outW = Math.min(900, Math.round(e.src.width * 0.62));
        const outH = Math.max(1, Math.round(outW * a.h / a.w));
        e.warpPrev = warpCanvas(e.small, e.quad, outW, outH);
      }
      return e.warpPrev;
    }
    return e.small;
  }
  function renderEdit(force) {
    const e = S.edit; if (!e) return;
    const key = editKey();
    if (!force && e.cache.key === key && e.cache.canvas) { paintCanvas(e.cache.canvas); return; }
    const t0 = performance.now();
    const base = editBase();
    const out = applyOps(base, { filter: e.filter, curve: e.curve, shade: e.shade });
    e.cache = { key, canvas: out };
    paintCanvas(out);
  }
  function paintCanvas(base) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(pgframe.clientWidth * dpr));
    const H = Math.max(1, Math.round(pgframe.clientHeight * dpr));
    editCanvas.width = W; editCanvas.height = H;
    const ctx = editCanvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingQuality = 'high';
    // 화면 비율과 이미지 비율이 다르면 contain
    const ar = base.width / base.height, fr = W / H;
    let dw = W, dh = H;
    if (ar > fr) { dh = W / ar; } else { dw = H * ar; }
    ctx.drawImage(base, (W - dw) / 2, (H - dh) / 2, dw, dh);
  }

  function setSliders() {
    const e = S.edit; if (!e) return;
    $('#curve').value = e.curve; $('#shade').value = e.shade;
    $('#curveVal').textContent = e.curve + '%';
    $('#shadeVal').textContent = e.shade + '%';
    $('#curve').style.setProperty('--p', e.curve + '%');
    $('#shade').style.setProperty('--p', e.shade + '%');
  }
  let sliderT = null;
  function onSlider() {
    const e = S.edit; if (!e) return;
    e.curve = +$('#curve').value; e.shade = +$('#shade').value;
    setSliders();
    clearTimeout(sliderT);
    sliderT = setTimeout(() => renderEdit(true), 90);
  }
  $('#curve').addEventListener('input', onSlider);
  $('#shade').addEventListener('input', onSlider);

  function buildFilterThumbs() {
    const e = S.edit; if (!e) return;
    const base = smallOf(e.small, 220);
    // 가운데 영역을 71x100 비율로 잘라 미리보기
    const ar = 71 / 100;
    let cw = base.width, ch = Math.round(cw / ar);
    if (ch > base.height) { ch = base.height; cw = Math.round(ch * ar); }
    const cx = Math.round((base.width - cw) / 2), cy = Math.round((base.height - ch) / 2);
    const crop = document.createElement('canvas');
    crop.width = 142; crop.height = 200;
    crop.getContext('2d').drawImage(base, cx, cy, cw, ch, 0, 0, 142, 200);
    ['orig', 'doc', 'mono'].forEach(f => {
      const btn = $('.fitem[data-f="' + f + '"]');
      if (!btn) return;
      const cv = btn.querySelector('.ftc');
      const ctx = cv.getContext('2d');
      const out = applyOps(crop, { filter: f, curve: 0, shade: 0 });
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(out, 0, 0, cv.width, cv.height);
    });
    $$('.fitem').forEach(b => b.classList.toggle('on', b.dataset.f === e.filter));
  }

  $$('.fitem').forEach(btn => {
    btn.addEventListener('click', () => {
      const e = S.edit; if (!e) return;
      e.filter = btn.dataset.f;
      $$('.fitem').forEach(b => b.classList.toggle('on', b === btn));
      renderEdit(true);
    });
  });
  $('#detectPill').addEventListener('click', () => {
    const e = S.edit; if (!e) return;
    e.view = e.view === 'src' ? 'warp' : 'src';
    e.cache = {};
    $('#detectPill').innerHTML = e.view === 'warp'
      ? '<span class="ico" data-i="scan"></span>원본 보기'
      : '<span class="ico" data-i="' + (e.detected ? 'check' : 'pen') + '"></span>' + (e.detected ? '4점 자동 인식' : '4점 직접 조정');
    paintIcons($('#detectPill'));
    $('#detectPill').classList.toggle('warn', e.view === 'src' && !e.detected);
    layoutFrame(); placeCorners(); drawQuad(); syncEditMeta();
    renderEdit(true);
    requestAnimationFrame(() => { layoutFrame(); renderEdit(true); });
  });

  /* corner drag */
  $$('.corner').forEach(el => {
    el.addEventListener('pointerdown', e0 => {
      const e = S.edit; if (!e) return;
      e0.preventDefault();
      const i = +el.dataset.c;
      el.classList.add('drag');
      const move = ev => {
        const r = pgframe.getBoundingClientRect();
        const x = clamp((ev.clientX - r.left) / r.width * 100, 0, 100);
        const y = clamp((ev.clientY - r.top) / r.height * 100, 0, 100);
        e.quad[i] = [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
        placeCorners(); drawQuad();
      };
      const up = () => {
        el.classList.remove('drag');
        el.removeEventListener('pointermove', move);
        e.warpPrev = null; e.cache = {};
        clearTimeout(el._t);
        el._t = setTimeout(() => renderEdit(true), 60);
      };
      el.setPointerCapture(e0.pointerId);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up, { once: true });
      el.addEventListener('pointercancel', up, { once: true });
    });
  });

  $('#splitPill').addEventListener('click', () => {
    const e = S.edit; if (!e) return;
    e.split = !e.split;
    e.cache = {}; e.warpPrev = null;
    $('#splitPill').style.background = e.split ? '#EAF0FF' : '#F1F3F7';
    $('#splitPill').style.color = e.split ? '#2E6BFF' : '#7B8697';
    $('#splitline').style.display = e.split ? '' : 'none';
    layoutFrame(); syncEditMeta(); renderEdit(true);
  });

  $('#editBack').addEventListener('click', async () => {
    S.edit = null;
    toast('촬영을 취소했어요');
    await openCamera();
  });
  $('#retake').addEventListener('click', async () => {
    S.edit = null;
    toast('다시 찍어 주세요');
    await openCamera();
  });
  $('#savePage').addEventListener('click', () => saveEdit('camera'));
  $('#editDone').addEventListener('click', () => saveEdit('pages'));

  async function saveEdit(dest) {
    const e = S.edit;
    if (!e || !S.book) return;
    if (e.busy) return;
    e.busy = true;
    const btn = dest === 'pages' ? $('#editDone') : $('#savePage');
    const old = btn.textContent;
    btn.textContent = '저장 중…';
    btn.disabled = true;
    try {
      const added = await processAndSave(e.src, e.quad, { filter: e.filter, curve: e.curve, shade: e.shade, split: e.split });
      S.edit = null;
      syncBookAfterSave();
      if (S.editQueue.length) {
        const next = S.editQueue.shift();
        toast(added + '장 저장 · 다음 사진을 열게요');
        openEdit(next);
      } else if (dest === 'pages') {
        renderPages();
        show('s-pages');
      } else {
        toast(added + '장 저장됨 · 책장을 넘겨 주세요');
        if (S.cam.on) {
          show('s-camera');
          S.auto.armed = false; S.auto.stillSince = 0; S.auto.pendingArm = false;
          if (S.auto.on) setPhase('detect'); else setPhase('off');
        } else {
          await openCamera();
          S.auto.armed = false; S.auto.stillSince = 0;
          if (S.auto.on && S.cam.on) setPhase('detect');
        }
      }
    } catch (err) {
      console.error(err);
      toast('저장하지 못했어요: ' + (err && err.message ? err.message : err));
    } finally {
      e.busy = false;
      btn.textContent = old;
      btn.disabled = false;
    }
  }

  async function processAndSave(src, quad, opt) {
    const a = quadAspect(quad, src);
    /* 책 영역이 실제로 차지한 소스 픽셀만큼 출력한다 — 확대해 그리고 다시 줄이는 일이 없게 */
    const capW = opt.fast ? 2000 : 2600;
    const capLong = opt.fast ? 2800 : 3200;
    let sc = Math.min(1, capW / Math.max(1, a.w), capLong / Math.max(1, a.h));
    let outW = Math.max(720, Math.round(a.w * sc));
    let outH = Math.max(720, Math.round(a.h * sc));
    const warped = warpCanvas(src, quad, outW, outH);
    const filtered = applyOps(warped, opt);
    const parts = [];
    if (opt.split) {
      /* 접힘선(가운데 그림자)을 찾아 그 자리에서 나누고, 그림자 띠는 잘라 낸다 */
      const g = findGutter(warped);
      const c1 = Math.max(1, Math.round(filtered.width * clamp(g.a, 0.3, 0.7)));
      const c2 = Math.max(c1, Math.min(filtered.width, Math.round(filtered.width * clamp(g.b, g.a, 0.7))));
      const left = document.createElement('canvas'); left.width = c1; left.height = filtered.height;
      left.getContext('2d').drawImage(filtered, 0, 0, c1, filtered.height, 0, 0, c1, filtered.height);
      const rw = Math.max(1, filtered.width - c2);
      const right = document.createElement('canvas'); right.width = rw; right.height = filtered.height;
      right.getContext('2d').drawImage(filtered, c2, 0, rw, filtered.height, 0, 0, rw, filtered.height);
      parts.push(left, right);
    } else {
      parts.push(filtered);
    }
    let added = 0;
    for (const c of parts) {
      const blob = await canvasToBlob(c, 'image/jpeg', 0.92);
      const thumbC = smallOf(c, 260);
      const thumb = await canvasToBlob(thumbC, 'image/jpeg', 0.74);
      const page = {
        id: uid(), bookId: S.book.id, seq: (S.book.pageIds || []).length,
        blob, thumb, size: (blob ? blob.size : 0) + (thumb ? thumb.size : 0),
        w: c.width, h: c.height, filter: opt.filter,
        createdAt: new Date().toISOString(), text: '', ocrAt: 0
      };
      await dbPut('pages', page);
      S.book.pageIds = (S.book.pageIds || []).concat(page.id);
      S.book.updatedAt = Date.now();
      await dbPut('books', S.book);
      S.pages = await pagesOf(S.book);
      added++;
    }
    return added;
  }

  async function quickSave(canvas, quad0) {
    const quad = (quad0 && quad0.length === 4) ? quad0 : (autoDetectQuad(canvas) || DEFAULT_QUAD);
    const added = await processAndSave(canvas, quad, {
      filter: S.settings.filter, curve: 65, shade: 40, split: S.settings.mode === 'spread', fast: true
    });
    syncBookAfterSave();
    return added;
  }

  function syncBookAfterSave() {
    const n = S.book ? (S.book.pageIds || []).length : 0;
    $('#pageCount').textContent = n;
    const last = S.pages[S.pages.length - 1];
    const url = last ? thumbUrl(last) : '';
    $('#thumbMini').innerHTML = url ? '<img src="' + url + '" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:4px"/>' :
      '<span class="ico s16" data-i="books"></span>';
    if (!url) paintIcons($('#thumbMini'));
    syncCamHeader();
    renderPages();
  }

  /* ============================ PAGES ============================ */
  function renderPages() {
    if (!S.book) return;
    const grid = $('#pageGrid');
    grid.innerHTML = S.pages.map((p, i) => {
      const url = thumbUrl(p);
      return '<div class="pthumb" data-id="' + p.id + '" data-i="' + i + '">' +
        (url ? '<img src="' + url + '" alt="' + (i + 1) + '페이지"/>' : '<span class="ico" data-i="image"></span>') +
        '<span class="idx">' + (i + 1) + '</span>' +
        '<button class="del" aria-label="삭제"><span class="ico s14"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + P.close + '</svg></span></button>' +
        (p.text ? '<span class="tag-ocr">텍스트</span>' : '') +
        '<div class="ord"><button class="oL" aria-label="앞으로">‹</button><button class="oR" aria-label="뒤로">›</button></div>' +
      '</div>';
    }).join('');
    if (!S.pages.length) {
      grid.innerHTML = '<div class="emptycard" style="grid-column:1/-1"><b>아직 페이지가 없어요</b><p>‘페이지 더 찍기’로 첫 장을 스캔해 보세요.</p></div>';
    }
    paintIcons(grid);

    const bytes = S.pages.reduce((n, p) => n + (p.size || 0), 0);
    $('#pagesSub').textContent = S.pages.length + '장 · ' + fmtSize(bytes);
    $('#bookTitle').textContent = S.book.title;
    $('#bsMeta').textContent = (S.pages.length ? S.pages.length + '장 · ' + fmtSize(bytes) : '아직 스캔 전') +
      (S.book.folder ? ' · ' + S.book.folder : '');
    $('#bsTag').textContent = S.book.folder || '내 책';
    const first = S.pages[0];
    const u = first ? thumbUrl(first) : '';
    $('#bsCover').innerHTML = u ? '<img src="' + u + '" alt="" style="width:100%;height:100%;object-fit:cover"/>' : '<span class="ico s16" data-i="books"></span>';
    if (!u) paintIcons($('#bsCover'));

    const withText = S.pages.filter(p => p.text);
    $('#textCard').hidden = withText.length === 0;
    if (withText.length) {
      $('#textCount').textContent = S.pages.length + '장 중 ' + withText.length + '장';
      $('#textWhen').textContent = fmtWhen(Math.max.apply(null, withText.map(p => p.ocrAt || 0)));
      const snip = withText[0].text.replace(/\s+/g, ' ').slice(0, 90);
      $('#textSnippet').textContent = '“' + snip + (withText[0].text.length > 90 ? '…' : '') + '”';
    }
  }

  $('#pageGrid').addEventListener('click', async e => {
    const th = e.target.closest('.pthumb');
    if (!th) return;
    const i = +th.dataset.i;
    if (e.target.closest('.del')) {
      await deletePage(i);
      return;
    }
    if (e.target.closest('.oL') && i > 0) { await movePage(i, i - 1); return; }
    if (e.target.closest('.oR') && i < S.pages.length - 1) { await movePage(i, i + 1); return; }
    openPageView(i);
  });
  async function deletePage(i) {
    const p = S.pages[i];
    if (!p) return;
    askConfirm(i + 1 + '페이지를 삭제할까요?', '이 페이지의 사진과 텍스트가 함께 지워져요.', '삭제', async () => {
      await dbDel('pages', p.id);
      dropUrls(p.id);
      S.book.pageIds = (S.book.pageIds || []).filter(id => id !== p.id);
      S.book.updatedAt = Date.now();
      await dbPut('books', S.book);
      S.pages = await pagesOf(S.book);
      closeSheets();
      renderPages();
      syncBookAfterSave();
      toast('페이지를 삭제했어요');
    });
  }
  async function movePage(from, to) {
    const ids = (S.book.pageIds || []).slice();
    const t = ids[from]; ids[from] = ids[to]; ids[to] = t;
    S.book.pageIds = ids;
    S.book.updatedAt = Date.now();
    await dbPut('books', S.book);
    S.pages = await pagesOf(S.book);
    renderPages();
  }
  $('#orderBtn').addEventListener('click', () => {
    const g = $('#pageGrid');
    g.classList.toggle('ordering');
    $('#orderBtn').textContent = g.classList.contains('ordering') ? '완료' : '정렬';
    if (g.classList.contains('ordering')) toast('‹ › 로 순서를 바꿔 보세요');
  });
  $('#pagesBack').addEventListener('click', () => { S.book = null; S.pages = []; show('s-library'); });
  $('#addPages').addEventListener('click', () => openCamera());
  $('#bookMenu').addEventListener('click', () => {
    if (!S.book) return;
    $('#bmTitle').textContent = S.book.title;
    $('#bmSub').textContent = S.pages.length + '장 · ' + (S.book.folder || '분류 없음');
    $('#bmName').value = S.book.title;
    $$('#bmFolder button').forEach(b => b.classList.toggle('on', (b.dataset.folder || '') === (S.book.folder || '')));
    openSheet('sheetBook');
  });
  $('#bmFolder').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $$('#bmFolder button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
  });
  $('#bmSave').addEventListener('click', async () => {
    if (!S.book) return;
    S.book.title = $('#bmName').value.trim() || S.book.title;
    S.book.folder = ($('#bmFolder button.on') || {}).dataset ? $('#bmFolder button.on').dataset.folder : '';
    S.book.updatedAt = Date.now();
    await dbPut('books', S.book);
    closeSheets();
    renderPages();
    syncCamHeader();
    toast('저장했어요');
  });
  $('#bmDelete').addEventListener('click', () => {
    if (!S.book) return;
    const book = S.book;
    askConfirm('이 책을 삭제할까요?', '《' + book.title + '》 ' + S.pages.length + '장이 모두 지워져요.', '책 삭제', async () => {
      for (const p of S.pages) await dbDel('pages', p.id);
      await dbDel('books', book.id);
      S.book = null; S.pages = [];
      closeSheets();
      show('s-library');
      toast('책을 삭제했어요');
    });
  });
  $('#bmPdf').addEventListener('click', () => { closeSheets(); setTimeout(openPdf, 220); });
  $('#cfYes').addEventListener('click', async () => {
    const cb = confirmCb; confirmCb = null;
    if (cb) await cb();
  });

  /* ============================ PAGE VIEW ============================ */
  let pageViewIdx = -1;
  function openPageView(i) {
    const p = S.pages[i];
    if (!p) return;
    pageViewIdx = i;
    const src = fullUrl(p);
    $('#pvTitle').textContent = (i + 1) + '페이지';
    $('#pvMeta').textContent = p.w + '×' + p.h + ' · ' + fmtSize(p.size) + (p.text ? ' · 텍스트 있음' : '');
    $('#pvText').innerHTML = '<img src="' + src + '" alt="" style="width:100%;border-radius:10px;display:block;box-shadow:0 4px 14px rgba(15,23,42,.14)"/>' +
      (p.text ? '<div class="snippet" style="margin-top:12px;font-family:var(--serif);font-size:11.6px">' + esc(p.text).replace(/\n/g, '<br>') + '</div>' : '');
    openSheet('sheetPage');
  }
  $('#pvDel').addEventListener('click', () => {
    if (pageViewIdx < 0) return;
    deletePage(pageViewIdx);
  });
  $('#pvOcr').addEventListener('click', () => {
    if (pageViewIdx < 0) return;
    const p = S.pages[pageViewIdx];
    closeSheets();
    setTimeout(() => runOcr([p]), 200);
  });

  /* ============================ OCR ============================ */
  const OCR_LABEL = {
    'loading tesseract core': 'Tesseract 엔진 준비 중',
    'initializing tesseract': 'Tesseract 초기화 중',
    'loading language traineddata': '한국어 모델 내려받는 중',
    'initializing api': '인식기 초기화 중',
    'recognizing text': '글자 읽는 중'
  };
  function setOcrProgress(pct, phase, note) {
    $('#ocrPct').textContent = Math.round(pct) + '%';
    $('#ocrBar').style.width = clamp(pct, 0, 100) + '%';
    if (phase) $('#ocrPhase').textContent = phase;
    if (note) $('#ocrNote').textContent = note;
  }
  async function getOcrWorker() {
    if (S.ocr.worker) return S.ocr.worker;
    if (!window.Tesseract) throw new Error('OCR 라이브러리를 불러오지 못했어요 (오프라인?)');
    const worker = await Tesseract.createWorker(['kor', 'chi_tra', 'eng'], 1, {
      workerPath: 'vendor/tesseract/worker.min.js',
      corePath: 'vendor/tesseract/tesseract-core-simd-lstm.wasm.js',
      langPath: 'tessdata',
      logger: m => {
        if (!S.ocr.running) return;
        const label = OCR_LABEL[m.status] || m.status;
        if (m.status === 'recognizing text') {
          const p = m.progress || 0;
          const base = S.ocr.pageBase || 0;
          const span = S.ocr.pageSpan || 100;
          setOcrProgress(base + p * span, '글자 읽는 중 · ' + (S.ocr.pageNo || 1) + '/' + (S.ocr.total || 1) + '장');
        } else if (m.progress != null) {
          setOcrProgress((m.progress || 0) * 6, label);
        }
      }
    });
    await worker.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' });
    S.ocr.worker = worker;
    return worker;
  }
  async function runOcr(pages) {
    if (!pages || !pages.length) { toast('먼저 페이지를 스캔해 주세요'); return; }
    if (S.ocr.running) { toast('이미 글자를 읽고 있어요'); return; }
    if (!S.ocr.worker && !navigator.onLine) {
      toast('처음 OCR은 한국어 모델을 내려받아야 해서 인터넷이 필요해요');
    }
    S.ocr.running = true;
    S.ocr.view = 'all';
    S.ocr.results = [];
    S.ocr.total = pages.length;
    S.ocr.pageBase = 6;
    S.ocr.pageSpan = 94 / pages.length;
    $('#ocrProg').hidden = false;
    $('#ocrText').innerHTML = '<div class="ocrempty">글자를 읽는 중이에요…</div>';
    $('#ocrCopy').disabled = true; $('#ocrTxt').disabled = true;
    $('#ocrSub').textContent = pages.length + '장 · 한국어·한자 OCR · 브라우저에서 처리';
    $$('#ocrSeg button').forEach((b, i) => b.classList.toggle('on', i === 0));
    openSheet('sheetOcr');
    setOcrProgress(0, '언어 모델을 준비하는 중');
    try {
      const worker = await getOcrWorker();
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        S.ocr.pageNo = i + 1;
        S.ocr.pageBase = 6 + i * S.ocr.pageSpan;
        setOcrProgress(S.ocr.pageBase, '글자 읽는 중 · ' + (i + 1) + '/' + pages.length + '장');
        const canvas = await blobToCanvas(p.blob, 2000);
        const res = await worker.recognize(canvas);
        const text = (res && res.data && res.data.text ? res.data.text : '').replace(/[ \t]+\n/g, '\n').trim();
        p.text = text; p.ocrAt = Date.now();
        await dbPut('pages', p);
        const realIdx = S.pages.findIndex(x => x.id === p.id);
        if (realIdx >= 0) S.pages[realIdx] = p;
        S.ocr.results.push({ no: realIdx >= 0 ? realIdx + 1 : i + 1, text });
        renderOcrText();
      }
      setOcrProgress(100, '완료', pages.length + '장을 읽었어요. 필요한 부분만 고쳐 쓰세요.');
      await sleep(420);
      $('#ocrProg').hidden = true;
      $('#ocrCopy').disabled = false; $('#ocrTxt').disabled = false;
      renderOcrText(); renderPages(); renderLibrary();
      toast(pages.length + '장 텍스트 추출 완료');
    } catch (err) {
      console.error(err);
      $('#ocrProg').hidden = true;
      $('#ocrText').innerHTML = '<div class="ocrempty">글자를 읽지 못했어요.<br/>' + esc(err && err.message ? err.message : String(err)) +
        '<br/><br/>인터넷 연결을 확인하고 다시 시도해 주세요. (처음 한 번은 한국어·한자 모델 약 11MB를 내려받아요)</div>';
      toast('OCR 실패 · 인터넷 연결을 확인해 주세요');
    } finally {
      S.ocr.running = false;
    }
  }
  function renderOcrText() {
    if (!S.ocr.results.length) return;
    const box = $('#ocrText');
    if (S.ocr.view === 'all') {
      box.innerHTML = S.ocr.results.map(r =>
        '<div class="pmark">p.' + r.no + '</div>' +
        (r.text ? r.text.split(/\n{2,}/).filter(Boolean).map(t => '<p>' + esc(t).replace(/\n/g, '<br/>') + '</p>').join('') : '<p style="color:#98A2B3">(읽은 글자가 없어요)</p>')
      ).join('');
    } else {
      box.innerHTML = S.ocr.results.map(r =>
        '<div class="pmark">' + r.no + '페이지</div>' +
        '<div class="snippet" style="margin:0 0 10px;font-family:var(--serif);font-size:11.4px;line-height:1.85">' +
        (r.text ? esc(r.text).replace(/\n/g, '<br/>') : '<span style="color:#98A2B3">(읽은 글자가 없어요)</span>') + '</div>'
      ).join('');
    }
    box.scrollTop = 0;
  }
  function ocrPlainText() {
    return S.ocr.results.map(r => '--- p.' + r.no + ' ---\n' + r.text).join('\n\n');
  }
  $('#ocrSeg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $$('#ocrSeg button').forEach(x => x.classList.toggle('on', x === b));
    S.ocr.view = b.dataset.v;
    renderOcrText();
  });
  $('#ocrCopy').addEventListener('click', async () => {
    const txt = ocrPlainText();
    try {
      await navigator.clipboard.writeText(txt);
      toast('텍스트를 복사했어요');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = txt; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('텍스트를 복사했어요'); } catch (e2) { toast('복사가 막혀 있어요 · txt 저장을 써 주세요'); }
      ta.remove();
    }
  });
  $('#ocrTxt').addEventListener('click', () => {
    const name = ((S.book && S.book.title) || '스캔') + '_텍스트';
    downloadBlob(new Blob([ocrPlainText()], { type: 'text/plain;charset=utf-8' }), name + '.txt');
    toast('txt 파일로 저장했어요');
  });
  $('#ocrPdf').addEventListener('click', () => { closeSheets(); setTimeout(openPdf, 220); });
  $('#ocrBtn').addEventListener('click', async () => {
    if (!S.pages.length) { toast('먼저 페이지를 스캔해 주세요'); return; }
    await runOcr(S.pages.slice());
  });
  $('#seeText').addEventListener('click', () => {
    S.ocr.results = S.pages.map((p, i) => ({ no: i + 1, text: p.text || '' })).filter(r => r.text);
    S.ocr.view = 'all';
    $('#ocrProg').hidden = true;
    $('#ocrCopy').disabled = false; $('#ocrTxt').disabled = false;
    $('#ocrSub').textContent = '저장된 텍스트 · ' + S.ocr.results.length + '장';
    renderOcrText();
    openSheet('sheetOcr');
  });

  /* ============================ PDF ============================ */
  function blobToCanvas(blob, max) {
    return new Promise(async (res, rej) => {
      try {
        let bmp;
        if (window.createImageBitmap) bmp = await createImageBitmap(blob);
        else bmp = await new Promise((r, j) => { const im = new Image(); im.onload = () => r(im); im.onerror = j; im.src = URL.createObjectURL(blob); });
        const sc = Math.min(1, (max || 2000) / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas');
        c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        if (bmp.close) bmp.close();
        res(c);
      } catch (e) { rej(e); }
    });
  }
  function openPdf() {
    if (!S.book) { toast('책을 먼저 골라 주세요'); return; }
    if (!S.pages.length) { toast('페이지를 먼저 스캔해 주세요'); return; }
    const d = new Date();
    const base = (S.book.title || '스캔').replace(/[\\/:*?"<>|]/g, '_');
    $('#pdfName').value = base + '_' + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    $('#pdfPages').textContent = S.pages.length;
    $('#pdfSub').textContent = S.pages.length + '장을 한 파일로 묶어요';
    $('#pdfSplitNote').textContent = S.settings.mode === 'spread' ? '· 양면 분할 적용' : '· 1면';
    updatePdfEstimate();
    openSheet('sheetPdf');
  }
  function updatePdfEstimate() {
    const per = S.pdf.quality === 'std' ? 0.17 : 0.45;
    const mb = Math.max(0.1, S.pages.length * per);
    const sizeLbl = S.pdf.size === 'a4' ? 'A4' : '원본 비율';
    const qLbl = S.pdf.quality === 'std' ? '표준 화질' : '고화질';
    $('#pdfEstimate').innerHTML = '<b>' + sizeLbl + ' · ' + qLbl + '</b> · 약 ' + (mb < 1 ? Math.round(mb * 1000) + 'KB' : mb.toFixed(1) + 'MB') + ' 예상';
  }
  $('#sizeSeg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $$('#sizeSeg button').forEach(x => x.classList.toggle('on', x === b));
    S.pdf.size = b.dataset.v;
    updatePdfEstimate();
  });
  $('#qSeg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.v === 'high') { toast('고화질 PDF는 Pro에서 열릴 예정이에요 · 지금은 표준으로 저장돼요', 2800); return; }
    $$('#qSeg button').forEach(x => x.classList.toggle('on', x === b));
    S.pdf.quality = b.dataset.v;
    updatePdfEstimate();
  });
  $('#makePdf').addEventListener('click', async () => {
    const btn = $('#makePdf');
    if (btn.disabled) return;
    const pages = S.pages.slice();
    if (!pages.length) { toast('페이지가 없어요'); return; }
    if (!window.jspdf) { toast('PDF 라이브러리를 불러오지 못했어요'); return; }
    const old = btn.innerHTML;
    btn.disabled = true; btn.textContent = '만드는 중…';
    try {
      const { jsPDF } = window.jspdf;
      let doc = null;
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        const c = await blobToCanvas(p.blob, S.pdf.quality === 'std' ? 1600 : 2400);
        const dataUrl = c.toDataURL('image/jpeg', S.pdf.quality === 'std' ? 0.78 : 0.9);
        const pw = c.width, ph = c.height;
        if (!doc) {
          if (S.pdf.size === 'a4') {
            doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: pw > ph ? 'landscape' : 'portrait', compress: true });
          } else {
            const wmm = 210, hmm = 210 * ph / pw;
            doc = new jsPDF({ unit: 'mm', format: [wmm, hmm], orientation: hmm > wmm ? 'portrait' : 'landscape', compress: true });
          }
        } else {
          if (S.pdf.size === 'a4') {
            const landscape = doc.internal.pageSize.getWidth() > doc.internal.pageSize.getHeight();
            doc.addPage('a4', landscape ? 'landscape' : 'portrait');
          } else {
            const wmm = 210, hmm = 210 * ph / pw;
            doc.addPage([wmm, hmm], hmm > wmm ? 'portrait' : 'landscape');
          }
        }
        const pageW = doc.internal.pageSize.getWidth(), pageH = doc.internal.pageSize.getHeight();
        let w = pageW, h = pageW * ph / pw;
        if (h > pageH) { h = pageH; w = pageH * pw / ph; }
        doc.addImage(dataUrl, 'JPEG', (pageW - w) / 2, (pageH - h) / 2, w, h, undefined, 'FAST');
        btn.textContent = '만드는 중… ' + (i + 1) + '/' + pages.length;
        await sleep(0);
      }
      const name = (($('#pdfName').value || '스캔').trim().replace(/[\\/:*?"<>|]/g, '_') || '스캔') + '.pdf';
      doc.save(name);
      closeSheets();
      toast('PDF 저장 완료 · ' + pages.length + '장 · ' + name, 3000);
    } catch (err) {
      console.error(err);
      toast('PDF를 만들지 못했어요: ' + (err && err.message ? err.message : err), 3200);
    } finally {
      btn.disabled = false;
      btn.innerHTML = old;
      paintIcons(btn);
    }
  });
  $('#pdfBtn').addEventListener('click', openPdf);
  $('#quickPdf').addEventListener('click', openPdf);

  /* ============================ camera entry ============================ */
  async function openCamera() {
    if (!S.book) { openNewBook(); return; }
    show('s-camera');
    applyModeUI();
    syncAutoSwitch();
    syncCamHeader();
    $('#pageCount').textContent = (S.pages || []).length;
    if (S.auto.on) setPhase('idle');
    await startCamera();
  }

  /* ============================ settings ============================ */
  function syncSettingsUI() {
    const s = S.settings;
    $('#setAuto').classList.toggle('on', s.autoScan);
    $('#setAuto').setAttribute('aria-checked', s.autoScan ? 'true' : 'false');
    $('#setSound').classList.toggle('on', s.shutterSound);
    $('#setSound').setAttribute('aria-checked', s.shutterSound ? 'true' : 'false');
    $('#setQuick').classList.toggle('on', s.quickSave);
    $('#setQuick').setAttribute('aria-checked', s.quickSave ? 'true' : 'false');
    $$('#setHold button').forEach(b => b.classList.toggle('on', +b.dataset.ms === s.holdMs));
    $$('#holdChips .hchip').forEach(b => b.classList.toggle('on', +b.dataset.ms === s.holdMs));
    $$('.frow .fchip').forEach(b => b.classList.toggle('on', b.dataset.f === s.filter));
  }
  async function refreshStorage() {
    let bytes = 0;
    try { const est = await navigator.storage.estimate(); bytes = est.usage || 0; } catch (e) {}
    const pagesBytes = (await dbAll('pages')).reduce((n, p) => n + (p.size || 0), 0);
    const n = (await dbAll('pages')).length;
    $('#setStorage').textContent = '페이지 ' + fmtSize(pagesBytes) + ' · 브라우저 전체 ' + fmtSize(bytes) + ' · ' + n + '장';
    $('#setStorageTag').textContent = '이 기기에만';
  }
  function openSettings() {
    syncSettingsUI();
    refreshStorage();
    openSheet('sheetMore');
  }
  $('#setAuto').addEventListener('click', () => {
    S.settings.autoScan = !S.settings.autoScan;
    S.auto.on = S.settings.autoScan;
    saveSettings(); syncSettingsUI();
    if (S.cam.on) { syncAutoSwitch(); setPhase(S.auto.on ? 'detect' : 'off'); }
  });
  $('#setSound').addEventListener('click', () => {
    S.settings.shutterSound = !S.settings.shutterSound;
    saveSettings(); syncSettingsUI();
    if (S.settings.shutterSound) shutterSound();
  });
  $('#setQuick').addEventListener('click', () => {
    S.settings.quickSave = !S.settings.quickSave;
    saveSettings(); syncSettingsUI();
    toast(S.settings.quickSave ? '자동 인식·필터 그대로 바로 저장해요' : '촬영하면 보정 화면이 열려요');
  });
  $('#setHold').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    S.settings.holdMs = +b.dataset.ms;
    S.auto.hold = S.settings.holdMs;
    saveSettings(); syncSettingsUI();
  });
  $('#setInstall').addEventListener('click', async () => {
    if (S.installPrompt) {
      S.installPrompt.prompt();
      const r = await S.installPrompt.userChoice;
      if (r && r.outcome === 'accepted') toast('홈 화면에 추가했어요');
      S.installPrompt = null;
      return;
    }
    toast('브라우저 메뉴 ⋮ → ‘앱 설치’ 또는 ‘홈 화면에 추가’를 눌러 주세요 (아이폰은 공유 → 홈 화면에 추가)', 4200);
  });
  $('#setClear').addEventListener('click', () => {
    askConfirm('모든 책과 페이지를 지울까요?', '이 기기에 저장된 스캔 사진·텍스트가 전부 사라져요.', '전부 삭제', async () => {
      await dbClear('pages'); await dbClear('books');
      S.book = null; S.pages = []; S.ocr.results = [];
      closeSheets();
      show('s-library');
      await refreshStorage();
      toast('모든 스캔을 지웠어요');
    });
  });

  /* ============================ nav / sheets ============================ */
  $('#scrim').addEventListener('click', closeSheets);
  $$('[data-close]').forEach(b => b.addEventListener('click', closeSheets));
  $('#libScan').addEventListener('click', openNewBook);
  $('#emptyScan').addEventListener('click', openNewBook);
  $('#tabScan').addEventListener('click', () => { if (S.book) openCamera(); else openNewBook(); });
  $('#tabLib').addEventListener('click', () => show('s-library'));
  $('#tabMore').addEventListener('click', openSettings);
  $('#libMoreBtn').addEventListener('click', openSettings);
  $('#proBanner').addEventListener('click', () => toast('Pro 구독은 준비 중이에요 · 지금은 무료로 전부 쓸 수 있어요', 2800));

  /* ============================ boot ============================ */
  window.addEventListener('resize', () => {
    if (S.edit) { layoutFrame(); placeCorners(); drawQuad(); renderEdit(true); }
  });
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    S.installPrompt = e;
    $('#installState').textContent = '지금 설치';
  });
  window.addEventListener('appinstalled', () => {
    $('#installState').textContent = '설치됨';
    toast('홈 화면에 설치했어요');
  });

  async function boot() {
    paintIcons();
    tickClock();
    setInterval(tickClock, 20000);
    $('#appVer').textContent = VERSION;
    await loadSettings();
    syncSettingsUI();
    S.auto.hold = S.settings.holdMs;
    S.auto.on = S.settings.autoScan;
    await renderLibrary();
    try {
      if (new URLSearchParams(location.search).get('action') === 'scan') setTimeout(openNewBook, 400);
    } catch (e) {}
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e));
    }
    // 테스트/자동화용 (읽기 전용 상태 노출)
    window.__bookscan = {
      S, VERSION,
      api: { openNewBook, openBook, openCamera, openEdit, runOcr, openPdf, renderLibrary, renderPages, processAndSave, autoDetectQuad, findPageQuad, grabFrame, detectNow, applyOps, warpCanvas, quickSave, getOcrWorker, dbAll, dbGet, dbPut, dbClear, show, toast, saveEdit, pickFiles }
    };
  }
  boot().catch(e => { console.error('boot', e); });
})();
