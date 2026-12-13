/*!
 * Мой вишлист — персональный вишлист для GitHub Pages.
 * Без сборки и зависимостей.
 *
 * Данные:  data/wishlist.json — редактируются прямо с сайта (режим редактирования → GitHub API).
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
    share: svg('<path d="M8.5 9.5H7a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7.5a2 2 0 0 0-2-2h-1.5"/><path d="M12 2.5v11"/><path d="M8.5 6L12 2.5 15.5 6"/>'),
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
    user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
    undo: svg('<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>'),
    heart: raw('<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 20.6c-.3 0-.6-.1-.8-.3C7.6 17.2 2.5 13.4 2.5 8.7 2.5 5.8 4.8 3.5 7.6 3.5c1.8 0 3.4.9 4.4 2.4 1-1.5 2.6-2.4 4.4-2.4 2.8 0 5.1 2.3 5.1 5.2 0 4.7-5.1 8.5-8.7 11.6-.2.2-.5.3-.8.3z"/></svg>'),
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
  const EMOJIS = ['🎁', '🎧', '📚', '☕', '🎲', '🧣', '⌚', '🎈', '💄', '👟', '🎮', '📷', '🌿', '🍷', '✈️', '🎨', '🧸', '💍', '🖋️', '🧴', '🎟️', '🛋️', '🚲', '🎸', '🧘', '🍫', '🕯️', '💻', '📱', '🏕️', '🪒', '🔪', '💊', '🧪'];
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
    if (JSON.stringify(state.res) !== before) renderGrid();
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
    renderSaveBar();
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
    renderTop();
    renderNotices();
    renderGrid();
    renderDone();
    renderSaveBar();
    state.rendered = true;
  }

  // A photo avatar keeps a 🎁 underneath in case the picture fails to load.
  function avatarHTML(p) {
    const src = safeUrl(p.avatar, true);
    return src
      ? html`<img src="${state.localImages[src] || src}" alt="" referrerpolicy="no-referrer" data-fallback><span>🎁</span>`
      : html`<span>${p.avatar || '🎁'}</span>`;
  }

  function renderTop() {
    const p = state.data.profile;
    document.title = p.name ? `${p.title} · ${p.name}` : p.title;
    $('#title').textContent = p.title;
    $('#navTitle').textContent = p.title;
    const n = activeWishes().length;
    $('#count').textContent = n ? `${n} ${plural(n, ['желание', 'желания', 'желаний'])}` : state.owner ? 'Пока нет желаний' : '';
    const btn = $('#avatarBtn');
    setHTML(btn, html`<span class="avatar">${avatarHTML(p)}</span>${state.owner ? html`<span class="avatar-badge">${I.edit}</span>` : ''}`);
    btn.setAttribute('aria-label', state.owner ? 'Меню редактирования' : 'О вишлисте');
  }

  function noticeHTML(icon, text, actions) {
    return html`<div class="notice"><span class="notice__icon" aria-hidden="true">${icon}</span><span class="notice__text">${text}</span>${actions ? html`<span class="notice__actions">${actions}</span>` : ''}</div>`;
  }

  function renderNotices() {
    const out = [];
    if (state.owner) {
      if (state.staleDraft) {
        const at = new Date(state.staleDraft.at).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
        out.push(noticeHTML('📝', `Есть несохранённый черновик от ${at}`, html`<button class="btn btn--sm" type="button" data-action="draft-restore">Восстановить</button><button class="btn btn--sm btn--ghost" type="button" data-action="draft-drop">Удалить</button>`));
      }
      if (state.data.wishes.some((w) => w.demo)) {
        out.push(noticeHTML('✨', 'Это примеры — замените их своими желаниями', html`<button class="btn btn--sm" type="button" data-action="clear-demo">Удалить примеры</button>`));
      }
    } else if (resApi.enabled() && state.resState === 'error') {
      out.push(noticeHTML('⚠️', 'Не удалось загрузить брони', html`<button class="btn btn--sm" type="button" data-action="res-retry">Повторить</button>`));
    }
    setHTML($('#notices'), out);
  }

  // The owner keeps their own order; guests see free wishes first, chosen ones sink.
  function visibleWishes() {
    const list = activeWishes();
    if (state.owner || !showReservations() || state.resState !== 'ok') return list;
    const rank = (w) => { const r = resRaw(w.id); return !r ? 0 : r.mine || r.group ? 1 : 2; };
    return list.map((w, i) => ({ w, i, r: rank(w) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.w);
  }

  function imgSrc(image) {
    const s = safeUrl(image, true);
    return s ? state.localImages[s] || s : '';
  }

  // The emoji sits after the picture: CSS hides it, and it shows again if a broken picture is removed.
  function mediaHTML(w) {
    const src = imgSrc(w.image);
    return html`${src ? html`<img src="${src}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-fallback>` : ''}<span class="emoji" aria-hidden="true">${w.emoji || '🎁'}</span>`;
  }

  const priceText = (w) => (w.price !== null ? money(w.price, curOf(w)) : '');
  const names = (members) => members.map((m) => m.name || 'гость').join(', ');

  function cardHTML(w) {
    const r = resInfo(w.id);
    const done = w.status === 'done';
    const muted = done || (r && !r.mine && !r.group);
    let tag = '';
    if (done) tag = 'Исполнено';
    else if (r) tag = r.mine ? 'Вы дарите' : r.group ? 'Скидываются' : 'Уже выбрали';
    else if (w.hidden) tag = 'Скрыто';
    else if (w.demo && state.owner) tag = 'Пример';
    const cls = ['card', muted ? 'is-muted' : '', r?.mine ? 'is-mine' : '', w.hidden ? 'is-hidden-wish' : ''].filter(Boolean).join(' ');
    const price = priceText(w);
    const label = [w.title, price, tag.toLowerCase()].filter(Boolean).join(', ');
    return html`
      <article class="${cls}" data-id="${w.id}" tabindex="0" aria-label="${label}">
        <div class="card__media">${mediaHTML(w)}${tag ? html`<span class="tag${r?.mine ? ' tag--mine' : ''}">${tag}</span>` : ''}</div>
        <h3 class="card__title">${w.title}</h3>
        <div class="card__foot"><span class="card__price">${price}</span><span class="card__heart">${I.heart}</span></div>
      </article>`;
  }

  function renderGrid() {
    const grid = $('#wishes');
    const list = visibleWishes();
    let out;
    if (state.owner) {
      out = html`<button class="card card--add" type="button" data-action="add"><span class="card__media">${I.plus}</span><span class="card__title">Добавить</span></button>${list.map((w) => cardHTML(w))}`;
    } else if (!list.length) {
      out = html`<div class="empty"><div class="empty__icon">${I.heart}</div><p>Список пока пуст</p></div>`;
    } else {
      out = list.map((w) => cardHTML(w));
    }
    grid.classList.toggle('is-static', state.rendered);
    setHTML(grid, out);
  }

  // Wishes that came true: only the owner sees them (to bring one back or delete it).
  function renderDone() {
    const el = $('#done');
    const list = state.owner ? doneWishes() : [];
    el.hidden = !list.length;
    setHTML(el, list.length ? html`<h2 class="section-label">Исполнено</h2><div class="grid is-static">${list.map((w) => cardHTML(w))}</div>` : '');
  }

  let saveBarMode = '';
  function renderSaveBar() {
    const mode = !state.owner ? '' : state.saving ? 'saving' : state.dirty ? 'save' : '';
    if (mode === saveBarMode) return; // re-rendering would replay the pop-in animation
    saveBarMode = mode;
    const bar = $('#savebar');
    bar.hidden = !mode;
    document.body.classList.toggle('has-savebar', !!mode);
    setHTML(bar, mode === 'saving'
      ? html`<button class="savebar__btn" type="button" disabled><span class="spinner"></span> Сохраняем…</button>`
      : mode === 'save' ? html`<button class="savebar__btn" type="button" data-action="save">Сохранить изменения</button>` : '');
  }

  function renderSkeleton() {
    const one = html`<div class="card skeleton" aria-hidden="true"><div class="card__media"></div><div class="sk-line" style="width:80%"></div><div class="sk-line" style="width:45%"></div></div>`;
    setHTML($('#wishes'), [one, one, one, one]);
  }

  function renderLoadError() {
    setHTML($('#wishes'), html`<div class="empty"><div class="empty__icon">😕</div><p>Не удалось загрузить список</p><button class="btn btn--primary" type="button" data-action="retry-load">Обновить</button></div>`);
  }

  // ===================================================================
  // Modal infrastructure
  // ===================================================================

  const dlg = $('#modal');
  let modal = { actions: null, onSubmit: null, onClose: null };
  let pressedOnBackdrop = false;

  // Focus a field when a sheet opens, but not on touch screens: there the focus lands during the
  // slide-in, iOS Safari pans the page by the animation offset and the field ends up off-screen.
  const focusOnOpen = (el, opts) => { if (el && !matchMedia('(pointer: coarse)').matches) el.focus(opts); };

  function openModal(content, { cls = '', onOpen, onClose, actions, onSubmit, label, url } = {}) {
    modal = { actions: actions || null, onSubmit: onSubmit || null, onClose: onClose || null };
    // A history entry per open sheet: the phone's Back button / swipe closes it instead of leaving the site.
    const target = url || location.pathname + location.search;
    if (history.state?.wlModal) history.replaceState({ wlModal: true }, '', target);
    else history.pushState({ wlModal: true }, '', target);
    dlg.className = `modal ${cls}`.trim();
    dlg.style.transform = '';
    if (label) dlg.setAttribute('aria-label', label); else dlg.removeAttribute('aria-label');
    if (dlg.contains(toasts)) document.body.appendChild(toasts);
    setHTML(dlg, content);
    dlg.setAttribute('autofocus', ''); // focus the sheet itself, not its first button
    if (!dlg.open) dlg.showModal();
    parkToasts();
    dlg.querySelector('.modal__scroll')?.scrollTo(0, 0);
    if (onOpen) onOpen(dlg);
  }

  function closeModal() { if (dlg.open) dlg.close(); }

  dlg.addEventListener('close', () => {
    // The event is queued: if another sheet opened in the meantime, it must keep its content.
    if (dlg.open) return;
    const fn = modal.onClose;
    modal = { actions: null, onSubmit: null, onClose: null };
    if (dlg.contains(toasts)) document.body.appendChild(toasts);
    setHTML(dlg, '');
    dlg.style.transform = '';
    dlg.classList.remove('is-dragging', 'is-releasing');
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
      d.setAttribute('autofocus', '');
      d.showModal();
      focusOnOpen(d.querySelector('button[value="yes"]'));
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
      if (!state.spoilers) return '';
      const r = resRaw(w.id);
      if (!r) return html`<div class="reserve-box"><p class="reserve-box__title">Пока никто не выбрал</p></div>`;
      return html`<div class="reserve-box ${r.group ? 'reserve-box--group' : ''}">
        <p class="reserve-box__title">${r.group ? '🤝 Совместный подарок' : '🎁 Забронировано'}</p>
        <ul class="members">${r.members.map((m) => html`<li class="member">${m.name || 'гость'}</li>`)}</ul>
        ${r.lead.note ? html`<p>${r.lead.note}</p>` : ''}
        <div class="btn-row"><button class="btn btn--danger btn--sm" type="button" data-action="res-clear" data-id="${w.id}">Снять бронь</button></div>
      </div>`;
    }
    if (!resApi.enabled()) return '';
    if (state.resState === 'error') {
      return html`<div class="reserve-box"><p class="reserve-box__title">Брони не загрузились</p><div class="btn-row"><button class="btn btn--sm" type="button" data-action="res-retry-detail" data-id="${w.id}">Повторить</button></div></div>`;
    }
    const r = resRaw(w.id);
    const nameInput = html`<input class="input" name="name" maxlength="40" autocomplete="nickname" placeholder="Ваше имя (необязательно)" aria-label="Ваше имя" value="${store.get('my-name') || ''}">`;
    if (!r) {
      return html`<form class="reserve-box" data-form="reserve" data-id="${w.id}" novalidate>
        <p class="reserve-box__title">Хотите подарить это?</p>
        <p>Другие гости увидят, что подарок уже выбран. Владелец не узнает, кто это.</p>
        ${nameInput}
        ${w.group ? html`<label class="check"><input type="checkbox" name="group" checked><span>Скинуться вместе с другими<small>Остальные гости смогут присоединиться</small></span></label>
        <div data-group-only><input class="input" name="note" maxlength="200" placeholder="Как с вами связаться, например @anya" aria-label="Как с вами связаться"></div>` : ''}
        <button class="btn btn--primary btn--lg btn--block" type="submit">🎁 Подарю</button>
      </form>`;
    }
    if (r.mine) {
      return html`<div class="reserve-box reserve-box--mine">
        <p class="reserve-box__title">💚 ${r.group ? 'Вы в совместном подарке' : 'Вы дарите этот подарок'}</p>
        ${r.group ? html`<ul class="members">${r.members.map((m) => html`<li class="member">${m.id === r.myId ? `${m.name || 'вы'} (вы)` : m.name || 'гость'}</li>`)}</ul>` : ''}
        ${r.group && r.lead.note ? html`<p>Связь: ${r.lead.note}</p>` : ''}
        <div class="btn-row"><button class="btn btn--sm" type="button" data-action="unreserve" data-id="${w.id}">${r.group ? 'Выйти из подарка' : 'Отменить бронь'}</button></div>
      </div>`;
    }
    if (r.group) {
      return html`<form class="reserve-box reserve-box--group" data-form="reserve" data-id="${w.id}" novalidate>
        <p class="reserve-box__title">🤝 Скидываются: ${names(r.members)}</p>
        ${r.lead.note ? html`<p>Связь: ${r.lead.note}</p>` : ''}
        ${nameInput}
        <button class="btn btn--primary btn--lg btn--block" type="submit">Присоединиться</button>
      </form>`;
    }
    return html`<div class="reserve-box"><p class="reserve-box__title">🎁 Этот подарок уже выбрали</p></div>`;
  }

  function orderRowHTML(w) {
    const act = activeWishes();
    const i = act.findIndex((x) => x.id === w.id);
    return html`<span class="order-row__text">Место в списке: <b>${i + 1} из ${act.length}</b></span>
      <button class="btn btn--icon btn--sm" type="button" data-action="up" data-id="${w.id}" aria-label="Выше" ${i <= 0 ? raw('disabled') : ''}>${I.up}</button>
      <button class="btn btn--icon btn--sm" type="button" data-action="down" data-id="${w.id}" aria-label="Ниже" ${i >= act.length - 1 ? raw('disabled') : ''}>${I.down}</button>`;
  }

  function ownerToolsHTML(w) {
    const done = w.status === 'done';
    return html`<div class="owner-tools">
      <div class="owner-tools__row">
        <button class="btn btn--soft" type="button" data-action="edit" data-id="${w.id}">${I.edit} Изменить</button>
        ${done
          ? html`<button class="btn btn--soft" type="button" data-action="undone" data-id="${w.id}">${I.undo} Вернуть</button>`
          : html`<button class="btn btn--green" type="button" data-action="done" data-id="${w.id}">${I.check} Исполнено</button>`}
      </div>
      ${!done && activeWishes().length > 1 ? html`<div class="order-row">${orderRowHTML(w)}</div>` : ''}
      <button class="btn btn--danger-text btn--block" type="button" data-action="del" data-id="${w.id}">${I.trash} Удалить</button>
    </div>`;
  }

  function detailHTML(w) {
    const store = w.url ? storeName(w.url) : '';
    const done = w.status === 'done';
    const price = priceText(w);
    const chips = [
      w.priority === 3 ? html`<span class="chip chip--hot">🔥 Очень хочу</span>` : '',
      w.group ? html`<span class="chip">🤝 Можно скинуться</span>` : '',
      state.owner && w.hidden ? html`<span class="chip">Скрыто от гостей</span>` : '',
      done ? html`<span class="chip">✓ Исполнено</span>` : '',
    ].filter(Boolean);
    return html`
      <div class="sheet-grabber" aria-hidden="true"></div>
      <button class="btn btn--icon float-close" type="button" data-action="close" aria-label="Закрыть">${I.x}</button>
      <div class="modal__scroll">
        <div class="detail__media">${mediaHTML(w)}</div>
        <div class="detail__body">
          <h2 class="detail__title" id="modalTitle">${w.title}</h2>
          ${price || store ? html`<div class="detail__price-row"><span class="detail__price">${price}</span>${store ? html`<span class="detail__store">${store}</span>` : ''}</div>` : ''}
          ${chips.length ? html`<div class="chips">${chips}</div>` : ''}
          ${w.note ? html`<p class="detail__note">${w.note}</p>` : ''}
          <div class="detail__actions">
            ${w.url ? html`<a class="btn btn--primary btn--lg" href="${w.url}" target="_blank" rel="noopener noreferrer nofollow">Открыть в магазине ${I.ext}</a>` : ''}
            <button class="btn btn--soft btn--lg" type="button" data-action="share-wish" data-id="${w.id}">${I.share} Поделиться</button>
          </div>
          ${done ? '' : reserveBoxHTML(w)}
          ${state.owner ? ownerToolsHTML(w) : ''}
        </div>
      </div>`;
  }

  function openDetail(id) {
    const w = findWish(id);
    if (!w || (w.hidden && !state.owner)) return;
    openModal(detailHTML(w), {
      url: `${location.pathname}${location.search}#w=${id}`,
      cls: 'modal--detail',
      label: w.title,
      onOpen(root) {
        root.querySelector('.float-close')?.focus({ preventScroll: true });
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

  const menuItem = (action, icon, label) => html`<button class="menu-item" type="button" data-action="${action}">${icon}<span>${label}</span></button>`;

  // Tap on the avatar, owner: everything for editing in one place.
  function openOwnerMenu() {
    const p = state.data.profile;
    openModal(html`
      <div class="sheet-grabber" aria-hidden="true"></div>
      <div class="modal__scroll"><div class="menu">
        <div class="menu__head">
          <span class="avatar avatar--md">${avatarHTML(p)}</span>
          <div class="menu__who"><div class="menu__name" id="modalTitle">${p.name || p.title}</div><div class="menu__sub">Режим редактирования</div></div>
          ${closeBtn()}
        </div>
        <div class="menu-list">
          ${menuItem('add', I.plus, 'Добавить желание')}
          ${menuItem('profile', I.user, 'Профиль')}
          ${menuItem('settings', I.gear, 'Настройки')}
          ${menuItem('share', I.share, 'Поделиться ссылкой')}
        </div>
        <div class="menu-list">
          <button class="menu-item menu-item--danger" type="button" data-action="owner-exit">Выйти из режима редактирования</button>
        </div>
      </div></div>`, { cls: 'modal--menu', label: 'Меню' });
  }

  // Tap on the avatar, guest: who this list belongs to, sizes and other hints.
  function openAbout() {
    const p = state.data.profile;
    const ev = nextEvent(p.event);
    const when = !ev ? '' : ev.days === 0 ? 'сегодня 🎉' : ev.days === 1 ? 'завтра' : `через ${ev.days} ${plural(ev.days, ['день', 'дня', 'дней'])}`;
    openModal(html`
      <div class="sheet-grabber" aria-hidden="true"></div>
      <button class="btn btn--icon float-close" type="button" data-action="close" aria-label="Закрыть">${I.x}</button>
      <div class="modal__scroll"><div class="about">
        <span class="avatar avatar--xl">${avatarHTML(p)}</span>
        <h2 class="about__name" id="modalTitle">${p.name || p.title}</h2>
        ${p.bio ? html`<p class="about__bio">${p.bio}</p>` : ''}
        ${ev ? html`<p class="about__event">${p.event.emoji || '🎉'} ${p.event.title} ${when} · ${dayMonth(ev.date)}</p>` : ''}
        ${p.hints.length ? html`<dl class="about__hints">${p.hints.map((h) => html`<div><dt>${h.label}</dt><dd>${h.value}</dd></div>`)}</dl>` : ''}
        <button class="btn btn--primary btn--lg btn--block" type="button" data-action="share">${I.share} Поделиться вишлистом</button>
        <button class="link-btn" type="button" data-action="owner-toggle">Это мой список</button>
      </div></div>`, { cls: 'modal--menu', label: p.name || p.title });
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

  // The phone's own share sheet (Telegram, WhatsApp, Messages…); elsewhere the link is copied.
  async function shareLink(url = siteUrl(), title = state.data?.profile.title || 'Мой вишлист') {
    if (dlg.open && dlg.classList.contains('modal--menu')) closeModal();
    if (state.owner && state.dirty) toast('Гости увидят изменения только после сохранения');
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    copyText(url, 'Ссылка скопирована');
  }

  // ===================================================================
  // Owner: wishes
  // ===================================================================

  function openEditor(id, shared = null) {
    const existing = id ? findWish(id) : null;
    const isNew = !existing;
    const w = existing ? { ...existing } : normWish({ title: 'x', priority: 2, emoji: '🎁', currency: '' });
    if (isNew) w.title = '';
    const cur = w.currency || state.data.profile.currency;
    let pending = null; // { blob, dataUrl } selected photo, uploaded on save

    const preview = () => {
      const src = pending ? pending.dataUrl : imgSrc(dlg.querySelector('#fImage')?.value || '');
      const emoji = dlg.querySelector('input[name="emoji"]')?.value || '🎁';
      setHTML(dlg.querySelector('#imgPreview'), html`${src ? html`<img src="${src}" alt="" referrerpolicy="no-referrer" data-fallback>` : ''}<span class="emoji" aria-hidden="true">${emoji}</span>`);
    };
    const msg = (text, kind = 'info') => {
      const el = dlg.querySelector('#editorMsg');
      if (!el) return;
      el.hidden = !text;
      el.className = `form-msg form-msg--${kind}`;
      el.textContent = text || '';
    };

    let readFor = w.url; // the link that was last read, so paste + change do not read it twice
    const auto = { title: '', price: '', image: '', note: '' }; // what we filled in ourselves: a later paste may replace it
    const FIELDS = { title: '#fTitle', price: '#fPrice', image: '#fImage', note: '#fNote' };
    // A new link came: what we filled in for the previous one (and the user kept as is) no longer applies.
    const clearAuto = () => {
      for (const [key, sel] of Object.entries(FIELDS)) {
        const el = dlg.querySelector(sel);
        if (el && auto[key] && el.value === auto[key]) el.value = '';
        auto[key] = '';
      }
      preview();
    };
    // Fills a field that is empty (or that we filled before); true if the field took the value.
    const put = (key, sel, value) => {
      const el = dlg.querySelector(sel);
      if (!el || !value || (el.value.trim() && el.value !== auto[key])) return false;
      el.value = value;
      auto[key] = value;
      return true;
    };
    // Data from the «В вишлист» shortcut: Safari read the page, so name, price and photo are all there.
    const applyShared = (o) => {
      const info = shortcutWish(o);
      if (info.url) { dlg.querySelector('#fUrl').value = info.url; readFor = info.url; }
      clearAuto();
      const got = [];
      if (put('title', '#fTitle', info.title)) got.push('название');
      if (put('price', '#fPrice', info.price === null ? '' : String(info.price))) {
        got.push('цену');
        if (info.currency) dlg.querySelector('#fCur').value = info.currency;
      }
      if (!pending && put('image', '#fImage', info.image)) { got.push('фото'); preview(); }
      put('note', '#fNote', info.note);
      const title = dlg.querySelector('#fTitle');
      const list = got.length > 1 ? `${got.slice(0, -1).join(', ')} и ${got[got.length - 1]}` : got[0];
      if (got.length) msg(`Подставили ${list}.${info.price === null ? ' Цену впишите сами.' : ''}`, 'ok');
      else msg(title.value.trim() ? 'Ссылку сохранили.' : 'Ссылку сохранили — впишите название и цену.', 'ok');
      if (!title.value.trim()) title.focus();
    };
    const fillFromLink = async (manual = false) => {
      const input = dlg.querySelector('#fUrl');
      const btn = dlg.querySelector('[data-action="autofill"]');
      if (!input || !btn) return;
      const raw = input.value.trim();
      if (!raw) { if (manual) { msg('Сначала вставьте ссылку на товар', 'err'); input.focus(); } return; }
      if (!manual && raw === readFor) return;
      readFor = raw;
      const fromSafari = readShortcut(raw);
      if (fromSafari === false) { msg('Не получилось прочитать данные из Safari — запустите команду ещё раз', 'err'); return; }
      if (fromSafari) { applyShared(fromSafari); return; }
      btn.disabled = true;
      const label = btn.innerHTML;
      btn.innerHTML = '<span class="spinner"></span>';
      msg('Смотрим, что за товар…', 'info');
      let info = null;
      try { info = await readLink(raw); } finally { btn.disabled = false; btn.innerHTML = label; }
      if (!dlg.contains(input)) return; // the editor was closed meanwhile
      if (!info) { msg('Не нашли ссылку — проверьте, что вставилось', 'err'); return; }
      input.value = info.url;
      readFor = info.url;
      const t = dlg.querySelector('#fTitle');
      clearAuto();
      const got = [];
      if (put('title', '#fTitle', info.title)) got.push('название');
      if (!pending && put('image', '#fImage', info.image)) { got.push('фото'); preview(); }
      const store = storeName(info.url) || 'Магазин';
      const closed = CLOSED_SHOPS.test(hostOf(info.url));
      const rest = closed ? `Фото и цену ${store} не отдаёт: добавьте сами.` : 'Добавьте цену.';
      if (got.length && info.titleFrom === 'page') msg(`Готово: подставили ${got.join(' и ')}. Проверьте и добавьте цену.`, 'ok');
      else if (got.includes('название')) msg(`${info.titleFrom === 'link' ? 'Название взяли из ссылки — поправьте, если нужно.' : 'Подставили название.'} ${rest}`, 'ok');
      else if (got.length) msg(`Подставили ${got.join(' и ')}. Добавьте цену.`, 'ok');
      else if (t.value.trim()) msg('Ссылку сохранили.', 'ok');
      else msg(`${store} не отдаёт данные о товаре — впишите название и цену.`, closed ? 'info' : 'err');
      if (!t.value.trim()) t.focus();
    };

    openModal(html`
      <div class="modal__head"><h2 class="modal__title" id="modalTitle">${isNew ? 'Новое желание' : 'Редактировать желание'}</h2>${closeBtn()}</div>
      <form class="modal-form" id="wishForm" novalidate>
        <div class="modal__scroll"><div class="modal__body form">
          <div class="field">
            <label for="fUrl">Ссылка на товар</label>
            <div class="input-group">
              <input class="input" id="fUrl" name="url" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Ozon, Wildberries, Маркет…" value="${w.url}">
              <button class="btn btn--soft" type="button" data-action="autofill">✨ Заполнить</button>
            </div>
            <p class="field__hint">Вставьте ссылку из магазина — заполним всё, что получится.</p>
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
            <label for="fNote">Комментарий</label>
            <textarea class="textarea" id="fNote" name="note" maxlength="600" placeholder="Размер, цвет, модель — всё, что поможет выбрать правильно">${w.note}</textarea>
          </div>
          <div class="field">
            <span class="field__label">Картинка</span>
            <div class="image-editor">
              <div class="image-preview" id="imgPreview"></div>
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
          <label class="check"><input type="checkbox" name="hidden" ${w.hidden ? raw('checked') : ''}><span>Скрыть от гостей<small>Пока не решу — вижу только я</small></span></label>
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
        focusOnOpen(isNew ? root.querySelector('#fUrl') : root.querySelector('#fTitle'));
        const urlInput = root.querySelector('#fUrl');
        urlInput.addEventListener('paste', () => setTimeout(() => fillFromLink(), 0));
        urlInput.addEventListener('change', () => fillFromLink());
        if (shared) applyShared(shared);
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
        autofill: () => fillFromLink(true),
      },
      onSubmit: async (form) => {
        const fd = new FormData(form);
        const title = clip(String(fd.get('title') || ''), 140);
        if (!title) { msg('Введите название желания', 'err'); form.elements.title.focus(); return; }
        const priceRaw = String(fd.get('price') || '').trim();
        const price = num(priceRaw);
        if (priceRaw && price === null) { msg('Цена должна быть числом, например 4990', 'err'); form.elements.price.focus(); return; }
        let url = String(fd.get('url') || '').trim();
        if (url) {
          const found = extractLink(url).url;
          if (!found) { msg('Ссылка выглядит неправильно', 'err'); form.elements.url.focus(); return; }
          url = cleanShopUrl(found);
        }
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
          note: String(fd.get('note') || ''),
          image,
          emoji: String(fd.get('emoji') || '🎁'),
          group: fd.get('group') === 'on',
          hidden: fd.get('hidden') === 'on',
          demo: false,
        });
        if (next.currency === state.data.profile.currency) next.currency = '';
        if (isNew) state.data.wishes.unshift(next);
        else state.data.wishes = state.data.wishes.map((x) => (x.id === next.id ? next : x));
        closeModal();
        markDirty();
        toast(isNew ? 'Желание добавлено ✨' : 'Изменения внесены');
      },
    });
  }

  // ===================================================================
  // Shop links: tidy the link and take what it tells about the product
  // ===================================================================

  // Ozon, Wildberries and Яндекс Маркет answer automated requests with a captcha,
  // so their pages cannot be read from here: what we know comes from the link itself.
  const CLOSED_SHOPS = /(^|\.)(ozon\.|wildberries\.|wb\.ru$)|(^|\.)market\.yandex\./;
  const TRACKING_PARAM = /^(utm_\w+|yclid|ysclid|gclid|fbclid|_openstat|erid|clid|from|share\w*|ref|referrer|spm|scm|aff_\w+|_bta_\w+)$/i;
  const BLOCKED_TEXT = /проверяем браузер|no connection|access denied|доступ ограничен|just a moment|attention required|captcha|are you a robot|не робот|security check|forbidden|страница не найдена|page not found/i;

  const hostOf = (u) => { try { return new URL(u).hostname.replace(/^(www|m)\./, ''); } catch { return ''; } };

  // Finds the link in what was pasted: a bare link or a whole message from «Поделиться».
  function extractLink(text) {
    const s = String(text || '').trim();
    const m = s.match(/https?:\/\/[^\s<>"«»]+/i) || s.match(/(?:^|\s)((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\/[^\s<>"«»]*)/i);
    if (!m) return { url: !/\s/.test(s) && /\.[a-z]{2,}$/i.test(s) ? safeUrl(`https://${s}`) : '', text: '' };
    const link = (m[1] || m[0]).replace(/[),.;!?»]+$/, '');
    const rest = s.replace(m[0], ' ').replace(/\s+/g, ' ').trim();
    return { url: safeUrl(/^https?:\/\//i.test(link) ? link : `https://${link}`), text: rest };
  }

  // A product name from the words around a shared link («Посмотрите, что я нашёл: … https://…»).
  function textTitle(text) {
    const t = String(text || '')
      .replace(/^[^:]{0,40}(посмотри|смотри|глянь|зацени|нашёл|нашел|нашла)[^:]{0,40}:\s*/i, '')
      .replace(/\s*[—–-]\s*(купить|по выгодной|в интернет-магазине|на ozon|на wildberries|на яндекс).*$/i, '')
      .replace(/^[\s«"—–:-]+|[\s»"—–:,-]+$/g, '')
      .trim();
    return (t.match(/[a-zа-яё]/gi) || []).length >= 4 && !/^(купить|ссылка|смотри|вот|товар|подарок)$/i.test(t) ? clip(t, 140) : '';
  }

  // Drops tracking parameters so the saved link is short and opens the product directly.
  function cleanShopUrl(url) {
    let u;
    try { u = new URL(url); } catch { return url; }
    const host = u.hostname.replace(/^(www|m)\./, '');
    const keepOnly = (names) => [...u.searchParams.keys()].forEach((k) => { if (!names.includes(k)) u.searchParams.delete(k); });
    if (/(^|\.)(ozon\.|aliexpress\.)/.test(host)) keepOnly([]);
    else if (/(^|\.)(wildberries\.|wb\.ru$)/.test(host)) keepOnly(['size']);
    else if (/(^|\.)market\.yandex\./.test(host)) keepOnly(['sku']);
    else [...u.searchParams.keys()].forEach((k) => { if (TRACKING_PARAM.test(k)) u.searchParams.delete(k); });
    if (CLOSED_SHOPS.test(host)) u.hash = '';
    return u.href;
  }

  // Ozon, Маркет and a few others put the product name, transliterated, into the address.
  const SLUG_RULES = [
    [/(^|\.)ozon\./, /^\/product\/([a-z0-9-]+?)-\d{5,}\/?$/],
    [/(^|\.)market\.yandex\./, /^\/(?:card\/|product--)([a-z0-9-]+)\/\d+/],
    [/(^|\.)megamarket\./, /^\/catalog\/details\/([a-z0-9-]+?)-\d{6,}\/?$/],
    [/(^|\.)mvideo\./, /^\/products\/([a-z0-9-]+?)-\d{6,}\/?$/],
    [/(^|\.)citilink\./, /^\/product\/([a-z0-9-]+?)-\d{5,}\/?$/],
    [/(^|\.)dns-shop\./, /^\/product\/[0-9a-f]{8,}\/([a-z0-9-]+)\/?$/],
  ];

  function slugTitle(url) {
    let u;
    try { u = new URL(url); } catch { return ''; }
    const host = u.hostname.replace(/^(www|m)\./, '');
    const rule = SLUG_RULES.find(([h]) => h.test(host));
    const m = rule && u.pathname.toLowerCase().match(rule[1]);
    return m ? clip(translitTitle(m[1]), 140) : '';
  }

  const LATIN_CASE = {
    iphone: 'iPhone', ipad: 'iPad', airpods: 'AirPods', macbook: 'MacBook', imac: 'iMac', playstation: 'PlayStation', xbox: 'Xbox',
    oneplus: 'OnePlus', gopro: 'GoPro', jbl: 'JBL', hp: 'HP', msi: 'MSI', dji: 'DJI', lg: 'LG', lego: 'LEGO', ikea: 'IKEA', asus: 'ASUS',
    se: 'SE', hyperx: 'HyperX', tws: 'TWS', usb: 'USB', led: 'LED', wifi: 'Wi-Fi', ssd: 'SSD', nfc: 'NFC', anc: 'ANC',
  };
  const LATIN_WORDS = new Set(('apple watch pro max plus ultra mini air lite samsung galaxy xiaomi redmi poco huawei honor realme google pixel '
    + 'sony nintendo switch dyson philips braun bosch siemens tefal rowenta moulinex krups nespresso delonghi kitfort polaris redmond vitek '
    + 'scarlett kenwood smeg marshall bose sennheiser logitech razer acer lenovo dell canon nikon fujifilm instax kindle garmin amazfit '
    + 'nike adidas puma reebok asics converse vans clinique lancome dior chanel guerlain shiseido cerave vichy bioderma stanley thermos '
    + 'zwilling fiskars tescoma yandex').split(' '));
  const UNITS = { gb: 'ГБ', tb: 'ТБ', mb: 'МБ', ml: 'мл', l: 'л', kg: 'кг', g: 'г', mm: 'мм', sm: 'см', vt: 'Вт', w: 'Вт', mach: 'мАч', mah: 'мАч', sht: 'шт' };
  const CYR_PAIRS = [['shch', 'щ'], ['sch', 'щ'], ['tsk', 'тск'], ['zh', 'ж'], ['kh', 'х'], ['ts', 'ц'], ['ch', 'ч'], ['sh', 'ш'], ['yu', 'ю'], ['ya', 'я'], ['ye', 'е'], ['yo', 'йо']];
  const CYR = { a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', e: 'е', z: 'з', i: 'и', j: 'й', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', t: 'т', u: 'у', f: 'ф', h: 'х', c: 'к', w: 'в', x: 'кс', q: 'к' };

  function cyr(w) {
    let out = '';
    for (let i = 0; i < w.length;) {
      const pair = CYR_PAIRS.find(([lat]) => w.startsWith(lat, i));
      if (pair) { out += pair[1]; i += pair[0].length; continue; }
      out += w[i] === 'y' ? (!out || 'аеёиоуыэюя'.includes(out.at(-1)) ? 'й' : 'ы') : (CYR[w[i]] ?? w[i]);
      i += 1;
    }
    return w[0] === 'e' && !/^e(da|zhedn|mkost|sli|zh)/.test(w) ? `э${out.slice(1)}` : out;
  }

  function translitTitle(slug) {
    const words = slug.split('-').filter(Boolean);
    const out = words.map((w, i) => {
      if (LATIN_CASE[w]) return LATIN_CASE[w];
      if (LATIN_WORDS.has(w)) return w === 'yandex' ? 'Яндекс' : w[0].toUpperCase() + w.slice(1);
      const withUnit = w.match(/^(\d+)([a-z]+)$/);
      if (withUnit && UNITS[withUnit[2]]) return `${withUnit[1]} ${UNITS[withUnit[2]]}`;
      if (/\d/.test(w)) return w.toUpperCase();
      if (UNITS[w] && /^\d+$/.test(words[i - 1] || '')) return UNITS[w];
      return cyr(w);
    }).join(' ');
    return out ? out[0].toUpperCase() + out.slice(1) : '';
  }

  // Яндекс Маркет shows the preview service a captcha whose address carries the product link (base64 in retpath).
  function yandexRetpath(u) {
    const m = /^https:\/\/market\.yandex\.[a-z]+\/showcaptcha\?.*?[?&]retpath=([^&]+)/.exec(u || '');
    if (!m) return '';
    try {
      let b = decodeURIComponent(m[1]).replace(/_[0-9a-f]{32}$/, '').replace(/-/g, '+').replace(/_/g, '/');
      b += '='.repeat((4 - (b.length % 4)) % 4);
      const back = new TextDecoder().decode(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)));
      return /^https:\/\/market\.yandex\.[a-z]+\//.test(back) ? safeUrl(back) : '';
    } catch {
      return '';
    }
  }

  function pageTitle(raw) {
    let title = String(raw || '').trim();
    const first = title.split(/\s+[|—–]\s+/)[0].trim();
    if (first.length >= 6) title = first;
    return clip(title
      .replace(/\s+-\s+(купить|цена|цены|отзывы|характеристики|интернет-магазин).*$/i, '')
      .replace(/^купить\s+/i, '')
      .trim(), 140);
  }

  // The open web: ask the link-preview service for the page title and picture.
  async function previewLink(url) {
    const r = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}`, { cache: 'no-store' });
    const j = await r.json();
    const d = j && j.status === 'success' ? j.data : null;
    if (!d) throw new Error('no data');
    const finalUrl = String(d.url || '');
    const back = yandexRetpath(finalUrl);
    if (back) return { url: back, title: '', image: '' };
    const blocked = (d.statusCode && d.statusCode >= 400) || /showcaptcha|captcha|challenge/i.test(finalUrl) || BLOCKED_TEXT.test(`${d.title || ''} ${d.description || ''}`);
    if (blocked) throw new Error('blocked');
    return { url: safeUrl(finalUrl), title: pageTitle(d.title), image: safeUrl(d.image?.url) };
  }

  // Everything we can learn from a pasted link: { url, title, image, titleFrom: 'text' | 'link' | 'page' | '' }.
  async function readLink(pasted) {
    const { url: found, text } = extractLink(pasted);
    if (!found) return null;
    let url = cleanShopUrl(found);
    let title = textTitle(text);
    let titleFrom = title ? 'text' : '';
    if (!title && (title = slugTitle(url))) titleFrom = 'link';
    let image = '';
    const host = hostOf(url);
    const shortYandex = /(^|\.)market\.yandex\./.test(host) && /^\/cc\//.test(new URL(url).pathname);
    if (!CLOSED_SHOPS.test(host) || shortYandex) {
      try {
        const info = await previewLink(url);
        if (shortYandex && info.url) {
          url = cleanShopUrl(info.url);
          if (!title && (title = slugTitle(url))) titleFrom = 'link';
        } else {
          if (info.title && titleFrom !== 'text') { title = info.title; titleFrom = 'page'; }
          image = info.image;
        }
      } catch { /* the page could not be read: keep what the link gave */ }
    }
    return { url, title, image, titleFrom };
  }

  // ===================================================================
  // «В вишлист»: a shortcut for Safari on iPhone
  // ===================================================================
  // Ozon, Wildberries and Маркет show a product only to a real browser. The shortcut runs
  // shortcutSource() on the product page open in Safari («Выполнить код JavaScript на
  // веб-странице») and copies the link it returns. Pasted into a new wish (or opened),
  // that link fills in the name, price and photo. The code is copied as text, so it must
  // stay self-contained and work on any shop.
  /* shortcut:start */
  function shortcutSource(app) {
    var o = { v: 1, u: location.href, d: document.title };
    try {
      var one = function (x) { return Array.isArray(x) ? x[0] : x; };
      var txt = function (x) { return x === undefined || x === null || typeof x === 'object' ? '' : String(x).replace(/\s+/g, ' ').trim().slice(0, 400); };
      var meta = function (k) {
        var e = document.querySelector('meta[property="' + k + '"],meta[name="' + k + '"],meta[itemprop="' + k + '"]');
        return e ? txt(e.getAttribute('content')) : '';
      };
      var abs = function (s) { try { return s ? new URL(s, location.href).href : ''; } catch (e) { return ''; } };
      var product = null;
      var scan = function (x) {
        if (product || !x || typeof x !== 'object') return;
        if (Array.isArray(x)) { x.forEach(scan); return; }
        var t = [].concat(x['@type'] || []);
        if (t.indexOf('Product') >= 0 || t.indexOf('ProductGroup') >= 0) { product = x; return; }
        scan(x['@graph']);
        scan(x.mainEntity);
      };
      document.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) {
        try { scan(JSON.parse(s.textContent)); } catch (e) { /* not JSON */ }
      });
      if (product) {
        var img = one(product.image);
        var offer = one(product.offers) || (product.hasVariant && one(one(product.hasVariant).offers));
        if (offer && !offer.price && !offer.lowPrice && offer.offers) offer = one(offer.offers);
        var spec = offer && one(offer.priceSpecification);
        o.n = txt(product.name);
        o.j = abs(txt(img && typeof img === 'object' ? img.contentUrl || img.url : img));
        o.p = offer ? txt(offer.price || offer.lowPrice || (spec && spec.price)) : '';
        o.c = offer ? txt(offer.priceCurrency || (spec && spec.priceCurrency)) : '';
      }
      o.t = meta('og:title') || meta('twitter:title');
      o.i = abs(meta('og:image') || meta('og:image:url') || meta('twitter:image'));
      if (!o.p) o.p = meta('product:price:amount') || meta('og:price:amount') || meta('price');
      if (!o.p) {
        var pe = document.querySelector('[itemprop="price"]');
        if (pe) o.p = txt(pe.getAttribute('content') || pe.textContent).slice(0, 40);
      }
      if (!o.c) o.c = meta('product:price:currency') || meta('og:price:currency') || meta('priceCurrency');
      var fe = document.querySelector('[class*="inalPrice"],[class*="inal-price"]');
      if (fe) o.f = txt(fe.textContent).slice(0, 40);
      if (o.t === o.n) delete o.t;
      if (o.i) delete o.j;
      if (o.n && o.p) delete o.d;
    } catch (e) { /* send at least the link */ }
    completion(app + '#add=' + encodeURIComponent(JSON.stringify(o)));
  }
  /* shortcut:end */

  const appUrl = () => location.origin + location.pathname.replace(/[^/]*$/, '');
  const shortcutCode = () => `(${shortcutSource})(${JSON.stringify(appUrl())});`;

  // The data in a link from the shortcut: an object, false if the link is cut off, null if it is not one.
  function readShortcut(text) {
    const m = String(text || '').match(/#add=([^\s#]+)/);
    if (!m) return null;
    try {
      const o = JSON.parse(decodeURIComponent(m[1]));
      return o && typeof o === 'object' && typeof o.u === 'string' ? o : false;
    } catch {
      return false;
    }
  }

  // What the shortcut found on the page, tidied for the editor.
  function shortcutWish(o) {
    const s = (v, n = 400) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').replace(/\s+/g, ' ').trim().slice(0, n);
    const url = safeUrl(cleanShopUrl(s(o.u, 4000)));
    const wb = /(^|\.)(wildberries\.|wb\.ru$)/.test(hostOf(url));
    // A shop's own page title, e.g. «Магний цитрат Dr. Zubareva 158906715 купить за 817 ₽ в интернет-магазине Wildberries»
    const page = s(o.d);
    const pageName = pageTitle(page.replace(/\s+\d{6,}(?=\s+купить(\s|$))/i, '').replace(/\s+купить(\s.*)?$/i, ''));
    let title = s(o.n) || (wb && pageName) || pageTitle(s(o.t)) || pageName;
    let note = '';
    // Marketplace names list the features after the first comma: keep the name short and the rest as a note.
    const comma = title.indexOf(', ');
    if (title.length > 60 && comma >= 12) {
      note = title.slice(comma + 2);
      note = `${note.charAt(0).toUpperCase()}${note.slice(1)}${/[.!?]$/.test(note) ? '' : '.'}`;
      title = title.slice(0, comma);
    }
    const amount = (v) => {
      const m = s(v, 80).replace(/\s/g, '').match(/\d+(?:[.,]\d{1,2})?/);
      const n = m ? Number(m[0].replace(',', '.')) : 0;
      return n > 0 ? Math.round(n * 100) / 100 : null;
    };
    let price = amount(o.p);
    let currency = s(o.c, 8).toUpperCase().replace(/^RUR$/, 'RUB');
    if (price === null) {
      const m = page.match(/за\s+(\d[\d\s]*(?:[.,]\d{1,2})?)\s*(₽|руб)/i);
      if (m) { price = amount(m[1]); currency = 'RUB'; }
    }
    if (price === null && wb && /₽/.test(s(o.f))) { price = amount(o.f); currency = 'RUB'; }
    const pic = (v) => safeUrl(s(v, 2000).replace(/^http:\/\//i, 'https://'));
    // Маркет links the original upload (1500×2000 and more): a phone-sized copy is plenty.
    const image = (pic(o.i) || pic(o.j)).replace(/^(https:\/\/avatars\.mds\.yandex\.net\/get-mpic\/\d+\/[\w-]+)\/orig$/, '$1/600x800');
    return { url, title: clip(title, 140), note: clip(note, 600), price, currency: CURRENCIES.includes(currency) ? currency : '', image };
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
    // The arrows live in the open wish card: refresh "place N of M" without re-opening it.
    const row = dlg.open && dlg.querySelector('.order-row');
    if (row) {
      setHTML(row, orderRowHTML(findWish(id)));
      const same = row.querySelector(`[data-action="${dir < 0 ? 'up' : 'down'}"]`);
      (same && !same.disabled ? same : row.querySelector('button:not([disabled])'))?.focus();
    }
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
      <div class="modal__head"><h2 class="modal__title" id="modalTitle">Профиль</h2>${closeBtn()}</div>
      <form class="modal-form" novalidate>
        <div class="modal__scroll"><div class="modal__body form">
          <div class="field-row">
            <div class="field"><label for="pTitle">Заголовок</label><input class="input" id="pTitle" name="title" maxlength="60" value="${p.title}" placeholder="Мой вишлист"></div>
            <div class="field"><label for="pName">Ваше имя</label><input class="input" id="pName" name="name" maxlength="60" value="${p.name}" placeholder="Например: Аня"></div>
          </div>
          <div class="field">
            <label for="pBio">Пара слов для гостей</label>
            <textarea class="textarea" id="pBio" name="bio" maxlength="600" placeholder="Например: буду рад(а) любому подарку из списка 🙂">${p.bio}</textarea>
            <p class="field__hint">Имя, эти слова, праздник и подсказки гости увидят, если нажмут на аватар.</p>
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
        });
        state.data.profile = next.profile;
        closeModal();
        markDirty();
        toast('Профиль обновлён');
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

        <section class="settings-section" id="set-shortcut">
          <h3>🛍 Из Safari в вишлист</h3>
          <p>Быстрая команда «В вишлист» берёт название, цену и фото прямо со страницы товара — даже с Ozon, Wildberries и Маркета. В Safari нажмите «Поделиться» → «В вишлист», потом здесь «+» и вставьте в поле ссылки.</p>
          <details>
            <summary class="link-btn" style="cursor:pointer;margin-bottom:10px">Как собрать команду на iPhone</summary>
            <ol class="steps">
              <li>Скопируйте код кнопкой ниже.</li>
              <li>В приложении «Быстрые команды» нажмите <b>+</b>, затем <b>ⓘ</b> внизу: включите <b>«На странице экспорта»</b> и в строке «Получить» оставьте только <b>«Веб-страницы Safari»</b>.</li>
              <li>Добавьте действие <b>«Выполнить код JavaScript на веб-странице»</b> и вставьте код вместо примера. Если в действии написано «Веб-страница», нажмите на это слово и выберите <b>«Входные данные быстрой команды»</b>.</li>
              <li>Добавьте действия <b>«Скопировать в буфер обмена»</b> и <b>«Показать уведомление»</b> с текстом «Вставьте в вишлист». Назовите команду «В вишлист».</li>
              <li>В «Настройках» → «Приложения» → «Быстрые команды» → «Дополнения» включите <b>«Запуск скриптов»</b>.</li>
            </ol>
          </details>
          <div class="btn-row"><button class="btn btn--soft btn--sm" type="button" data-action="shortcut-copy">${I.copy} Скопировать код</button></div>
        </section>

        <section class="settings-section">
          <h3>🤫 Сюрприз</h3>
          <p>Пока вы в режиме редактирования, брони гостей скрыты — вы не узнаете, кто и что подарит. Переключатель действует до перезагрузки страницы.</p>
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
          <button class="btn btn--ghost btn--sm" type="button" data-action="owner-exit">Выйти из режима редактирования</button>
        </section>
      </div></div>`, {
      cls: 'modal--wide',
      onOpen(root) {
        if (focus) {
          const sec = root.querySelector(`#set-${focus}`);
          sec?.scrollIntoView({ block: 'start' });
          focusOnOpen(sec?.querySelector('input'), { preventScroll: true });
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
            toast('Данные загружены');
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
        'shortcut-copy': () => copyText(shortcutCode(), 'Код скопирован — вставьте его в быструю команду'),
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
    const ok = await confirmDialog('Здесь можно добавлять и менять желания. Брони гостей будут скрыты, чтобы не испортить сюрприз.', { title: 'Это ваш вишлист?', ok: 'Да, мой', cancel: 'Нет' });
    if (!ok) return;
    state.owner = true;
    state.spoilers = false;
    store.set('owner', '1');
    clearInterval(state.pollTimer);
    state.res = {};
    closeModal();
    await boot();
    toast('Режим редактирования включён ✏️');
  }

  async function exitOwner() {
    if (state.dirty) {
      const ok = await confirmDialog('Есть несохранённые изменения. Они останутся черновиком на этом устройстве, но гости их не увидят.', { title: 'Выйти из редактирования?', ok: 'Выйти', cancel: 'Остаться' });
      if (!ok) return;
    }
    state.owner = false;
    state.spoilers = false;
    store.set('owner', null);
    closeModal();
    await boot();
    toast('Теперь вы видите список как гость');
  }

  // ===================================================================
  // Events
  // ===================================================================

  const ACTIONS = {
    share: () => shareLink(),
    menu: () => (state.owner ? openOwnerMenu() : openAbout()),
    'to-top': () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }),
    'owner-toggle': () => (state.owner ? exitOwner() : askOwner()),
    'owner-exit': () => exitOwner(),
    close: () => closeModal(),
    unreserve: (el) => unreserve(el.dataset.id),
    'res-clear': (el) => clearReservation(el.dataset.id),
    'res-retry': async () => { await refreshReservations(); renderAll(); },
    'share-wish': (el) => shareLink(wishUrl(el.dataset.id), findWish(el.dataset.id)?.title),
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

  // A home-screen app has no pull-to-refresh: fetch fresh data when it comes back to the foreground.
  let loadedAt = 0;
  async function softRefresh() {
    if (!state.data || state.dirty || state.saving || dlg.open || $('#confirm').open) return;
    if (Date.now() - loadedAt < 60000) return;
    loadedAt = Date.now();
    try {
      const remote = normalize(await fetchData());
      if (remote.updatedAt === state.base || state.dirty || dlg.open) return;
      state.base = remote.updatedAt;
      state.data = remote;
      applyDraft();
      renderAll();
    } catch { /* offline: keep what is on screen */ }
  }

  document.addEventListener('visibilitychange', () => { if (!document.hidden) { pollNow(); softRefresh(); } });
  window.addEventListener('pageshow', (e) => { if (e.persisted) softRefresh(); });
  window.addEventListener('beforeunload', (e) => {
    if (state.owner && state.dirty) { e.preventDefault(); e.returnValue = ''; }
  });
  window.addEventListener('hashchange', route);

  // iOS-style: a compact title bar fades in once the large title scrolls away.
  if ('IntersectionObserver' in window) {
    const bar = $('#navbar');
    new IntersectionObserver(([e]) => {
      bar.classList.toggle('is-shown', !e.isIntersecting && e.boundingClientRect.top < 0);
    }, { rootMargin: '-48px 0px 0px 0px' }).observe($('#topTitle'));
  }

  // Phones: pull a sheet down to close it, like in iOS apps.
  // Only the wish card and the menus; forms are never dismissed by an accidental swipe.
  (() => {
    let d = null;
    const canDrag = () => dlg.matches('.modal--detail, .modal--menu') && matchMedia('(max-width: 560px)').matches;
    dlg.addEventListener('touchstart', (e) => {
      d = null;
      if (e.touches.length !== 1 || !canDrag() || e.target.closest('input, textarea, select')) return;
      d = { y0: e.touches[0].clientY, dy: 0, on: false, v: 0, lastY: e.touches[0].clientY, lastT: e.timeStamp, sc: dlg.querySelector('.modal__scroll') };
    }, { passive: true });
    dlg.addEventListener('touchmove', (e) => {
      if (!d) return;
      const y = e.touches[0].clientY;
      if (!d.on) {
        const dy = y - d.y0;
        if ((d.sc && d.sc.scrollTop > 0) || dy < -6) { d = null; return; } // the user is scrolling the content
        if (dy < 10) return;
        d.on = true;
        d.y0 = y;
        dlg.classList.remove('is-releasing');
        dlg.classList.add('is-dragging');
      }
      e.preventDefault();
      d.v = (y - d.lastY) / Math.max(1, e.timeStamp - d.lastT);
      d.lastY = y;
      d.lastT = e.timeStamp;
      d.dy = Math.max(0, y - d.y0);
      dlg.style.transform = `translateY(${d.dy}px)`;
    }, { passive: false });
    const end = () => {
      const s = d;
      d = null;
      if (!s || !s.on) return;
      dlg.classList.remove('is-dragging');
      dlg.classList.add('is-releasing');
      if (s.dy > Math.min(160, dlg.offsetHeight * 0.3) || (s.dy > 40 && s.v > 0.5)) {
        dlg.style.transform = 'translateY(100%)';
        setTimeout(closeModal, 220);
      } else {
        dlg.style.transform = '';
        setTimeout(() => dlg.classList.remove('is-releasing'), 260);
      }
    };
    dlg.addEventListener('touchend', end);
    dlg.addEventListener('touchcancel', end);
  })();

  function route() {
    if (!state.data) return;
    const h = location.hash;
    if (h.startsWith('#add=')) {
      history.replaceState(null, '', location.pathname + location.search);
      const shared = readShortcut(h);
      if (!state.owner) toast('Добавлять желания можно в режиме редактирования');
      else if (shared) openEditor(null, shared);
      else toast('Не получилось прочитать данные из Safari', 'err');
      return;
    }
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
      loadedAt = Date.now();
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

  boot().then(route);
})();
