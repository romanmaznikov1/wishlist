/*!
 * Мой вишлист — персональный вишлист для GitHub Pages.
 * Без сборки и зависимостей (QR-библиотека подгружается только по требованию).
 *
 * Данные:  data/wishlist.json — редактируются прямо с сайта (режим владельца → GitHub API).
 * Брони:   Firebase Realtime Database через REST (адрес базы хранится в wishlist.json → settings.firebaseUrl).
 */
(() => {
  'use strict';

  // ===================================================================
  // DOM & templating helpers
  // ===================================================================

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  // html`` escapes every interpolated value unless it is wrapped in raw().
  class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
  const raw = (s) => new Raw(String(s));
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
  const val = (v) => (v instanceof Raw ? v.s
    : Array.isArray(v) ? v.map(val).join('')
      : v === null || v === undefined || v === false ? '' : esc(v));
  const html = (strs, ...vals) => raw(strs.reduce((o, s, i) => o + s + (i < vals.length ? val(vals[i]) : ''), ''));
  const setHTML = (el, h) => { if (el) el.innerHTML = val(h); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const svg = (d) => raw(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`);
  const I = {
    share: svg('<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/>'),
    moon: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
    sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    ext: svg('<path d="M14 4h6v6"/><path d="M10 14L20 4"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>'),
    edit: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    trash: svg('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>'),
    check: svg('<path d="M20 6L9 17l-5-5"/>'),
    up: svg('<path d="M12 19V5"/><path d="M5 12l7-7 7 7"/>'),
    down: svg('<path d="M12 5v14"/><path d="M19 12l-7 7-7-7"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    x: svg('<path d="M18 6L6 18M6 6l12 12"/>'),
    gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    copy: svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'),
    link: svg('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>'),
    user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
    undo: svg('<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>'),
    search: svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'),
  };

  // ===================================================================
  // Config
  // ===================================================================

  const meta = (n) => (document.querySelector(`meta[name="${n}"]`)?.getAttribute('content') || '').trim();

  function detectRepo() {
    const branch = meta('wishlist:branch') || 'main';
    const m = meta('wishlist:repo').match(/^([\w.-]+)\/([\w.-]+)$/);
    if (m) return { owner: m[1], repo: m[2], branch };
    const h = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i);
    if (h) {
      const seg = location.pathname.split('/').filter(Boolean)[0];
      return { owner: h[1], repo: seg && !seg.includes('.') ? seg : `${h[1]}.github.io`, branch };
    }
    return { owner: '', repo: '', branch };
  }

  const REPO = detectRepo();
  const KEY = `wl:${REPO.owner}/${REPO.repo}:`;
  const store = {
    get(k) { try { return localStorage.getItem(KEY + k); } catch { return null; } },
    set(k, v) {
      try {
        if (v === null || v === undefined) localStorage.removeItem(KEY + k);
        else localStorage.setItem(KEY + k, String(v));
      } catch { /* storage unavailable */ }
    },
    json(k, fb) { try { const v = localStorage.getItem(KEY + k); return v ? JSON.parse(v) : fb; } catch { return fb; } },
    setJSON(k, v) { this.set(k, v === null ? null : JSON.stringify(v)); },
  };

  // Test doubles for local development only; ignored on the real site.
  const IS_LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const devOverride = (k) => (IS_LOCAL ? store.get(k) : null);
  const GH_API = (devOverride('dev:github-api') || 'https://api.github.com').replace(/\/+$/, '');
  const DATA_PATH = 'data/wishlist.json';
  const POLL_MS = 30000;
  const CURRENCIES = ['RUB', 'USD', 'EUR', 'KZT', 'BYN'];
  const EMOJIS = ['🎁', '🎧', '📚', '☕', '🎲', '🧣', '⌚', '🎈', '💄', '👟', '🎮', '📷', '🌿', '🍷', '✈️', '🎨', '🧸', '💍', '🖋️', '🧴', '🎟️', '🛋️', '🚲', '🎸', '🧘', '🍫', '🕯️', '💻', '📱', '🏕️'];
  const PRIORITY = {
    3: { label: 'Очень хочу', icon: '🔥' },
    2: { label: 'Хочу', icon: '' },
    1: { label: 'Было бы неплохо', icon: '' },
  };
  const HINT_SUGGESTIONS = ['Размер одежды', 'Размер обуви', 'Любимые цвета', 'Люблю', 'Не дарите, пожалуйста', 'Аллергия'];
  const STORES = [
    [/(^|\.)ozon\./, 'Ozon'], [/(^|\.)(wildberries\.|wb\.ru$)/, 'Wildberries'], [/market\.yandex\./, 'Яндекс Маркет'],
    [/(^|\.)lamoda\./, 'Lamoda'], [/(^|\.)dns-shop\./, 'DNS'], [/(^|\.)mvideo\./, 'М.Видео'], [/(^|\.)megamarket\./, 'Мегамаркет'],
    [/(^|\.)aliexpress\./, 'AliExpress'], [/(^|\.)goldapple\./, 'Золотое Яблоко'], [/(^|\.)letu\./, 'Лэтуаль'],
    [/(^|\.)chitai-gorod\./, 'Читай-город'], [/(^|\.)labirint\./, 'Лабиринт'], [/(^|\.)amazon\./, 'Amazon'], [/(^|\.)apple\.com$/, 'Apple'],
    [/(^|\.)eldorado\./, 'Эльдорадо'], [/(^|\.)citilink\./, 'Ситилинк'], [/(^|\.)avito\./, 'Авито'], [/(^|\.)detmir\./, 'Детский мир'],
    [/(^|\.)sportmaster\./, 'Спортмастер'], [/(^|\.)(lemanapro|leroymerlin)\./, 'Лемана ПРО'], [/(^|\.)hoff\./, 'Hoff'],
    [/(^|\.)afisha\./, 'Афиша'], [/(^|\.)kassir\./, 'Kassir.ru'], [/(^|\.)etsy\./, 'Etsy'], [/(^|\.)ikea\./, 'IKEA'],
  ];

  // Firebase Realtime Database rules for reservations (shown in settings, also saved as firebase-rules.json).
  const FIREBASE_RULES = JSON.stringify({
    rules: {
      '.read': false,
      '.write': false,
      reservations: {
        '.read': true,
        $wishId: {
          '.write': true,
          '.validate': "$wishId.matches(/^[A-Za-z0-9_-]+$/) && $wishId.length <= 64 && newData.hasChildren()",
          $memberId: {
            '.validate': "$memberId.matches(/^[A-Za-z0-9_-]+$/) && $memberId.length >= 6 && $memberId.length <= 40 && newData.hasChild('at')",
            at: { '.validate': 'newData.isNumber() && newData.val() <= now + 60000' },
            name: { '.validate': 'newData.isString() && newData.val().length <= 40' },
            note: { '.validate': 'newData.isString() && newData.val().length <= 200' },
            group: { '.validate': 'newData.isBoolean()' },
            $other: { '.validate': false },
          },
        },
      },
    },
  }, null, 2);

  // ===================================================================
  // State
  // ===================================================================

  const state = {
    data: null,
    base: null,            // updatedAt of the version loaded from the server
    dirty: false,
    saving: false,
    savedAt: 0,
    staleDraft: null,
    owner: store.get('owner') === '1',
    spoilers: false,       // owner explicitly chose to see reservations
    res: {},               // reservations tree from Firebase
    resState: 'off',       // off | ok | error
    mine: store.json('mine', {}),   // wishId -> memberId reserved from this device
    f: { q: '', cat: 'all', price: 'any', free: false, sort: 'manual' },
    pollTimer: null,
    rendered: false,
    localImages: {},       // images/<file> -> data URL preview until Pages redeploys
  };

  // ===================================================================
  // Formatting
  // ===================================================================

  function plural(n, forms) {
    const a = Math.abs(n) % 100;
    const b = a % 10;
    if (a > 10 && a < 20) return forms[2];
    if (b > 1 && b < 5) return forms[1];
    if (b === 1) return forms[0];
    return forms[2];
  }

  function money(v, cur) {
    if (v === null || v === undefined || !Number.isFinite(v)) return '';
    const frac = v % 1 ? 2 : 0;
    const opts = { style: 'currency', currency: cur || 'RUB', minimumFractionDigits: frac, maximumFractionDigits: frac };
    // narrowSymbol gives ₸ / Br instead of KZT / BYN; older browsers reject it.
    for (const currencyDisplay of ['narrowSymbol', 'symbol']) {
      try { return new Intl.NumberFormat('ru-RU', { ...opts, currencyDisplay }).format(v); } catch { /* try next */ }
    }
    return `${v} ${cur || ''}`.trim();
  }

  const curOf = (w) => w.currency || state.data.profile.currency || 'RUB';
  const curSymbol = (cur) => money(0, cur).replace(/[\d\s.,]/g, '') || cur;

  function parseDay(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function isoDay(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  const dayMonth = (d) => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

  function rid(n = 10) {
    const a = new Uint8Array(n);
    crypto.getRandomValues(a);
    return Array.from(a, (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
  }

  function safeUrl(u, allowLocal = false) {
    if (!u) return '';
    const s = String(u).trim();
    if (allowLocal) {
      if (/^images\/[\w.-]+$/.test(s)) return s;
      if (/^(data:image\/(png|jpe?g|gif|webp);base64,|blob:)/i.test(s)) return s;
    }
    try {
      const x = new URL(s);
      return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : '';
    } catch {
      return '';
    }
  }

  function storeName(u) {
    try {
      const host = new URL(u).hostname.replace(/^(www|m)\./, '');
      const hit = STORES.find(([re]) => re.test(host));
      return hit ? hit[1] : host;
    } catch {
      return '';
    }
  }

  const clip = (s, n) => (typeof s === 'string' ? s.trim().slice(0, n) : '');
  const str = (v, fb = '') => (typeof v === 'string' ? v.trim() : v === null || v === undefined ? fb : String(v).trim()) || fb;
  const num = (v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : Number(String(v).replace(/\s/g, '').replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  // UTF-8 safe base64 (btoa/atob only handle Latin-1)
  function b64encode(text) {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function b64decode(b64) {
    const bin = atob(String(b64).replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  // ===================================================================
  // Data model
  // ===================================================================

  function normWish(w) {
    return {
      id: /^[A-Za-z0-9_-]{1,64}$/.test(w.id || '') ? w.id : `w_${rid(8)}`,
      title: clip(str(w.title), 140),
      url: safeUrl(w.url),
      image: safeUrl(w.image, true),
      emoji: clip(str(w.emoji), 8),
      price: num(w.price),
      currency: CURRENCIES.includes(w.currency) ? w.currency : '',
      category: clip(str(w.category), 40),
      priority: [1, 2, 3].includes(Number(w.priority)) ? Number(w.priority) : 2,
      note: clip(str(w.note), 600),
      group: !!w.group,
      status: w.status === 'done' ? 'done' : 'active',
      hidden: !!w.hidden,
      createdAt: /^\d{4}-\d{2}-\d{2}/.test(w.createdAt || '') ? String(w.createdAt).slice(0, 10) : isoDay(),
      ...(w.demo ? { demo: true } : {}),
    };
  }

  function normalize(d) {
    const src = d && typeof d === 'object' ? d : {};
    const p = src.profile && typeof src.profile === 'object' ? src.profile : {};
    const ev = p.event && typeof p.event === 'object' && parseDay(p.event.date) ? p.event : null;
    const ids = new Set();
    const wishes = (Array.isArray(src.wishes) ? src.wishes : [])
      .filter((w) => w && typeof w === 'object' && str(w.title))
      .map(normWish)
      .map((w) => { if (ids.has(w.id)) w.id = `w_${rid(8)}`; ids.add(w.id); return w; });
    const cats = (Array.isArray(src.categories) ? src.categories : []).map((c) => clip(str(c), 40)).filter(Boolean);
    return {
      version: 1,
      updatedAt: str(src.updatedAt) || null,
      profile: {
        title: clip(str(p.title, 'Мой вишлист'), 60),
        name: clip(str(p.name), 60),
        bio: clip(str(p.bio), 600),
        avatar: clip(str(p.avatar, '🎁'), 300),
        currency: CURRENCIES.includes(p.currency) ? p.currency : 'RUB',
        event: ev ? { title: clip(str(ev.title, 'Праздник'), 40), emoji: clip(str(ev.emoji, '🎉'), 8), date: String(ev.date).slice(0, 10), yearly: !!ev.yearly } : null,
        hints: (Array.isArray(p.hints) ? p.hints : [])
          .filter((h) => h && str(h.label) && str(h.value))
          .map((h) => ({ label: clip(str(h.label), 40), value: clip(str(h.value), 160) })),
      },
      settings: { firebaseUrl: clip(str(src.settings?.firebaseUrl), 200) },
      categories: [...new Set(cats)],
      wishes,
    };
  }

  const findWish = (id) => state.data?.wishes.find((w) => w.id === id);
  const activeWishes = () => state.data.wishes.filter((w) => w.status === 'active' && (state.owner || !w.hidden));
  const doneWishes = () => state.data.wishes.filter((w) => w.status === 'done' && (state.owner || !w.hidden));

  function allCategories() {
    const set = new Set(state.data.categories);
    state.data.wishes.forEach((w) => w.category && set.add(w.category));
    return [...set];
  }

  function palette(w) {
    const cats = allCategories();
    const i = w.category ? cats.indexOf(w.category) : -1;
    if (i >= 0) return i % 8;
    let h = 0;
    for (const ch of w.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return h % 8;
  }

  function nextEvent(ev) {
    if (!ev) return null;
    const d = parseDay(ev.date);
    if (!d) return null;
    const today = startOfToday();
    let dt = d;
    if (ev.yearly) {
      dt = new Date(today.getFullYear(), d.getMonth(), d.getDate());
      if (dt < today) dt = new Date(today.getFullYear() + 1, d.getMonth(), d.getDate());
    }
    const days = Math.round((dt - today) / 86400000);
    return days < 0 ? null : { date: dt, days };
  }

  // ===================================================================
  // GitHub (owner editing)
  // ===================================================================

  const getToken = () => store.get('gh-token') || '';
  const contentsUrl = (path) => `${GH_API}/repos/${REPO.owner}/${REPO.repo}/contents/${path}`;

  function ghRequest(token, url, opts = {}) {
    const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (opts.body) headers['Content-Type'] = 'application/json';
    return fetch(url, { ...opts, headers, cache: 'no-store' });
  }

  async function ghError(res) {
    let msg = '';
    try { msg = (await res.json()).message || ''; } catch { /* no body */ }
    if (res.status === 401) return new Error('GitHub не принял токен. Проверьте, что он скопирован целиком и не истёк.');
    if (res.status === 403 || res.status === 404) {
      return new Error(`У токена нет права записи в репозиторий «${REPO.repo}». Создайте токен заново: доступ к репозиторию ${REPO.repo} и право Contents: Read and write.`);
    }
    if (res.status === 409) return new Error('GitHub сообщил о конфликте версий. Обновите страницу и попробуйте ещё раз.');
    if (res.status === 422) return new Error(`GitHub отклонил изменения: ${msg}`);
    return new Error(`Ошибка GitHub (${res.status})${msg ? `: ${msg}` : ''}`);
  }

  async function ghVerify(token) {
    const u = await ghRequest(token, `${GH_API}/user`);
    if (!u.ok) throw await ghError(u);
    const user = await u.json();
    const r = await ghRequest(token, `${GH_API}/repos/${REPO.owner}/${REPO.repo}`);
    if (!r.ok) throw await ghError(r);
    return user.login || '';
  }

  async function ghSaveData(token, data, base, force = false) {
    const url = contentsUrl(DATA_PATH);
    const cur = await ghRequest(token, `${url}?ref=${encodeURIComponent(REPO.branch)}`);
    let sha;
    if (cur.ok) {
      const j = await cur.json();
      sha = j.sha;
      if (!force && base) {
        let remote = null;
        try { remote = JSON.parse(b64decode(j.content)); } catch { /* unreadable remote: overwrite */ }
        if (remote && remote.updatedAt && remote.updatedAt !== base) {
          const err = new Error('conflict');
          err.code = 'conflict';
          throw err;
        }
      }
    } else if (cur.status !== 404) {
      throw await ghError(cur);
    }
    const out = { ...data, updatedAt: new Date().toISOString() };
    const body = {
      message: `Вишлист: обновление от ${new Date().toLocaleString('ru-RU')}`,
      content: b64encode(`${JSON.stringify(out, null, 2)}\n`),
      branch: REPO.branch,
    };
    if (sha) body.sha = sha;
    const put = await ghRequest(token, url, { method: 'PUT', body: JSON.stringify(body) });
    if (!put.ok) throw await ghError(put);
    return out;
  }

  async function ghUploadImage(token, blob, name) {
    const path = `images/${name}`;
    const dataUrl = await blobToDataUrl(blob);
    const put = await ghRequest(token, contentsUrl(path), {
      method: 'PUT',
      body: JSON.stringify({ message: `Вишлист: фото ${name}`, content: dataUrl.split(',')[1], branch: REPO.branch }),
    });
    if (!put.ok) throw await ghError(put);
    state.localImages[path] = dataUrl;
    return path;
  }

  function blobToDataUrl(blob) {
    return new Promise((ok, fail) => {
      const fr = new FileReader();
      fr.onload = () => ok(fr.result);
      fr.onerror = () => fail(fr.error);
      fr.readAsDataURL(blob);
    });
  }

  async function prepareImage(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, fail) => {
        const im = new Image();
        im.onload = () => ok(im);
        im.onerror = () => fail(new Error('Не удалось прочитать картинку'));
        im.src = url;
      });
      const max = 1200;
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * k));
      const h = Math.max(1, Math.round(img.naturalHeight * k));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
      if (!blob) throw new Error('Не удалось сжать картинку');
      return { blob, dataUrl: await blobToDataUrl(blob) };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // ===================================================================
  // Reservations (Firebase Realtime Database REST API)
  // ===================================================================

  const resApi = {
    url() {
      const u = (devOverride('dev:firebase') || state.data?.settings.firebaseUrl || '').trim().replace(/\/+$/, '');
      if (/^https:\/\/[a-z0-9.-]+\.(firebaseio\.com|firebasedatabase\.app)$/i.test(u)) return u;
      if (IS_LOCAL && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(u)) return u;
      return '';
    },
    enabled() { return !!this.url(); },
    async all(base = this.url()) {
      const r = await fetch(`${base}/reservations.json`, { cache: 'no-store' });
      if (!r.ok) throw new Error(`reservations ${r.status}`);
      const j = await r.json();
      return j && typeof j === 'object' ? j : {};
    },
    async put(wishId, memberId, rec, base = this.url()) {
      const r = await fetch(`${base}/reservations/${wishId}/${memberId}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rec),
      });
      if (!r.ok) throw Object.assign(new Error(`put ${r.status}`), { status: r.status });
    },
    async del(path, base = this.url()) {
      const r = await fetch(`${base}/reservations/${path}.json`, { method: 'DELETE' });
      if (!r.ok) throw Object.assign(new Error(`delete ${r.status}`), { status: r.status });
    },
  };

  const showReservations = () => resApi.enabled() && (!state.owner || state.spoilers);

  // Reservation info for a wish, regardless of surprise mode.
  function resRaw(wishId) {
    const node = state.res?.[wishId];
    if (!node || typeof node !== 'object') return null;
    const all = Object.entries(node)
      .filter(([, m]) => m && typeof m === 'object' && typeof m.at === 'number')
      .map(([id, m]) => ({ id, name: clip(m.name, 40), note: clip(m.note, 200), group: !!m.group, at: m.at }))
      .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
    if (!all.length) return null;
    const lead = all[0];
    const members = lead.group ? all : [lead];
    const myId = state.mine[wishId];
    return { lead, members, group: lead.group, mine: !!myId && members.some((m) => m.id === myId), myId, losers: all.filter((m) => !members.includes(m)) };
  }

  // What the current viewer is allowed to see.
  const resInfo = (wishId) => (showReservations() ? resRaw(wishId) : null);

  async function refreshReservations() {
    if (!showReservations()) { state.res = {}; state.resState = resApi.enabled() ? 'hidden' : 'off'; return; }
    try {
      state.res = await resApi.all();
      state.resState = 'ok';
      cleanupMine();
    } catch {
      state.resState = 'error';
    }
  }

  // Forget local records of reservations that no longer exist (e.g. removed by the owner).
  function cleanupMine() {
    let changed = false;
    for (const [wishId, memberId] of Object.entries(state.mine)) {
      if (!state.res[wishId] || !state.res[wishId][memberId]) { delete state.mine[wishId]; changed = true; }
    }
    if (changed) store.setJSON('mine', state.mine);
  }

  function startPolling() {
    clearInterval(state.pollTimer);
    if (!showReservations()) return;
    state.pollTimer = setInterval(pollNow, POLL_MS);
  }

  async function pollNow() {
    if (document.hidden || !showReservations()) return;
    const before = JSON.stringify(state.res);
    await refreshReservations();
    if (JSON.stringify(state.res) !== before) { renderGrid(); renderStats(); }
  }

  async function reserve(wishId, { name, group, note }) {
    await refreshReservations();
    if (state.resState !== 'ok') throw new Error('offline');
    const before = resRaw(wishId);
    if (before && !before.group) return 'taken';
    const memberId = rid(12);
    const rec = { at: { '.sv': 'timestamp' }, group: before ? true : !!group };
    if (name) rec.name = name;
    if (!before && rec.group && note) rec.note = note;
    await resApi.put(wishId, memberId, rec);
    state.mine[wishId] = memberId;
    store.setJSON('mine', state.mine);
    await refreshReservations();
    const after = resRaw(wishId);
    if (!after || !after.members.some((m) => m.id === memberId)) {
      // Someone was faster: withdraw our record.
      await resApi.del(`${wishId}/${memberId}`).catch(() => {});
      delete state.mine[wishId];
      store.setJSON('mine', state.mine);
      await refreshReservations();
      return 'taken';
    }
    return before ? 'joined' : 'ok';
  }

  // ===================================================================
  // Data loading / saving
  // ===================================================================

  async function fetchData() {
    const token = state.owner ? getToken() : '';
    if (token && REPO.owner) {
      try {
        const r = await ghRequest(token, `${contentsUrl(DATA_PATH)}?ref=${encodeURIComponent(REPO.branch)}`);
        if (r.ok) return JSON.parse(b64decode((await r.json()).content));
      } catch { /* fall back to the published file */ }
    }
    const r = await fetch(`${DATA_PATH}?v=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }

  function applyDraft() {
    state.dirty = false;
    state.staleDraft = null;
    const d = store.json('draft', null);
    if (!state.owner || !d || !d.data) return;
    if (d.base === state.base) {
      state.data = normalize(d.data);
      state.dirty = true;
    } else {
      state.staleDraft = d;
    }
  }

  function markDirty() {
    state.dirty = true;
    store.setJSON('draft', { base: state.base, at: Date.now(), data: state.data });
    renderAll();
  }

  async function save() {
    if (!state.dirty || state.saving) return;
    const token = getToken();
    if (!token) { openSettings('github', { thenSave: true }); return; }
    state.saving = true;
    renderOwnerBar();
    try {
      let out;
      try {
        out = await ghSaveData(token, state.data, state.base);
      } catch (e) {
        if (e.code !== 'conflict') throw e;
        const ok = await confirmDialog('Вишлист на GitHub изменился после того, как вы открыли страницу (например, с другого устройства). Перезаписать его вашей версией?', { title: 'Конфликт версий', ok: 'Перезаписать', danger: true });
        if (!ok) return;
        out = await ghSaveData(token, state.data, state.base, true);
      }
      state.data = normalize(out);
      state.base = out.updatedAt;
      state.dirty = false;
      state.savedAt = Date.now();
      store.set('draft', null);
      toast('Сохранено! Гости увидят изменения через минуту ✨');
    } catch (e) {
      toast(e.message || 'Не удалось сохранить', 'err');
    } finally {
      state.saving = false;
      renderAll();
    }
  }

  // ===================================================================
  // Rendering
  // ===================================================================

  function renderAll() {
    if (!state.data) return;
    document.body.classList.toggle('is-owner', state.owner);
    renderOwnerBar();
    renderHero();
    renderNotices();
    renderHowto();
    renderHints();
    renderToolbar();
    renderGrid();
    renderDone();
    renderFooter();
    state.rendered = true;
  }

  function renderOwnerBar() {
    const bar = $('#ownerBar');
    if (!state.owner || !state.data) { bar.hidden = true; return; }
    bar.hidden = false;
    const saveCtl = state.saving
      ? html`<span class="save-state"><span class="spinner"></span> Сохраняем…</span>`
      : state.dirty
        ? html`<button class="btn btn--save" type="button" data-action="save">💾 Сохранить</button>`
        : html`<span class="save-state" title="Всё сохранено">✓<span class="save-state__text"> Всё сохранено</span></span>`;
    setHTML(bar, html`
      <div class="wrap${state.dirty ? ' is-dirty' : ''}">
        <div class="owner-bar__title">✏️ Режим владельца <small>${state.spoilers ? '· брони видны 👀' : '· брони скрыты 🤫'}</small></div>
        <button class="btn btn--primary owner-bar__add" type="button" data-action="add" aria-label="Добавить желание">${I.plus}<span class="btn__label--add">Желание</span></button>
        <button class="btn" type="button" data-action="profile" aria-label="Профиль">${I.user}<span class="btn__label--opt">Профиль</span></button>
        <button class="btn" type="button" data-action="settings" aria-label="Настройки">${I.gear}<span class="btn__label--opt">Настройки</span></button>
        ${saveCtl}
        <button class="btn btn--icon" type="button" data-action="owner-exit" aria-label="Выйти из режима владельца" title="Выйти из режима владельца">${I.x}</button>
      </div>`);
  }

  function avatarHTML(p) {
    const src = safeUrl(p.avatar, true);
    return src
      ? html`<img src="${state.localImages[src] || src}" alt="" referrerpolicy="no-referrer" data-fallback>`
      : html`${p.avatar || '🎁'}`;
  }

  function renderHero() {
    const p = state.data.profile;
    document.title = p.name ? `${p.title} · ${p.name}` : p.title;
    const updated = state.data.updatedAt ? new Date(state.data.updatedAt) : null;
    setHTML($('#who'), html`
      <div class="avatar">${avatarHTML(p)}</div>
      <div style="min-width:0">
        <div class="who__name">${p.name || 'Список желаний'}</div>
        <div class="who__sub">${updated && !Number.isNaN(+updated) ? `обновлён ${dayMonth(updated)}` : 'вишлист'}</div>
      </div>`);
    $('#title').textContent = p.title;
    const bio = $('#bio');
    bio.textContent = p.bio;
    bio.hidden = !p.bio;

    const ev = nextEvent(p.event);
    const pill = $('#eventPill');
    if (ev) {
      const when = ev.days === 0 ? 'сегодня! 🎉' : ev.days === 1 ? 'завтра' : `через ${ev.days} ${plural(ev.days, ['день', 'дня', 'дней'])}`;
      setHTML(pill, html`<div class="event-pill"><span class="event-pill__icon" aria-hidden="true">${p.event.emoji || '🎉'}</span><span>${p.event.title} <span class="event-pill__days">${when}</span> <span class="event-pill__date">· ${dayMonth(ev.date)}</span></span></div>`);
      pill.hidden = false;
    } else {
      pill.hidden = true;
      setHTML(pill, '');
    }
    renderStats();
    updateThemeIcon();
  }

  function renderStats() {
    const list = activeWishes().filter((w) => !w.hidden);
    const el = $('#stats');
    if (!list.length) { setHTML(el, ''); return; }
    const parts = [html`<b>${list.length}</b> ${plural(list.length, ['желание', 'желания', 'желаний'])}`];
    if (showReservations() && state.resState === 'ok') {
      const free = list.filter((w) => !resRaw(w.id)).length;
      parts.push(html`свободно: <b>${free}</b>`);
    }
    const cur = state.data.profile.currency;
    const prices = list.filter((w) => w.price !== null && curOf(w) === cur).map((w) => w.price);
    if (prices.length) {
      const lo = Math.min(...prices);
      const hi = Math.max(...prices);
      parts.push(lo === hi ? html`${money(lo, cur)}` : html`от ${money(lo, cur)} до ${money(hi, cur)}`);
    }
    setHTML(el, parts.map((p, i) => html`${i ? ' · ' : ''}<span class="stats__part">${p}</span>`));
  }

  function renderNotices() {
    const out = [];
    if (state.owner) {
      if (state.staleDraft) {
        out.push(html`<div class="notice notice--gold"><div class="notice__icon">📝</div><div class="notice__body"><strong>Найден несохранённый черновик</strong><p>Он сделан ${new Date(state.staleDraft.at).toLocaleString('ru-RU')}, но с тех пор вишлист уже изменился.</p><div class="notice__actions"><button class="btn btn--sm" type="button" data-action="draft-restore">Восстановить черновик</button><button class="btn btn--sm btn--ghost" type="button" data-action="draft-drop">Удалить черновик</button></div></div></div>`);
      }
      const demo = state.data.wishes.filter((w) => w.demo).length;
      if (demo) {
        out.push(html`<div class="notice notice--violet"><div class="notice__icon">✨</div><div class="notice__body"><strong>Это примеры желаний</strong><p>Замените их своими: нажмите на карточку → «Изменить», или добавьте новое желание кнопкой «Желание». Профиль и праздник настраиваются в «Профиле».</p><div class="notice__actions"><button class="btn btn--sm btn--primary" type="button" data-action="add">${I.plus} Добавить своё желание</button><button class="btn btn--sm" type="button" data-action="clear-demo">Удалить все примеры (${demo})</button></div></div></div>`);
      }
      if (!resApi.enabled()) {
        out.push(html`<div class="notice notice--accent"><div class="notice__icon">🎁</div><div class="notice__body"><strong>Включите бронирование подарков</strong><p>Тогда гости смогут отмечать «Подарю», и никто не купит одно и то же. Нужна бесплатная база Firebase — настройка займёт около 3 минут.</p><div class="notice__actions"><button class="btn btn--sm btn--primary" type="button" data-action="settings-firebase">Подключить</button></div></div></div>`);
      }
      if (state.savedAt && Date.now() - state.savedAt < 120000 && !state.dirty) {
        out.push(html`<div class="notice"><div class="notice__icon">🚀</div><div class="notice__body"><strong>Изменения сохранены</strong><p>Сайт для гостей обновляется — это занимает около минуты.</p></div></div>`);
      }
    } else if (resApi.enabled() && state.resState === 'error') {
      out.push(html`<div class="notice notice--gold"><div class="notice__icon">⚠️</div><div class="notice__body"><strong>Не удалось загрузить брони</strong><p>Проверьте интернет — пока непонятно, какие подарки уже выбраны.</p><div class="notice__actions"><button class="btn btn--sm" type="button" data-action="res-retry">Повторить</button></div></div></div>`);
    }
    setHTML($('#notices'), out);
  }

  function renderHowto() {
    const el = $('#howto');
    if (state.owner || store.get('howto-hidden') === '1' || !activeWishes().length) { el.hidden = true; return; }
    el.hidden = false;
    const steps = resApi.enabled()
      ? [
        html`<b>Выберите желание</b> — по цене, категории или по тому, как сильно хочется.`,
        html`<b>Нажмите «Подарю»</b> — желание пометится как занятое, и никто не купит его повторно.`,
        html`<b>Это секрет</b> — владелец списка не видит, кто и что выбрал. Сюрприз сохранится 🤫`,
      ]
      : [
        html`<b>Выберите желание</b> — по цене, категории или по тому, как сильно хочется.`,
        html`<b>Откройте «Где купить»</b> — там ссылка на подходящий товар.`,
        html`<b>Договоритесь с другими гостями</b>, кто что дарит, чтобы подарки не повторялись.`,
      ];
    setHTML(el, html`
      <div class="howto__head">
        <h2 class="howto__title">Как выбрать подарок 🎁</h2>
        <button class="btn btn--ghost btn--sm btn--icon" type="button" data-action="howto-hide" aria-label="Скрыть подсказку" title="Скрыть">${I.x}</button>
      </div>
      <ol class="howto__steps">${steps.map((s) => html`<li><span>${s}</span></li>`)}</ol>`);
  }

  function renderHints() {
    const el = $('#hints');
    const hints = state.data.profile.hints;
    if (!hints.length) {
      if (state.owner) {
        el.hidden = false;
        setHTML(el, html`<div class="notice"><div class="notice__icon">💡</div><div class="notice__body"><strong>Подсказки для дарителей</strong><p>Добавьте размеры одежды и обуви, любимые цвета и то, что дарить не нужно, — гостям будет проще выбрать.</p><div class="notice__actions"><button class="btn btn--sm" type="button" data-action="profile">Добавить подсказки</button></div></div></div>`);
      } else {
        el.hidden = true;
      }
      return;
    }
    el.hidden = false;
    setHTML(el, html`
      <h2 class="section-title">💡 Подсказки для дарителей</h2>
      <ul class="hints__list">${hints.map((h) => html`<li class="hint"><span class="hint__label">${h.label}:</span><span class="hint__value">${h.value}</span></li>`)}</ul>`);
  }

  function renderToolbar() {
    const list = activeWishes();
    const tb = $('#toolbar');
    tb.hidden = list.length < 4;
    const counts = new Map();
    list.forEach((w) => w.category && counts.set(w.category, (counts.get(w.category) || 0) + 1));
    const cats = allCategories().filter((c) => counts.get(c));
    if (state.f.cat !== 'all' && !counts.get(state.f.cat)) state.f.cat = 'all';
    setHTML($('#chips'), cats.length < 2 ? '' : html`
      <button class="chip" type="button" data-action="cat" data-cat="all" aria-pressed="${state.f.cat === 'all'}">Все <span class="chip__count">${list.length}</span></button>
      ${cats.map((c) => html`<button class="chip" type="button" data-action="cat" data-cat="${c}" aria-pressed="${state.f.cat === c}">${c} <span class="chip__count">${counts.get(c)}</span></button>`)}`);
    const sym = curSymbol(state.data.profile.currency);
    const priceSel = $('#price');
    const labels = { any: 'Любая цена', lt3: `до 3 тыс. ${sym}`, '3to10': `3–10 тыс. ${sym}`, gt10: `от 10 тыс. ${sym}` };
    setHTML(priceSel, Object.entries(labels).map(([v, l]) => html`<option value="${v}">${l}</option>`));
    priceSel.value = state.f.price;
    $('#sort').value = state.f.sort;
    $('#freeSwitch').hidden = !(showReservations() && state.resState === 'ok');
    $('#free').checked = state.f.free;
  }

  function filteredWishes() {
    let list = activeWishes();
    const q = state.f.q.trim().toLowerCase();
    if (q) list = list.filter((w) => `${w.title} ${w.note} ${w.category} ${storeName(w.url)}`.toLowerCase().includes(q));
    if (state.f.cat !== 'all') list = list.filter((w) => w.category === state.f.cat);
    const p = state.f.price;
    if (p !== 'any') {
      list = list.filter((w) => w.price !== null && (p === 'lt3' ? w.price < 3000 : p === '3to10' ? w.price >= 3000 && w.price <= 10000 : w.price > 10000));
    }
    const vis = showReservations() && state.resState === 'ok';
    if (state.f.free && vis) list = list.filter((w) => { const r = resRaw(w.id); return !r || r.group || r.mine; });
    const order = new Map(state.data.wishes.map((w, i) => [w.id, i]));
    const cmp = {
      manual: (a, b) => order.get(a.id) - order.get(b.id),
      hot: (a, b) => b.priority - a.priority || order.get(a.id) - order.get(b.id),
      cheap: (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity),
      expensive: (a, b) => (b.price ?? -1) - (a.price ?? -1),
      new: (a, b) => b.createdAt.localeCompare(a.createdAt) || order.get(a.id) - order.get(b.id),
    }[state.f.sort] || ((a, b) => order.get(a.id) - order.get(b.id));
    list = [...list].sort(cmp);
    if (vis && !state.owner) {
      // Guests see free wishes first; chosen ones sink. The owner always keeps their own order (and the ↑↓ buttons).
      const rank = (w) => { const r = resRaw(w.id); return !r ? 0 : r.mine || r.group ? 1 : 2; };
      list = list.map((w, i) => ({ w, i, r: rank(w) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.w);
    }
    return list;
  }

  function imgSrc(image) {
    const s = safeUrl(image, true);
    return s ? state.localImages[s] || s : '';
  }

  function mediaHTML(w) {
    const src = imgSrc(w.image);
    return html`<span class="card__emoji" aria-hidden="true">${w.emoji || '🎁'}</span>${src ? html`<img src="${src}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-fallback>` : ''}`;
  }

  function priceHTML(w, cls = '') {
    return w.price !== null
      ? html`<span class="price ${cls}">${money(w.price, curOf(w))}</span>`
      : html`<span class="price price--none">цена не указана</span>`;
  }

  const names = (members) => members.map((m) => m.name || 'гость').join(', ');

  function cardHTML(w, { canMove } = {}) {
    const r = resInfo(w.id);
    const taken = r && !r.mine && !r.group;
    const cls = ['card', taken ? 'is-taken' : '', r?.mine ? 'is-mine' : '', w.hidden ? 'is-hidden-wish' : ''].filter(Boolean).join(' ');
    const badges = [
      w.priority === 3 ? html`<span class="badge badge--hot">🔥 Очень хочу</span>` : '',
      w.group ? html`<span class="badge badge--group">🤝 Можно скинуться</span>` : '',
      w.hidden ? html`<span class="badge badge--draft">Черновик</span>` : '',
      w.demo && state.owner ? html`<span class="badge">Пример</span>` : '',
    ];
    const ribbon = r ? (r.mine ? html`<span class="ribbon ribbon--mine">Вы дарите 💚</span>` : r.group ? html`<span class="ribbon ribbon--group">Скидываются 🤝</span>` : html`<span class="ribbon">Уже выбрали 🎁</span>`) : '';
    const store = w.url ? storeName(w.url) : '';

    let resLine = '';
    if (r) {
      if (r.mine) resLine = html`<div class="res-line res-line--mine">💚 <span>${r.group ? `Вы в совместном подарке (${r.members.length})` : 'Вы дарите этот подарок'}</span></div>`;
      else if (r.group) resLine = html`<div class="res-line res-line--group">🤝 <span>Скидываются: ${names(r.members)}</span></div>`;
      else resLine = html`<div class="res-line res-line--taken">🎁 <span>${r.lead.name ? `Дарит ${r.lead.name}` : 'Этот подарок уже выбрали'}</span></div>`;
    }

    const buy = w.url ? html`<a class="btn btn--soft btn--icon" href="${w.url}" target="_blank" rel="noopener noreferrer nofollow" aria-label="Где купить${store ? `: ${store}` : ''}" title="Где купить">${I.ext}</a>` : '';
    let actions;
    if (state.owner) {
      actions = html`<div class="owner-tools">
        <button class="btn btn--soft btn--sm" type="button" data-action="edit" data-id="${w.id}">${I.edit} Изменить</button>
        <button class="btn btn--green btn--sm" type="button" data-action="done" data-id="${w.id}" title="Отметить исполненным" aria-label="Отметить исполненным">${I.check}<span class="btn__text">Исполнено</span></button>
        ${canMove ? html`<button class="btn btn--ghost btn--sm btn--icon" type="button" data-action="up" data-id="${w.id}" aria-label="Выше">${I.up}</button><button class="btn btn--ghost btn--sm btn--icon" type="button" data-action="down" data-id="${w.id}" aria-label="Ниже">${I.down}</button>` : ''}
      </div>`;
    } else if (!resApi.enabled()) {
      actions = w.url
        ? html`<div class="card__actions"><a class="btn btn--primary" href="${w.url}" target="_blank" rel="noopener noreferrer nofollow">Где купить ${I.ext}</a></div>`
        : html`<div class="card__actions"><button class="btn btn--soft" type="button" data-action="open" data-id="${w.id}">Подробнее</button></div>`;
    } else if (!r) {
      actions = html`<div class="card__actions"><button class="btn btn--primary" type="button" data-action="reserve" data-id="${w.id}">🎁 Подарю</button>${buy}</div>`;
    } else if (r.mine) {
      actions = html`<div class="card__actions"><button class="btn btn--soft" type="button" data-action="unreserve" data-id="${w.id}">Отменить бронь</button>${buy}</div>`;
    } else if (r.group) {
      actions = html`<div class="card__actions"><button class="btn btn--primary" type="button" data-action="reserve" data-id="${w.id}">🤝 Скинуться</button>${buy}</div>`;
    } else {
      actions = html`<div class="card__actions"><button class="btn btn--soft" type="button" data-action="open" data-id="${w.id}">Подробнее</button></div>`;
    }

    return html`
      <article class="${cls}" data-id="${w.id}" tabindex="0" aria-label="${w.title}">
        <div class="card__media media-bg pal-${palette(w)}">
          ${mediaHTML(w)}
          <div class="badges">${badges}</div>
          ${ribbon}
        </div>
        <div class="card__body">
          ${w.category ? html`<div class="card__cat">${w.category}</div>` : ''}
          <h3 class="card__title">${w.title}</h3>
          ${w.note ? html`<p class="card__note">${w.note}</p>` : ''}
          <div class="card__bottom">
            <div class="card__price-row">${priceHTML(w)}${store ? html`<span class="store">${store}</span>` : ''}</div>
            ${resLine}
            ${actions}
          </div>
        </div>
      </article>`;
  }

  function renderGrid() {
    const grid = $('#wishes');
    const all = activeWishes();
    const list = filteredWishes();
    const filtered = state.f.q || state.f.cat !== 'all' || state.f.price !== 'any' || state.f.free;
    const canMove = state.owner && state.f.sort === 'manual' && !filtered;
    let out;
    if (!all.length) {
      out = state.owner
        ? html`<div class="empty"><div class="empty__icon">🎁</div><h3>Пока ни одного желания</h3><p>Добавьте первое — название, ссылку на магазин и цену. Остальное по желанию.</p><button class="btn btn--primary btn--lg" type="button" data-action="add">${I.plus} Добавить желание</button></div>`
        : html`<div class="empty"><div class="empty__icon">✨</div><h3>Список пока пуст</h3><p>Скоро здесь появятся желания — загляните чуть позже.</p></div>`;
    } else if (!list.length) {
      out = html`<div class="empty"><div class="empty__icon">🔍</div><h3>Ничего не нашлось</h3><p>Попробуйте изменить поиск или фильтры.</p><button class="btn" type="button" data-action="reset-filters">Сбросить фильтры</button></div>`;
    } else {
      out = html`${list.map((w) => cardHTML(w, { canMove }))}${state.owner ? html`<button class="add-card" type="button" data-action="add"><span class="add-card__plus">+</span>Добавить желание</button>` : ''}`;
    }
    grid.classList.toggle('is-static', state.rendered);
    setHTML(grid, out);
    renderStats();
  }

  function renderDone() {
    const el = $('#done');
    const list = doneWishes();
    if (!list.length) { el.hidden = true; setHTML(el, ''); return; }
    el.hidden = false;
    const wasOpen = !!el.querySelector('details[open]');
    setHTML(el, html`
      <details ${wasOpen ? raw('open') : ''}>
        <summary>🎉 Исполненные желания <span class="chip__count">${list.length}</span></summary>
        <ul class="done__list">${list.map((w) => html`
          <li class="done-item">
            <div class="done-item__thumb media-bg pal-${palette(w)}">${mediaHTML(w)}</div>
            <div class="done-item__title">${w.title}</div>
            ${state.owner ? html`<div class="done-item__actions">
              <button class="btn btn--ghost btn--sm btn--icon" type="button" data-action="undone" data-id="${w.id}" aria-label="Вернуть в список" title="Вернуть в список">${I.undo}</button>
              <button class="btn btn--ghost btn--sm btn--icon" type="button" data-action="del" data-id="${w.id}" aria-label="Удалить" title="Удалить">${I.trash}</button>
            </div>` : ''}
          </li>`)}
        </ul>
      </details>`);
  }

  function renderFooter() {
    const l = $('#ownerLink');
    if (l) l.textContent = state.owner ? 'Выйти из режима владельца' : 'Я владелец';
    const y = $('#footYear');
    if (y) y.textContent = String(new Date().getFullYear());
  }

  function renderSkeleton() {
    const one = html`<div class="card skeleton" aria-hidden="true"><div class="card__media"></div><div class="card__body"><div class="sk-line" style="width:40%"></div><div class="sk-line" style="width:85%;height:18px"></div><div class="sk-line" style="width:60%"></div></div></div>`;
    setHTML($('#wishes'), [one, one, one]);
  }

  function renderLoadError() {
    $('#toolbar').hidden = true;
    setHTML($('#wishes'), html`<div class="empty"><div class="empty__icon">😕</div><h3>Не удалось загрузить вишлист</h3><p>Проверьте подключение к интернету и попробуйте ещё раз.</p><button class="btn btn--primary" type="button" data-action="retry-load">Обновить</button></div>`);
  }

  // ===================================================================
  // Modal infrastructure
  // ===================================================================

  const dlg = $('#modal');
  let modal = { actions: null, onSubmit: null, onClose: null };
  let pressedOnBackdrop = false;

  function openModal(content, { cls = '', onOpen, onClose, actions, onSubmit, label, url } = {}) {
    modal = { actions: actions || null, onSubmit: onSubmit || null, onClose: onClose || null };
    // A history entry per open sheet: the phone's Back button / swipe closes it instead of leaving the site.
    const target = url || location.pathname + location.search;
    if (history.state?.wlModal) history.replaceState({ wlModal: true }, '', target);
    else history.pushState({ wlModal: true }, '', target);
    dlg.className = `modal ${cls}`.trim();
    if (label) dlg.setAttribute('aria-label', label); else dlg.removeAttribute('aria-label');
    if (dlg.contains(toasts)) document.body.appendChild(toasts);
    setHTML(dlg, content);
    if (!dlg.open) dlg.showModal();
    parkToasts();
    dlg.querySelector('.modal__scroll')?.scrollTo(0, 0);
    if (onOpen) onOpen(dlg);
  }

  function closeModal() { if (dlg.open) dlg.close(); }

  dlg.addEventListener('close', () => {
    const fn = modal.onClose;
    modal = { actions: null, onSubmit: null, onClose: null };
    if (dlg.contains(toasts)) document.body.appendChild(toasts);
    setHTML(dlg, '');
    // Closed with ✕, Esc or the backdrop: drop our history entry, unless another sheet opened right away.
    if (history.state?.wlModal) setTimeout(() => { if (!dlg.open && history.state?.wlModal) history.back(); }, 0);
    if (fn) fn();
    parkToasts();
  });
  dlg.addEventListener('mousedown', (e) => { pressedOnBackdrop = e.target === dlg; });
  dlg.addEventListener('click', (e) => { if (e.target === dlg && pressedOnBackdrop) closeModal(); pressedOnBackdrop = false; });
  dlg.addEventListener('submit', (e) => {
    const form = e.target;
    if (modal.onSubmit && form instanceof HTMLFormElement) { e.preventDefault(); modal.onSubmit(form, e); }
  });

  const closeBtn = () => html`<button class="btn btn--ghost btn--icon modal__close" type="button" data-action="close" aria-label="Закрыть">${I.x}</button>`;

  function confirmDialog(text, { title = 'Подтвердите', ok = 'Да', cancel = 'Отмена', danger = false } = {}) {
    const d = $('#confirm');
    if (d.contains(toasts)) document.body.appendChild(toasts);
    return new Promise((resolve) => {
      setHTML(d, html`
        <div class="modal__body">
          <h2 class="modal__title" id="confirmTitle" style="margin-bottom:10px">${title}</h2>
          <p style="margin:0;color:var(--text-2)">${text}</p>
        </div>
        <div class="modal__foot">
          <button class="btn btn--ghost" type="button" value="no">${cancel}</button>
          <button class="btn ${danger ? 'btn--danger' : 'btn--primary'}" type="button" value="yes">${ok}</button>
        </div>`);
      let settled = false;
      const finish = (v) => { if (settled) return; settled = true; if (d.open) d.close(); parkToasts(); resolve(v); };
      $$('button', d).forEach((b) => b.addEventListener('click', () => finish(b.value === 'yes')));
      d.oncancel = (e) => { e.preventDefault(); finish(false); };
      d.onclose = () => finish(false);
      d.showModal();
      d.querySelector('button[value="yes"]').focus();
    });
  }

  // ===================================================================
  // Toasts & confetti
  // ===================================================================

  const toasts = $('#toasts');
  function topDialog() {
    const c = $('#confirm');
    if (c.open) return c;
    return dlg.open ? dlg : null;
  }
  // Toasts must live inside the top-most open <dialog>, otherwise the top layer hides them.
  function parkToasts() {
    const host = topDialog() || document.body;
    if (toasts.parentElement !== host) host.appendChild(toasts);
  }

  function toast(msg, type) {
    parkToasts();
    const el = document.createElement('div');
    el.className = `toast${type === 'err' ? ' toast--err' : ''}`;
    el.textContent = msg;
    toasts.appendChild(el);
    setTimeout(() => {
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 220);
    }, type === 'err' ? 6000 : 3200);
  }

  function confetti(origin) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = origin?.getBoundingClientRect ? origin.getBoundingClientRect() : origin && 'left' in origin ? origin : null;
    const x0 = rect && rect.width ? rect.left + rect.width / 2 : innerWidth / 2;
    const y0 = rect && rect.height ? rect.top + Math.min(rect.height / 2, 160) : innerHeight / 3;
    const box = document.createElement('div');
    box.className = 'confetti';
    const colors = ['#e4572e', '#f2bd4f', '#5fcf9f', '#6650c8', '#ff8fb1', '#4aa3ff'];
    for (let i = 0; i < 46; i++) {
      const p = document.createElement('i');
      const ang = Math.random() * Math.PI * 2;
      const dist = 90 + Math.random() * 220;
      p.style.left = `${x0}px`;
      p.style.top = `${y0}px`;
      p.style.background = colors[i % colors.length];
      p.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
      p.style.setProperty('--dy', `${Math.sin(ang) * dist + 180}px`);
      p.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
      p.style.animationDelay = `${Math.random() * 0.12}s`;
      box.appendChild(p);
    }
    (topDialog() || document.body).appendChild(box);
    setTimeout(() => box.remove(), 1800);
  }

  // ===================================================================
  // Wish details & reservations UI
  // ===================================================================

  function reserveBoxHTML(w) {
    if (state.owner) {
      if (!state.spoilers) {
        return html`<p class="privacy-note">🤫 Брони гостей скрыты, чтобы не испортить сюрприз. Показать их можно в настройках.</p>`;
      }
      const r = resRaw(w.id);
      if (!r) return html`<div class="reserve-box"><p class="reserve-box__title">Пока никто не выбрал</p></div>`;
      return html`<div class="reserve-box ${r.group ? 'reserve-box--group' : ''}">
        <p class="reserve-box__title">${r.group ? '🤝 Совместный подарок' : '🎁 Забронировано'}</p>
        <ul class="members">${r.members.map((m) => html`<li class="member">${m.name || 'гость'}</li>`)}</ul>
        ${r.lead.note ? html`<p>${r.lead.note}</p>` : ''}
        <div class="btn-row"><button class="btn btn--danger btn--sm" type="button" data-action="res-clear" data-id="${w.id}">Снять бронь</button></div>
      </div>`;
    }
    if (!resApi.enabled()) {
      return html`<div class="reserve-box"><p class="reserve-box__title">ℹ️ Как не подарить одно и то же</p><p>Договоритесь с другими гостями, кто что дарит.</p></div>`;
    }
    if (state.resState === 'error') {
      return html`<div class="reserve-box"><p class="reserve-box__title">⚠️ Брони не загрузились</p><p>Проверьте интернет и попробуйте ещё раз.</p><div class="btn-row"><button class="btn btn--sm" type="button" data-action="res-retry-detail" data-id="${w.id}">Повторить</button></div></div>`;
    }
    const r = resRaw(w.id);
    const myName = store.get('my-name') || '';
    if (!r) {
      return html`<form class="reserve-box" data-form="reserve" data-id="${w.id}" novalidate>
        <p class="reserve-box__title">🎁 Хотите подарить это?</p>
        <p>Нажмите «Подарю» — желание пометится как занятое, и другие гости его не выберут.</p>
        <div class="field">
          <label for="rName">Ваше имя <span style="font-weight:600;color:var(--muted)">(необязательно)</span></label>
          <input class="input" id="rName" name="name" maxlength="40" autocomplete="nickname" placeholder="Например: Аня" value="${myName}">
          <p class="field__hint">Его увидят только другие гости — не владелец списка.</p>
        </div>
        <label class="check"><input type="checkbox" name="group" ${w.group ? raw('checked') : ''}><span>Хочу скинуться с другими<small>Остальные гости смогут присоединиться к подарку</small></span></label>
        <div class="field" data-group-only ${w.group ? '' : raw('hidden')}>
          <label for="rNote">Как с вами связаться</label>
          <input class="input" id="rNote" name="note" maxlength="200" placeholder="Например: @anya в Telegram">
          <p class="field__hint">Чтобы участники могли договориться, кто сколько вносит.</p>
        </div>
        <button class="btn btn--primary btn--lg btn--block" type="submit">🎁 Подарю</button>
        <p class="privacy-note">🤫 Владелец вишлиста не увидит, кто и что выбрал.</p>
      </form>`;
    }
    if (r.mine) {
      return html`<div class="reserve-box reserve-box--mine">
        <p class="reserve-box__title">💚 ${r.group ? 'Вы участвуете в совместном подарке' : 'Вы дарите этот подарок'}</p>
        ${r.group ? html`<ul class="members">${r.members.map((m) => html`<li class="member">${m.id === r.myId ? `${m.name || 'вы'} (вы)` : m.name || 'гость'}</li>`)}</ul>` : ''}
        ${r.group && r.lead.note ? html`<p>Связь: ${r.lead.note}</p>` : ''}
        <p>${r.group ? 'Другие гости видят, что на подарок скидываются.' : 'Остальные гости видят, что желание уже выбрано.'} Передумали — отмените бронь.</p>
        <div class="btn-row"><button class="btn btn--sm" type="button" data-action="unreserve" data-id="${w.id}">${r.group ? 'Выйти из подарка' : 'Отменить бронь'}</button></div>
      </div>`;
    }
    if (r.group) {
      return html`<form class="reserve-box reserve-box--group" data-form="reserve" data-id="${w.id}" novalidate>
        <p class="reserve-box__title">🤝 На этот подарок скидываются</p>
        <ul class="members">${r.members.map((m) => html`<li class="member">${m.name || 'гость'}</li>`)}</ul>
        ${r.lead.note ? html`<p>Связь: ${r.lead.note}</p>` : ''}
        <div class="field">
          <label for="rName">Ваше имя <span style="font-weight:600;color:var(--muted)">(необязательно)</span></label>
          <input class="input" id="rName" name="name" maxlength="40" autocomplete="nickname" placeholder="Например: Аня" value="${myName}">
        </div>
        <button class="btn btn--primary btn--lg btn--block" type="submit">🤝 Присоединиться</button>
        <p class="privacy-note">🤫 Владелец вишлиста этого не увидит.</p>
      </form>`;
    }
    return html`<div class="reserve-box">
      <p class="reserve-box__title">🎁 Этот подарок уже выбрали</p>
      <p>${r.lead.name ? `Его дарит ${r.lead.name}. ` : ''}Посмотрите другие желания — их ещё много 😊</p>
    </div>`;
  }

  function detailHTML(w) {
    const store = w.url ? storeName(w.url) : '';
    const created = parseDay(w.createdAt);
    return html`
      <button class="btn btn--icon detail__close" type="button" data-action="close" aria-label="Закрыть">${I.x}</button>
      <div class="modal__scroll">
        <div class="detail__media media-bg pal-${palette(w)}">
          ${mediaHTML(w)}
        </div>
        <div class="detail__body">
          <div class="detail__meta">
            ${w.priority === 3 ? html`<span class="badge badge--hot">🔥 Очень хочу</span>` : w.priority === 1 ? html`<span class="badge">Было бы неплохо</span>` : ''}
            ${w.category ? html`<span class="badge">${w.category}</span>` : ''}
            ${w.group ? html`<span class="badge badge--group">🤝 Можно скинуться</span>` : ''}
            ${w.hidden ? html`<span class="badge badge--draft">Черновик</span>` : ''}
            ${w.status === 'done' ? html`<span class="badge badge--done">✓ Исполнено</span>` : ''}
          </div>
          <h2 class="detail__title" id="modalTitle">${w.title}</h2>
          <div class="card__price-row">${priceHTML(w, 'detail__price')}${store ? html`<span class="store">${store}</span>` : ''}</div>
          ${w.note ? html`<p class="detail__note">${w.note}</p>` : ''}
          <div class="detail__actions">
            ${w.url ? html`<a class="btn btn--soft btn--lg" href="${w.url}" target="_blank" rel="noopener noreferrer nofollow">${I.ext} Где купить${store ? ` · ${store}` : ''}</a>` : ''}
            <button class="btn btn--ghost btn--lg" type="button" data-action="share-wish" data-id="${w.id}">${I.link} Ссылка на желание</button>
          </div>
          ${w.status === 'active' ? reserveBoxHTML(w) : ''}
          ${state.owner ? html`<div class="detail__actions">
            <button class="btn btn--primary" type="button" data-action="edit" data-id="${w.id}">${I.edit} Изменить</button>
            ${w.status === 'active'
              ? html`<button class="btn btn--green" type="button" data-action="done" data-id="${w.id}">${I.check} Исполнено</button>`
              : html`<button class="btn btn--soft" type="button" data-action="undone" data-id="${w.id}">${I.undo} Вернуть в список</button>`}
            <button class="btn btn--danger" type="button" data-action="del" data-id="${w.id}">${I.trash} Удалить</button>
          </div>` : ''}
          ${created ? html`<p class="detail__small">Добавлено ${dayMonth(created)} ${created.getFullYear() !== new Date().getFullYear() ? created.getFullYear() : ''}</p>` : ''}
        </div>
      </div>`;
  }

  function openDetail(id, { focus } = {}) {
    const w = findWish(id);
    if (!w || (w.hidden && !state.owner)) return;
    openModal(detailHTML(w), {
      url: `${location.pathname}${location.search}#w=${id}`,
      cls: 'modal--detail',
      label: w.title,
      onOpen(root) {
        const nameInput = root.querySelector('#rName');
        const coarse = matchMedia('(pointer: coarse)').matches;
        if (focus === 'reserve' && nameInput && !coarse) setTimeout(() => nameInput.focus(), 60);
        else root.querySelector('.detail__close')?.focus({ preventScroll: true });
        if (focus === 'reserve' && coarse) setTimeout(() => root.querySelector('.reserve-box')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 120);
        const groupBox = root.querySelector('form[data-form="reserve"] input[name="group"]');
        groupBox?.addEventListener('change', () => {
          const f = root.querySelector('[data-group-only]');
          if (f) f.hidden = !groupBox.checked;
        });
      },
      onSubmit: (form) => submitReserve(form, w.id),
      actions: {
        'res-retry-detail': async () => { await refreshReservations(); renderAll(); openDetail(w.id); },
      },
    });
  }

  async function submitReserve(form, id) {
    const btn = form.querySelector('[type="submit"]');
    const label = btn.innerHTML;
    const name = clip(form.elements.name?.value || '', 40);
    const group = !!form.elements.group?.checked;
    const note = clip(form.elements.note?.value || '', 200);
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Секунду…';
    try {
      store.set('my-name', name || null);
      const result = await reserve(id, { name, group, note });
      renderAll();
      if (result === 'taken') {
        toast('Ой, этот подарок только что выбрал кто-то другой 🙈', 'err');
        openDetail(id);
        return;
      }
      closeModal();
      const card = $(`.card[data-id="${id}"]`);
      card?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      confetti(card);
      toast(result === 'joined' ? 'Вы присоединились к подарку 🤝' : 'Готово! Подарок закреплён за вами 🎁');
    } catch {
      toast('Не получилось забронировать. Проверьте интернет и попробуйте ещё раз.', 'err');
      btn.disabled = false;
      btn.innerHTML = label;
    }
  }

  async function unreserve(id) {
    const myId = state.mine[id];
    if (!myId) return;
    const r = resRaw(id);
    const ok = await confirmDialog(r?.group ? 'Выйти из совместного подарка? Остальные участники останутся.' : 'Отменить бронь? Желание снова станет доступно другим гостям.', { title: r?.group ? 'Выйти из подарка' : 'Отменить бронь', ok: r?.group ? 'Выйти' : 'Отменить бронь', cancel: 'Оставить' });
    if (!ok) return;
    try {
      await resApi.del(`${id}/${myId}`);
      delete state.mine[id];
      store.setJSON('mine', state.mine);
      await refreshReservations();
      renderAll();
      if (dlg.open) openDetail(id);
      toast('Бронь отменена');
    } catch {
      toast('Не получилось отменить бронь. Проверьте интернет.', 'err');
    }
  }

  async function clearReservation(id) {
    const ok = await confirmDialog('Снять бронь с этого желания? Гости, которые его выбрали, увидят, что оно снова свободно.', { title: 'Снять бронь', ok: 'Снять бронь', danger: true });
    if (!ok) return;
    try {
      await resApi.del(id);
      await refreshReservations();
      renderAll();
      if (dlg.open) openDetail(id);
      toast('Бронь снята');
    } catch {
      toast('Не удалось снять бронь', 'err');
    }
  }

  // ===================================================================
  // Share
  // ===================================================================

  const siteUrl = () => new URL('./', location.href).href;
  const wishUrl = (id) => `${siteUrl()}#w=${id}`;

  async function copyText(text, okMsg = 'Скопировано') {
    try {
      await navigator.clipboard.writeText(text);
      toast(okMsg);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      (topDialog() || document.body).appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast(okMsg); } catch { toast('Не удалось скопировать — выделите ссылку вручную', 'err'); }
      ta.remove();
    }
  }

  let qrSvg = '';
  function loadQrLib() {
    if (window.qrcode) return Promise.resolve(window.qrcode);
    return new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = 'assets/vendor/qrcode.js';
      s.onload = () => (window.qrcode ? ok(window.qrcode) : fail(new Error('qr')));
      s.onerror = () => fail(new Error('qr'));
      document.head.appendChild(s);
    });
  }

  function openShare() {
    const url = siteUrl();
    const text = `${state.data.profile.title}${state.data.profile.name ? ` — ${state.data.profile.name}` : ''}: выберите подарок и отметьте его, чтобы подарки не повторялись 🎁`;
    const enc = encodeURIComponent;
    openModal(html`
      <div class="modal__head"><h2 class="modal__title" id="modalTitle">Поделиться вишлистом</h2>${closeBtn()}</div>
      <div class="modal__scroll"><div class="modal__body">
        <p class="modal__lead">Отправьте ссылку друзьям и близким — они выберут подарок и отметят его, чтобы ничего не повторилось.</p>
        ${state.owner && state.dirty ? html`<p class="form-msg form-msg--info" style="margin-bottom:12px">💾 У вас есть несохранённые изменения — гости увидят их только после сохранения.</p>` : ''}
        <div class="share-link">
          <input class="input" id="shareUrl" readonly value="${url}" aria-label="Ссылка на вишлист">
          <button class="btn btn--primary" type="button" data-action="copy" data-text="${url}">${I.copy} Копировать</button>
        </div>
        ${navigator.share ? html`<button class="btn btn--soft btn--block" type="button" data-action="native-share" style="margin-top:10px">${I.share} Другие приложения…</button>` : ''}
        <div class="share-grid">
          <a class="btn btn--soft" href="https://t.me/share/url?url=${enc(url)}&text=${enc(text)}" target="_blank" rel="noopener noreferrer">Telegram</a>
          <a class="btn btn--soft" href="https://wa.me/?text=${enc(`${text}\n${url}`)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
          <a class="btn btn--soft" href="https://vk.com/share.php?url=${enc(url)}" target="_blank" rel="noopener noreferrer">ВКонтакте</a>
        </div>
        <div class="qr-box">
          <div class="qr" id="qr"><span class="spinner" style="color:#999"></span></div>
          <div>
            <p>QR-код можно распечатать на открытке или показать с экрана — камера телефона откроет вишлист.</p>
            <button class="btn btn--soft btn--sm" type="button" data-action="qr-download" disabled>Скачать QR-код</button>
          </div>
        </div>
      </div></div>`, {
      onOpen(root) {
        root.querySelector('#shareUrl')?.addEventListener('focus', (e) => e.target.select());
        loadQrLib().then((qrcode) => {
          const qr = qrcode(0, 'M');
          qr.addData(url);
          qr.make();
          qrSvg = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
          const box = root.querySelector('#qr');
          if (box) {
            box.innerHTML = qrSvg;
            root.querySelector('[data-action="qr-download"]').disabled = false;
          }
        }).catch(() => {
          const box = root.querySelector('#qr');
          if (box) box.textContent = 'QR недоступен';
        });
      },
      actions: {
        'native-share': () => navigator.share({ title: state.data.profile.title, text, url }).catch(() => {}),
        'qr-download': downloadQR,
      },
    });
  }

  function downloadQR() {
    if (!qrSvg) return;
    const img = new Image();
    img.onload = () => {
      const size = 720;
      const pad = 48;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, size, size);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, pad, pad, size - pad * 2, size - pad * 2);
      c.toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'wishlist-qr.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }, 'image/png');
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`;
  }

  // ===================================================================
  // Owner: wishes
  // ===================================================================

  function openEditor(id) {
    const existing = id ? findWish(id) : null;
    const isNew = !existing;
    const w = existing ? { ...existing } : normWish({ title: 'x', priority: 2, emoji: '🎁', currency: '' });
    if (isNew) w.title = '';
    const cats = allCategories();
    const cur = w.currency || state.data.profile.currency;
    let pending = null; // { blob, dataUrl } selected photo, uploaded on save

    const preview = () => {
      const src = pending ? pending.dataUrl : imgSrc(dlg.querySelector('#fImage')?.value || '');
      const emoji = dlg.querySelector('input[name="emoji"]')?.value || '🎁';
      setHTML(dlg.querySelector('#imgPreview'), html`<span aria-hidden="true">${emoji}</span>${src ? html`<img src="${src}" alt="" referrerpolicy="no-referrer" data-fallback>` : ''}`);
    };
    const msg = (text, kind = 'info') => {
      const el = dlg.querySelector('#editorMsg');
      if (!el) return;
      el.hidden = !text;
      el.className = `form-msg form-msg--${kind}`;
      el.textContent = text || '';
    };

    openModal(html`
      <div class="modal__head"><h2 class="modal__title" id="modalTitle">${isNew ? 'Новое желание' : 'Редактировать желание'}</h2>${closeBtn()}</div>
      <form class="modal-form" id="wishForm" novalidate>
        <div class="modal__scroll"><div class="modal__body form">
          <div class="field">
            <label for="fUrl">Ссылка на товар</label>
            <div class="input-group">
              <input class="input" id="fUrl" name="url" type="url" inputmode="url" autocomplete="off" placeholder="https://…" value="${w.url}">
              <button class="btn btn--soft" type="button" data-action="autofill">✨ Заполнить</button>
            </div>
            <p class="field__hint">Вставьте ссылку и нажмите «Заполнить» — попробуем подтянуть название и картинку. Ozon и Wildberries данные обычно не отдают — тогда заполните вручную.</p>
          </div>
          <p class="form-msg" id="editorMsg" hidden></p>
          <div class="field">
            <label for="fTitle">Название *</label>
            <input class="input" id="fTitle" name="title" maxlength="140" required placeholder="Например: беспроводные наушники" value="${w.title}">
          </div>
          <div class="field-row field-row--price">
            <div class="field">
              <label for="fPrice">Цена</label>
              <input class="input" id="fPrice" name="price" inputmode="decimal" autocomplete="off" placeholder="Например: 4990" value="${w.price ?? ''}">
            </div>
            <div class="field">
              <label for="fCur">Валюта</label>
              <select class="select" id="fCur" name="currency">${CURRENCIES.map((c) => html`<option value="${c}" ${c === cur ? raw('selected') : ''}>${c} ${curSymbol(c)}</option>`)}</select>
            </div>
          </div>
          <div class="field">
            <span class="field__label" id="prioLabel">Насколько хочется</span>
            <div class="segmented" role="radiogroup" aria-labelledby="prioLabel">
              ${[1, 2, 3].map((p) => html`<label><input type="radio" name="priority" value="${p}" ${w.priority === p ? raw('checked') : ''}><span>${PRIORITY[p].icon ? `${PRIORITY[p].label} ${PRIORITY[p].icon}` : PRIORITY[p].label}</span></label>`)}
            </div>
          </div>
          <div class="field">
            <label for="fCat">Категория</label>
            <input class="input" id="fCat" name="category" list="catList" maxlength="40" autocomplete="off" placeholder="Например: Гаджеты" value="${w.category}">
            <datalist id="catList">${cats.map((c) => html`<option value="${c}"></option>`)}</datalist>
          </div>
          <div class="field">
            <label for="fNote">Комментарий</label>
            <textarea class="textarea" id="fNote" name="note" maxlength="600" placeholder="Размер, цвет, модель — всё, что поможет выбрать правильно">${w.note}</textarea>
          </div>
          <div class="field">
            <span class="field__label">Картинка</span>
            <div class="image-editor">
              <div class="image-preview media-bg pal-${palette(w)}" id="imgPreview"></div>
              <div class="image-editor__controls">
                <input class="input" id="fImage" name="image" autocomplete="off" placeholder="Ссылка на картинку (https://…)" value="${w.image}">
                <div class="image-editor__btns">
                  <label class="btn btn--soft btn--sm file-btn">📷 Загрузить фото<input type="file" accept="image/*" id="fFile"></label>
                  <button class="btn btn--ghost btn--sm" type="button" data-action="img-clear">Убрать картинку</button>
                </div>
                <p class="field__hint">Без картинки покажем эмодзи:</p>
                <input type="hidden" name="emoji" value="${w.emoji || '🎁'}">
                <div class="emoji-picks">${EMOJIS.map((e) => html`<button class="emoji-pick" type="button" data-action="pick-emoji" data-emoji="${e}" aria-pressed="${(w.emoji || '🎁') === e}" aria-label="Эмодзи ${e}">${e}</button>`)}</div>
              </div>
            </div>
          </div>
          <label class="check"><input type="checkbox" name="group" ${w.group ? raw('checked') : ''}><span>Можно скинуться вместе<small>Для дорогих подарков: гости смогут объединиться</small></span></label>
          <label class="check"><input type="checkbox" name="hidden" ${w.hidden ? raw('checked') : ''}><span>Черновик<small>Не показывать гостям, пока не решу</small></span></label>
        </div></div>
        <div class="modal__foot">
          ${isNew ? '' : html`<button class="btn btn--danger spacer" type="button" data-action="del" data-id="${w.id}">${I.trash} Удалить</button>`}
          <button class="btn btn--ghost" type="button" data-action="close">Отмена</button>
          <button class="btn btn--primary" type="submit">${isNew ? 'Добавить' : 'Готово'}</button>
        </div>
      </form>`, {
      cls: 'modal--wide',
      onOpen(root) {
        preview();
        (isNew ? root.querySelector('#fUrl') : root.querySelector('#fTitle'))?.focus();
        root.querySelector('#fImage').addEventListener('input', () => { pending = null; preview(); });
        root.querySelector('#fFile').addEventListener('change', async (e) => {
          const file = e.target.files && e.target.files[0];
          e.target.value = '';
          if (!file) return;
          if (!getToken()) {
            msg('Чтобы загружать фото, подключите GitHub в «Настройках» (это нужно один раз). Пока можно вставить ссылку на картинку.', 'err');
            return;
          }
          try {
            pending = await prepareImage(file);
            root.querySelector('#fImage').value = '';
            msg('Фото будет загружено при сохранении желания.', 'ok');
            preview();
          } catch (err) {
            msg(err.message || 'Не удалось открыть фото', 'err');
          }
        });
      },
      actions: {
        'pick-emoji': (el) => {
          dlg.querySelector('input[name="emoji"]').value = el.dataset.emoji;
          $$('.emoji-pick', dlg).forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
          preview();
        },
        'img-clear': () => { pending = null; dlg.querySelector('#fImage').value = ''; preview(); },
        autofill: async (btn) => {
          const input = dlg.querySelector('#fUrl');
          let url = input.value.trim();
          if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
          if (!safeUrl(url)) { msg('Сначала вставьте ссылку на товар', 'err'); input.focus(); return; }
          input.value = url;
          btn.disabled = true;
          const label = btn.innerHTML;
          btn.innerHTML = '<span class="spinner"></span>';
          msg('Ищем название и картинку…', 'info');
          try {
            const info = await autofill(url);
            const t = dlg.querySelector('#fTitle');
            const img = dlg.querySelector('#fImage');
            const filled = [];
            if (info.title && !t.value.trim()) { t.value = info.title; filled.push('название'); }
            if (info.image && !img.value.trim() && !pending) { img.value = info.image; filled.push('картинку'); preview(); }
            msg(filled.length ? `Готово: подставили ${filled.join(' и ')}. Проверьте и добавьте цену.` : 'Поля уже заполнены — ничего не меняли.', 'ok');
          } catch {
            msg('Магазин не отдал данные о товаре — заполните название и цену вручную.', 'err');
          } finally {
            btn.disabled = false;
            btn.innerHTML = label;
          }
        },
      },
      onSubmit: async (form) => {
        const fd = new FormData(form);
        const title = clip(String(fd.get('title') || ''), 140);
        if (!title) { msg('Введите название желания', 'err'); form.elements.title.focus(); return; }
        const priceRaw = String(fd.get('price') || '').trim();
        const price = num(priceRaw);
        if (priceRaw && price === null) { msg('Цена должна быть числом, например 4990', 'err'); form.elements.price.focus(); return; }
        let url = String(fd.get('url') || '').trim();
        if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
        if (url && !safeUrl(url)) { msg('Ссылка выглядит неправильно', 'err'); form.elements.url.focus(); return; }
        let image = String(fd.get('image') || '').trim();
        if (image && !safeUrl(image, true)) { msg('Ссылка на картинку должна начинаться с https://', 'err'); form.elements.image.focus(); return; }

        const submit = form.querySelector('[type="submit"]');
        submit.disabled = true;
        if (pending) {
          try {
            submit.innerHTML = '<span class="spinner"></span> Загружаем фото…';
            image = await ghUploadImage(getToken(), pending.blob, `${w.id}-${rid(4)}.jpg`);
          } catch (e) {
            msg(e.message || 'Не удалось загрузить фото', 'err');
            submit.disabled = false;
            submit.textContent = isNew ? 'Добавить' : 'Готово';
            return;
          }
        }
        const next = normWish({
          ...w,
          title,
          url: url ? safeUrl(url) : '',
          price,
          currency: String(fd.get('currency') || ''),
          priority: Number(fd.get('priority') || 2),
          category: String(fd.get('category') || ''),
          note: String(fd.get('note') || ''),
          image,
          emoji: String(fd.get('emoji') || '🎁'),
          group: fd.get('group') === 'on',
          hidden: fd.get('hidden') === 'on',
          demo: false,
        });
        if (next.currency === state.data.profile.currency) next.currency = '';
        if (next.category && !state.data.categories.includes(next.category)) state.data.categories.push(next.category);
        if (isNew) state.data.wishes.unshift(next);
        else state.data.wishes = state.data.wishes.map((x) => (x.id === next.id ? next : x));
        closeModal();
        markDirty();
        toast(isNew ? 'Желание добавлено ✨ Не забудьте сохранить' : 'Изменения внесены. Не забудьте сохранить');
      },
    });
  }

  async function autofill(url) {
    const r = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}`, { cache: 'no-store' });
    const j = await r.json();
    const d = j && j.status === 'success' ? j.data : null;
    if (!d) throw new Error('no data');
    const text = `${d.title || ''} ${d.description || ''}`;
    const blocked = (d.statusCode && d.statusCode >= 400)
      || /проверяем браузер|no connection|access denied|доступ ограничен|just a moment|attention required|captcha|are you a robot|не робот|security check|forbidden|страница не найдена|page not found/i.test(text);
    if (blocked) throw new Error('blocked');
    let title = String(d.title || '').trim();
    const first = title.split(/\s+[|—–]\s+/)[0].trim();
    if (first.length >= 6) title = first;
    title = title
      .replace(/\s+-\s+(купить|цена|цены|отзывы|характеристики|интернет-магазин).*$/i, '')
      .replace(/^купить\s+/i, '')
      .trim();
    return { title: clip(title, 140), image: safeUrl(d.image?.url) };
  }

  async function deleteWish(id) {
    const w = findWish(id);
    if (!w) return;
    const ok = await confirmDialog(`Удалить «${w.title}»? Пока изменения не сохранены, удаление можно отменить в настройках.`, { title: 'Удалить желание', ok: 'Удалить', danger: true });
    if (!ok) return;
    state.data.wishes = state.data.wishes.filter((x) => x.id !== id);
    closeModal();
    markDirty();
    toast('Желание удалено');
  }

  function setDone(id, done, el) {
    const w = findWish(id);
    if (!w) return;
    w.status = done ? 'done' : 'active';
    delete w.demo;
    const card = el?.closest('.card');
    const rect = card && !dlg.contains(card) ? card.getBoundingClientRect() : null;
    closeModal();
    markDirty();
    if (done) confetti(rect);
    toast(done ? 'Ура, желание исполнилось! 🎉' : 'Желание вернулось в список');
  }

  function moveWish(id, dir) {
    const arr = state.data.wishes;
    const i = arr.findIndex((w) => w.id === id);
    if (i < 0) return;
    let j = i + dir;
    while (j >= 0 && j < arr.length && arr[j].status !== 'active') j += dir;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    markDirty();
    requestAnimationFrame(() => $(`.card[data-id="${id}"] [data-action="${dir < 0 ? 'up' : 'down'}"]`)?.focus());
  }

  async function clearDemo() {
    const n = state.data.wishes.filter((w) => w.demo).length;
    const ok = await confirmDialog(`Удалить ${n} ${plural(n, ['пример', 'примера', 'примеров'])}? Ваши собственные желания останутся.`, { title: 'Удалить примеры', ok: 'Удалить', danger: true });
    if (!ok) return;
    state.data.wishes = state.data.wishes.filter((w) => !w.demo);
    markDirty();
    toast('Примеры удалены — добавьте свои желания ✨');
  }

  // ===================================================================
  // Owner: profile
  // ===================================================================

  function hintRow(h = { label: '', value: '' }) {
    return html`<div class="hint-row">
      <input class="input" name="hintLabel" maxlength="40" placeholder="Например: Размер обуви" value="${h.label}" aria-label="Подсказка">
      <input class="input" name="hintValue" maxlength="160" placeholder="Например: 42" value="${h.value}" aria-label="Значение">
      <button class="btn btn--ghost btn--icon" type="button" data-action="hint-del" aria-label="Удалить подсказку">${I.x}</button>
    </div>`;
  }

  function openProfile() {
    const p = state.data.profile;
    const ev = p.event || { title: '', emoji: '🎉', date: '', yearly: true };
    openModal(html`
      <div class="modal__head"><h2 class="modal__title" id="modalTitle">Профиль и праздник</h2>${closeBtn()}</div>
      <form class="modal-form" novalidate>
        <div class="modal__scroll"><div class="modal__body form">
          <div class="field-row">
            <div class="field"><label for="pTitle">Заголовок</label><input class="input" id="pTitle" name="title" maxlength="60" value="${p.title}" placeholder="Мой вишлист"></div>
            <div class="field"><label for="pName">Ваше имя</label><input class="input" id="pName" name="name" maxlength="60" value="${p.name}" placeholder="Например: Аня"></div>
          </div>
          <div class="field">
            <label for="pBio">Пара слов для гостей</label>
            <textarea class="textarea" id="pBio" name="bio" maxlength="600" placeholder="Например: буду рад(а) любому подарку из списка 🙂">${p.bio}</textarea>
          </div>
          <div class="field-row">
            <div class="field"><label for="pAvatar">Аватар — эмодзи или ссылка на фото</label><input class="input" id="pAvatar" name="avatar" maxlength="300" value="${p.avatar}" placeholder="🎁"></div>
            <div class="field"><label for="pCur">Основная валюта</label><select class="select" id="pCur" name="currency">${CURRENCIES.map((c) => html`<option value="${c}" ${c === p.currency ? raw('selected') : ''}>${c} ${curSymbol(c)}</option>`)}</select></div>
          </div>

          <div class="field">
            <span class="field__label">Ближайший праздник</span>
            <div class="field-row">
              <input class="input" name="evTitle" maxlength="40" value="${ev.title}" placeholder="Например: День рождения" aria-label="Название праздника">
              <div class="input-group">
                <input class="input" name="evEmoji" maxlength="8" value="${ev.emoji}" style="max-width:72px;text-align:center" aria-label="Эмодзи праздника">
                <input class="input" type="date" name="evDate" value="${ev.date}" aria-label="Дата праздника">
              </div>
            </div>
            <label class="check" style="margin-top:6px"><input type="checkbox" name="evYearly" ${ev.yearly ? raw('checked') : ''}><span>Повторяется каждый год<small>Счётчик дней сам перейдёт на следующий год</small></span></label>
            <p class="field__hint">Оставьте название и дату пустыми, чтобы скрыть счётчик.</p>
          </div>

          <div class="field">
            <span class="field__label">Подсказки для дарителей</span>
            <p class="field__hint">Размеры, любимые цвета, что точно не нужно дарить.</p>
            <div class="hint-rows" id="hintRows">${p.hints.length ? p.hints.map((h) => hintRow(h)) : hintRow()}</div>
            <div class="btn-row" style="margin-top:4px">
              <button class="btn btn--soft btn--sm" type="button" data-action="hint-add">${I.plus} Добавить</button>
              ${HINT_SUGGESTIONS.map((s) => html`<button class="btn btn--ghost btn--sm" type="button" data-action="hint-quick" data-label="${s}">+ ${s}</button>`)}
            </div>
          </div>

          <div class="field">
            <label for="pCats">Категории — по одной на строку</label>
            <textarea class="textarea" id="pCats" name="cats" placeholder="Гаджеты&#10;Дом&#10;Книги">${state.data.categories.join('\n')}</textarea>
          </div>
        </div></div>
        <div class="modal__foot">
          <button class="btn btn--ghost" type="button" data-action="close">Отмена</button>
          <button class="btn btn--primary" type="submit">Готово</button>
        </div>
      </form>`, {
      cls: 'modal--wide',
      actions: {
        'hint-add': () => {
          dlg.querySelector('#hintRows').insertAdjacentHTML('beforeend', String(hintRow()));
          $$('#hintRows input[name="hintLabel"]', dlg).pop()?.focus();
        },
        'hint-quick': (el) => {
          const rows = dlg.querySelector('#hintRows');
          const empty = $$('.hint-row', rows).find((r) => !r.querySelector('[name="hintLabel"]').value.trim());
          if (!empty) rows.insertAdjacentHTML('beforeend', String(hintRow()));
          const row = empty || $$('.hint-row', rows).pop();
          row.querySelector('[name="hintLabel"]').value = el.dataset.label;
          row.querySelector('[name="hintValue"]').focus();
        },
        'hint-del': (el) => {
          const rows = dlg.querySelector('#hintRows');
          el.closest('.hint-row').remove();
          if (!rows.children.length) rows.insertAdjacentHTML('beforeend', String(hintRow()));
        },
      },
      onSubmit: (form) => {
        const fd = new FormData(form);
        const labels = fd.getAll('hintLabel').map(String);
        const values = fd.getAll('hintValue').map(String);
        const evTitle = String(fd.get('evTitle') || '').trim();
        const evDate = String(fd.get('evDate') || '').trim();
        const next = normalize({
          ...state.data,
          profile: {
            title: fd.get('title'),
            name: fd.get('name'),
            bio: fd.get('bio'),
            avatar: fd.get('avatar'),
            currency: fd.get('currency'),
            event: evDate ? { title: evTitle || 'Праздник', emoji: fd.get('evEmoji'), date: evDate, yearly: fd.get('evYearly') === 'on' } : null,
            hints: labels.map((label, i) => ({ label, value: values[i] })),
          },
          categories: String(fd.get('cats') || '').split(/\n|,/).map((s) => s.trim()).filter(Boolean),
        });
        state.data.profile = next.profile;
        state.data.categories = next.categories;
        closeModal();
        markDirty();
        toast('Профиль обновлён. Не забудьте сохранить');
      },
    });
  }

  // ===================================================================
  // Owner: settings (GitHub, Firebase, surprise mode, data)
  // ===================================================================

  function tokenUrl() {
    const q = new URLSearchParams({
      name: `Вишлист ${REPO.repo}`.slice(0, 40),
      description: `Редактирование вишлиста ${REPO.owner}/${REPO.repo} с сайта`,
      target_name: REPO.owner,
      expires_in: '366',
      contents: 'write',
    });
    return `https://github.com/settings/personal-access-tokens/new?${q}`;
  }

  function openSettings(focus = '', { thenSave = false } = {}) {
    const token = getToken();
    const login = store.get('gh-login') || '';
    const fb = state.data.settings.firebaseUrl;
    openModal(html`
      <div class="modal__head"><h2 class="modal__title" id="modalTitle">Настройки</h2>${closeBtn()}</div>
      <div class="modal__scroll"><div class="modal__body">

        <section class="settings-section" id="set-github">
          <h3><span class="status-dot ${token ? 'status-dot--ok' : 'status-dot--warn'}"></span> Сохранение на GitHub</h3>
          ${token
            ? html`<p>Подключено${login ? html` как <b>@${login}</b>` : ''}. Изменения сохраняются прямо в репозиторий <span class="code">${REPO.owner}/${REPO.repo}</span>, а сайт обновляется сам примерно за минуту.</p>
               <div class="btn-row"><button class="btn btn--sm" type="button" data-action="gh-forget">Отключить на этом устройстве</button></div>`
            : html`<p>Чтобы изменения появлялись на сайте, один раз подключите GitHub — это займёт пару минут.</p>
               <ol class="steps">
                 <li>Откройте <a href="${tokenUrl()}" target="_blank" rel="noopener noreferrer">страницу создания токена</a> (поля уже заполнены).</li>
                 <li>В блоке <b>Repository access</b> выберите <b>Only select repositories</b> → <b>${REPO.repo}</b>.</li>
                 <li>Проверьте, что в <b>Permissions → Contents</b> стоит <b>Read and write</b>, и нажмите <b>Generate token</b>.</li>
                 <li>Скопируйте токен (начинается с <span class="code">github_pat_</span>) и вставьте ниже.</li>
               </ol>
               <form class="input-group" data-form="gh" novalidate>
                 <input class="input" name="token" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…" aria-label="Токен GitHub" required>
                 <button class="btn btn--primary" type="submit">Подключить</button>
               </form>
               <p class="field__hint" style="margin-top:8px">Токен хранится только в этом браузере и даёт доступ только к репозиторию ${REPO.repo}.</p>`}
          <p class="form-msg" id="ghMsg" hidden style="margin-top:10px"></p>
        </section>

        <section class="settings-section" id="set-firebase">
          <h3><span class="status-dot ${fb ? 'status-dot--ok' : 'status-dot--warn'}"></span> Бронирование подарков</h3>
          ${fb ? html`<p>Включено. Гости отмечают «Подарю», а брони хранятся в базе Firebase.</p>` : html`<p>Нужна бесплатная база Firebase, где будут храниться отметки гостей. Настройка — около 3 минут:</p>`}
          <details ${fb ? '' : raw('open')}>
            <summary class="link-btn" style="cursor:pointer;margin-bottom:10px">Инструкция по настройке</summary>
            <ol class="steps">
              <li>Откройте <a href="https://console.firebase.google.com/" target="_blank" rel="noopener noreferrer">console.firebase.google.com</a> и войдите в Google-аккаунт.</li>
              <li><b>Create a project</b> → любое имя (например, wishlist). Google Analytics можно выключить.</li>
              <li>В меню слева: <b>Build → Realtime Database → Create Database</b>, регион — <b>Belgium (europe-west1)</b>, режим — <b>Start in locked mode</b>.</li>
              <li>Вкладка <b>Rules</b>: удалите всё, вставьте правила (кнопка ниже) и нажмите <b>Publish</b>.</li>
              <li>Скопируйте адрес базы со вкладки <b>Data</b> (вида <span class="code">https://….firebasedatabase.app</span>) и вставьте сюда.</li>
            </ol>
            <div class="btn-row" style="margin-bottom:12px"><button class="btn btn--soft btn--sm" type="button" data-action="fb-copy-rules">${I.copy} Скопировать правила</button></div>
          </details>
          <form class="input-group" data-form="fb" novalidate>
            <input class="input" name="fb" type="url" autocomplete="off" spellcheck="false" placeholder="https://….firebasedatabase.app" value="${fb}" aria-label="Адрес базы Firebase">
            <button class="btn btn--primary" type="submit">Проверить</button>
          </form>
          <p class="form-msg" id="fbMsg" hidden style="margin-top:10px"></p>
        </section>

        <section class="settings-section">
          <h3>🤫 Сюрприз</h3>
          <p>Пока вы в режиме владельца, брони гостей скрыты — вы не узнаете, кто и что подарит. Переключатель действует до перезагрузки страницы.</p>
          <label class="switch"><input type="checkbox" id="spoilerSwitch" ${state.spoilers ? raw('checked') : ''}><span class="switch__track"></span>Показывать мне брони гостей</label>
        </section>

        <section class="settings-section">
          <h3>📦 Данные</h3>
          <p>Все желания хранятся в файле <span class="code">${DATA_PATH}</span> вашего репозитория.</p>
          <div class="btn-row">
            <button class="btn btn--soft btn--sm" type="button" data-action="export">Скачать копию (JSON)</button>
            <label class="btn btn--soft btn--sm file-btn">Загрузить из файла<input type="file" accept="application/json,.json" id="importFile"></label>
            ${state.dirty ? html`<button class="btn btn--danger btn--sm" type="button" data-action="discard">Отменить несохранённые изменения</button>` : ''}
          </div>
        </section>

        <section class="settings-section">
          <button class="btn btn--ghost btn--sm" type="button" data-action="owner-exit">Выйти из режима владельца</button>
        </section>
      </div></div>`, {
      cls: 'modal--wide',
      onOpen(root) {
        if (focus) {
          const sec = root.querySelector(`#set-${focus}`);
          sec?.scrollIntoView({ block: 'start' });
          sec?.querySelector('input')?.focus({ preventScroll: true });
        }
        root.querySelector('#spoilerSwitch').addEventListener('change', async (e) => {
          if (e.target.checked) {
            const ok = await confirmDialog('Вы увидите, какие подарки уже выбрали гости. Сюрприз может быть испорчен 🙈', { title: 'Показать брони?', ok: 'Показать', danger: true });
            if (!ok) { e.target.checked = false; return; }
          }
          state.spoilers = e.target.checked;
          await refreshReservations();
          startPolling();
          renderAll();
        });
        root.querySelector('#importFile').addEventListener('change', async (e) => {
          const file = e.target.files && e.target.files[0];
          e.target.value = '';
          if (!file) return;
          try {
            const next = normalize(JSON.parse(await file.text()));
            const ok = await confirmDialog(`В файле ${next.wishes.length} ${plural(next.wishes.length, ['желание', 'желания', 'желаний'])}. Заменить ими текущий вишлист?`, { title: 'Загрузить из файла', ok: 'Заменить', danger: true });
            if (!ok) return;
            state.data = next;
            closeModal();
            markDirty();
            toast('Данные загружены. Не забудьте сохранить');
          } catch {
            toast('Это не похоже на файл вишлиста', 'err');
          }
        });
      },
      onSubmit: async (form) => {
        const kind = form.dataset.form;
        const btn = form.querySelector('[type="submit"]');
        const label = btn.innerHTML;
        const out = dlg.querySelector(kind === 'gh' ? '#ghMsg' : '#fbMsg');
        const say = (text, k) => { out.hidden = false; out.className = `form-msg form-msg--${k}`; out.textContent = text; };
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner"></span>';
        try {
          if (kind === 'gh') {
            const token = form.elements.token.value.trim();
            if (!token) throw new Error('Вставьте токен');
            const who = await ghVerify(token);
            store.set('gh-token', token);
            store.set('gh-login', who || null);
            toast('GitHub подключён ✓');
            if (thenSave) { closeModal(); save(); return; }
            openSettings();
          } else {
            let url = form.elements.fb.value.trim().replace(/\/+$/, '');
            if (!url) {
              state.data.settings.firebaseUrl = '';
              markDirty();
              say('Бронирование выключено. Сохраните изменения.', 'info');
              return;
            }
            if (!/^https?:\/\//.test(url)) url = `https://${url}`;
            await verifyFirebase(url);
            state.data.settings.firebaseUrl = url;
            markDirty();
            say('Работает! Сохраните изменения — после этого гости смогут бронировать подарки.', 'ok');
          }
        } catch (e) {
          say(e.message || 'Не получилось', 'err');
        } finally {
          if (document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = label; }
        }
      },
      actions: {
        'gh-forget': async () => {
          const ok = await confirmDialog('Удалить токен из этого браузера? Сохранять изменения с этого устройства станет нельзя, пока не подключите GitHub снова.', { title: 'Отключить GitHub', ok: 'Отключить', danger: true });
          if (!ok) return;
          store.set('gh-token', null);
          store.set('gh-login', null);
          openSettings();
        },
        'fb-copy-rules': () => copyText(FIREBASE_RULES, 'Правила скопированы — вставьте их во вкладку Rules'),
        export: () => {
          const blob = new Blob([`${JSON.stringify(state.data, null, 2)}\n`], { type: 'application/json' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'wishlist.json';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        },
        discard: async () => {
          const ok = await confirmDialog('Все несохранённые изменения пропадут.', { title: 'Отменить изменения?', ok: 'Отменить изменения', danger: true });
          if (!ok) return;
          store.set('draft', null);
          closeModal();
          boot();
        },
      },
    });
  }

  async function verifyFirebase(url) {
    if (!/^https:\/\/[a-z0-9.-]+\.(firebaseio\.com|firebasedatabase\.app)$/i.test(url) && !(IS_LOCAL && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url))) {
      throw new Error('Адрес должен выглядеть так: https://имя-проекта-default-rtdb.europe-west1.firebasedatabase.app');
    }
    const probe = `_check/chk${rid(8)}`;
    try {
      await resApi.put('_check', probe.split('/')[1], { at: { '.sv': 'timestamp' } }, url);
    } catch (e) {
      if (e.status === 401 || e.status === 403) throw new Error('База не пускает запись. Вставьте правила из инструкции во вкладку Rules и нажмите Publish.');
      if (e.status === 404) throw new Error('База по этому адресу не найдена — проверьте адрес.');
      throw new Error('Не удалось подключиться к базе. Проверьте адрес и интернет.');
    }
    await resApi.del(probe, url).catch(() => {});
    try {
      await resApi.all(url);
    } catch {
      throw new Error('База не даёт читать брони. Проверьте, что правила вставлены полностью.');
    }
  }

  // ===================================================================
  // Owner mode switch
  // ===================================================================

  async function askOwner() {
    const ok = await confirmDialog('В режиме владельца можно добавлять и редактировать желания. Брони гостей будут скрыты, чтобы не испортить сюрприз.', { title: 'Это ваш вишлист?', ok: 'Да, я владелец', cancel: 'Нет, я гость' });
    if (!ok) return;
    state.owner = true;
    state.spoilers = false;
    store.set('owner', '1');
    clearInterval(state.pollTimer);
    state.res = {};
    resetFilters(false);
    await boot();
    toast('Режим владельца включён ✏️');
  }

  async function exitOwner() {
    if (state.dirty) {
      const ok = await confirmDialog('Есть несохранённые изменения. Они останутся черновиком в этом браузере, но гости их не увидят.', { title: 'Выйти из режима владельца?', ok: 'Выйти', cancel: 'Остаться' });
      if (!ok) return;
    }
    state.owner = false;
    state.spoilers = false;
    store.set('owner', null);
    closeModal();
    resetFilters(false);
    await boot();
    toast('Теперь вы видите вишлист как гость');
  }

  function resetFilters(render = true) {
    state.f = { q: '', cat: 'all', price: 'any', free: false, sort: 'manual' };
    const q = $('#q');
    if (q) q.value = '';
    if (render && state.data) { renderToolbar(); renderGrid(); }
  }

  // ===================================================================
  // Theme
  // ===================================================================

  function currentTheme() {
    const t = document.documentElement.getAttribute('data-theme');
    if (t === 'light' || t === 'dark') return t;
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function updateThemeIcon() {
    const b = $('#themeBtn');
    if (!b) return;
    const dark = currentTheme() === 'dark';
    setHTML(b, dark ? I.sun : I.moon);
    b.setAttribute('aria-label', dark ? 'Включить светлую тему' : 'Включить тёмную тему');
    b.title = dark ? 'Светлая тема' : 'Тёмная тема';
  }
  function toggleTheme() {
    const t = currentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('wl-theme', t); } catch { /* ignore */ }
    $$('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', t === 'dark' ? '#14110e' : '#fbf7f2'));
    updateThemeIcon();
  }

  // ===================================================================
  // Events
  // ===================================================================

  const ACTIONS = {
    share: () => openShare(),
    theme: toggleTheme,
    'owner-toggle': () => (state.owner ? exitOwner() : askOwner()),
    'owner-exit': () => exitOwner(),
    'howto-hide': () => { store.set('howto-hidden', '1'); renderHowto(); },
    close: () => closeModal(),
    open: (el) => openDetail(el.dataset.id),
    reserve: (el) => openDetail(el.dataset.id, { focus: 'reserve' }),
    unreserve: (el) => unreserve(el.dataset.id),
    'res-clear': (el) => clearReservation(el.dataset.id),
    'res-retry': async () => { await refreshReservations(); renderAll(); },
    'share-wish': (el) => copyText(wishUrl(el.dataset.id), 'Ссылка на желание скопирована'),
    copy: (el) => copyText(el.dataset.text, 'Ссылка скопирована'),
    cat: (el) => { state.f.cat = el.dataset.cat; renderToolbar(); renderGrid(); },
    'reset-filters': () => resetFilters(),
    'retry-load': () => boot(),
    add: () => openEditor(null),
    edit: (el) => openEditor(el.dataset.id),
    del: (el) => deleteWish(el.dataset.id),
    done: (el) => setDone(el.dataset.id, true, el),
    undone: (el) => setDone(el.dataset.id, false, el),
    up: (el) => moveWish(el.dataset.id, -1),
    down: (el) => moveWish(el.dataset.id, 1),
    profile: () => openProfile(),
    settings: () => openSettings(),
    'settings-firebase': () => openSettings('firebase'),
    save: () => save(),
    'clear-demo': () => clearDemo(),
    'draft-restore': () => {
      const d = state.staleDraft;
      if (!d) return;
      state.data = normalize(d.data);
      state.staleDraft = null;
      markDirty();
      toast('Черновик восстановлен');
    },
    'draft-drop': () => { state.staleDraft = null; store.set('draft', null); renderAll(); },
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (el && !el.disabled) {
      const name = el.dataset.action;
      const fn = (dlg.contains(el) && modal.actions && modal.actions[name]) || ACTIONS[name];
      if (fn) { e.preventDefault(); fn(el, e); return; }
    }
    const card = e.target.closest('.card[data-id]');
    if (card && !e.target.closest('a, button, input, label, select, textarea')) openDetail(card.dataset.id);
  });

  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.card[data-id]')) {
      e.preventDefault();
      openDetail(e.target.dataset.id);
    }
  });

  // Broken image → show the emoji underneath.
  document.addEventListener('error', (e) => {
    const t = e.target;
    if (t && t.tagName === 'IMG' && t.hasAttribute('data-fallback')) t.remove();
  }, true);

  let searchTimer;
  $('#q').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { state.f.q = e.target.value; renderGrid(); }, 120);
  });
  $('#sort').addEventListener('change', (e) => { state.f.sort = e.target.value; renderGrid(); });
  $('#price').addEventListener('change', (e) => { state.f.price = e.target.value; renderGrid(); });
  $('#free').addEventListener('change', (e) => { state.f.free = e.target.checked; renderGrid(); });

  document.addEventListener('visibilitychange', () => { if (!document.hidden) pollNow(); });
  window.addEventListener('beforeunload', (e) => {
    if (state.owner && state.dirty) { e.preventDefault(); e.returnValue = ''; }
  });
  window.addEventListener('hashchange', route);
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', updateThemeIcon);

  function route() {
    if (!state.data) return;
    const h = location.hash;
    if (h === '#owner') {
      history.replaceState(null, '', location.pathname + location.search);
      if (!state.owner) askOwner();
      return;
    }
    const m = h.match(/^#w=([A-Za-z0-9_-]{1,64})$/);
    if (m && findWish(m[1])) {
      // Opened from a shared link: keep a clean page entry underneath, so Back just closes the wish.
      if (!history.state?.wlModal) history.replaceState(null, '', location.pathname + location.search);
      openDetail(m[1]);
    }
  }

  window.addEventListener('popstate', () => {
    if (history.state?.wlModal) return;
    if ($('#confirm').open) $('#confirm').close();
    if (dlg.open) dlg.close();
  });

  // ===================================================================
  // Boot
  // ===================================================================

  async function boot() {
    clearInterval(state.pollTimer);
    state.rendered = false;
    if (!state.data) renderSkeleton();
    try {
      const remote = normalize(await fetchData());
      state.base = remote.updatedAt;
      state.data = remote;
      applyDraft();
    } catch {
      if (!state.data) { renderLoadError(); return; }
    }
    if (showReservations()) {
      const p = refreshReservations();
      const inTime = await Promise.race([p.then(() => true), sleep(2500).then(() => false)]);
      if (!inTime) p.then(() => renderAll());
    } else {
      state.res = {};
      state.resState = resApi.enabled() ? 'hidden' : 'off';
    }
    renderAll();
    startPolling();
  }

  updateThemeIcon();
  boot().then(route);
})();
