/* Зграя — Service Worker: офлайн-робота сайту й додатка.
   Оболонка (index.html, js, css, lib, іконки) — «спершу кеш, у фоні оновлення».
   Гра живе в самому посиланні (?g=), тож будь-яке посилання гри відкривається з кешу без мережі.
   Не чіпаємо: сервер ZG.API, скрипт Telegram, сторінку /stats/, інші сайти (крім Google Fonts).
   Особистий додаток («Розробник додатку»): сторінка кладе маніфест і іконки в кеш "zg-app",
   а тут вони віддаються замість стандартних (/manifest.webmanifest, /icons/app-*.png).
   ВЕРСІЯ: міняти VERSION, коли змінюється список SHELL; звичайні правки файлів підхоплюються й так.
   Оновлення (15.12.2026): щойно змінився хоч один файл оболонки — у фоні перезавантажуємо ВСЮ оболонку
   (плюс нові файли, на які посилається index.html), і лише тоді кажемо сторінці «є нова версія»,
   щоб встановлений додаток після перезапуску отримав усі нові можливості разом, а не частину файлів.
   Інші файли сайту, відкриті хоч раз із мережею, теж лягають у кеш і працюють без інтернету. */
const VERSION = "zg-v55";
const APP_CACHE = "zg-app";
const FONT_CACHE = "zg-fonts";
const SHELL = [
  "./", "index.html", "manifest.webmanifest",
  "css/base.css", "css/student.css", "css/cards.css", "css/creator.css", "css/sound.css", "css/app.css", "css/sheet.css",
  "lib/lz-string.min.js", "lib/qrcode.min.js", "lib/jsqr.min.js",
  "js/core.js", "js/private.js", "js/saynorm.js", "js/wiki.js", "js/pics.js", "js/i18n.js", "js/brand.js", "js/sound.js", "js/student.js", "js/cards.js", "js/account.js", "js/samples.js", "js/samples-nl.js", "js/creator.js", "js/teacher.js", "js/legal.js", "js/app.js", "js/stats.js", "js/sheet.js", "js/photo.js", "js/review.js", "js/contests.js", "js/contests-bank.js", "js/contests-antiq.js", "js/feedback.js",
  "shkola/index.html", "shkola/sets.js", "shkola/sets-nl.js", "shkola/sets-ca.js",
  "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-192.png", "icons/maskable-512.png", "icons/apple-touch-icon.png", "icons/favicon-32.png",
  "icons/app-192.png", "icons/app-512.png", "icons/app-maskable-512.png",
];
const BASE = new URL("./", self.location).href;
const abs = (p) => new URL(p, BASE).href;
const SHELL_URLS = new Set(SHELL.map(abs));
const INDEX = abs("index.html");

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(abs(u), { cache: "reload" })))));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => /^zg-v\d+/.test(k) && k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "skip") self.skipWaiting();
  /* сторінка просить перевірити оновлення зараз (додаток відкрили з інтернетом, гра з новішої збірки) */
  if (e.data && e.data.type === "check") e.waitUntil(pull(INDEX).then((ch) => (ch ? refreshAll() : null)).catch(() => {}));
});

/* Повідомити сторінки, що в кеші вже лежить нова версія файлів (після кожного оновлення сайту, не лише першого). */
async function tellUpdated() {
  const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  list.forEach((c) => c.postMessage({ type: "zg-updated" }));
}

/** Свіжа копія файлу з мережі; true — вміст змінився (або файлу ще не було в кеші). */
async function pull(key, cached) {
  const res = await fetch(key, { cache: "no-cache" });
  if (!res || !res.ok || res.type !== "basic") return false;
  if (cached === undefined) cached = await caches.match(key, { cacheName: VERSION });
  const c = await caches.open(VERSION);
  if (cached) {
    const [a, b] = await Promise.all([cached.clone().text(), res.clone().text()]);
    if (a === b) return false;
  }
  await c.put(key, res);
  return true;
}
/** Локальні файли, на які посилається сторінка (src/href без домену): нові скрипти й стилі потрапляють у кеш одразу. */
async function linked(page) {
  try {
    const hit = await caches.match(page, { cacheName: VERSION });
    if (!hit) return [];
    const html = await hit.text(), out = new Set();
    html.replace(/(?:src|href)="([^"#:]+?\.(?:js|css|png|webmanifest))(?:\?[^"]*)?"/g, (m, u) => { out.add(new URL(u, page).href); return m; });
    return Array.from(out).filter((u) => u.startsWith(BASE) && !u.includes("/media/") && !u.includes("/stats"));
  } catch (e) { return []; }
}
/* Сайт оновився: тягнемо всю оболонку разом, потім повідомляємо сторінку. */
let full = null;
function refreshAll() {
  if (full) return full;
  full = (async () => {
    const keys = new Set(SHELL_URLS);
    for (const p of [INDEX, abs("shkola/index.html")]) (await linked(p)).forEach((u) => keys.add(u));
    await Promise.all(Array.from(keys).map((k) => pull(k).catch(() => false)));
    await tellUpdated();
  })().catch(() => {}).finally(() => { full = null; });
  return full;
}

/* Фонове оновлення файлу оболонки; якщо вміст змінився — оновлюємо всю оболонку й повідомляємо сторінку. */
async function refresh(key, cached) {
  try {
    const changed = await pull(key, cached || null);
    if (changed && cached && (/\.(html|js|css)$/.test(new URL(key).pathname) || key === abs("./"))) await refreshAll();
  } catch (err) { /* офлайн — лишаємо кеш */ }
}

async function fromShell(key, event) {
  const cached = await caches.match(key, { cacheName: VERSION });
  const update = refresh(key, cached ? cached.clone() : null); /* копія: оригінал іде сторінці, його тіло вже не прочитати */
  if (cached) { event.waitUntil(update); return cached; }
  await update;
  const again = await caches.match(key, { cacheName: VERSION });
  return again || fetch(key);
}

/* Особистий маніфест / іконка додатка, якщо дитина чи вчитель зібрали свій додаток. */
async function personal(path, req) {
  const c = await caches.open(APP_CACHE);
  const hit = await c.match(abs("__app/" + path));
  if (hit) return hit;
  return fromShellOrNet(req);
}
async function fromShellOrNet(req) {
  const key = abs(new URL(req.url).pathname.replace(/^\//, ""));
  const cached = await caches.match(key, { cacheName: VERSION });
  if (cached) return cached;
  try { return await fetch(req); } catch (e) { return new Response("", { status: 504 }); }
}

async function fonts(req, event) {
  const c = await caches.open(FONT_CACHE);
  const cached = await c.match(req);
  const net = fetch(req).then((res) => { if (res && (res.ok || res.type === "opaque")) c.put(req, res.clone()); return res; }).catch(() => null);
  if (cached) { event.waitUntil(net); return cached; }
  return (await net) || new Response("", { status: 504 });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin !== self.location.origin) {
    if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") event.respondWith(fonts(req, event));
    return; /* ZG.API, Telegram, CDN — без перехоплення */
  }
  const path = url.pathname.slice(new URL(BASE).pathname.length - 1);
  if (path.startsWith("/stats")) return;                       /* сторінка власника — лише з мережі */
  if (path === "/sw.js") return;
  if (path.startsWith("/media/") || req.headers.has("range")) return; /* відео — напряму з мережі (Range-запити, великий розмір) */

  if (path === "/manifest.webmanifest") { event.respondWith(personal("manifest.json", req)); return; }
  const icon = path.match(/^\/icons\/(app-192|app-512|app-maskable-512)\.png$/);
  if (icon) { event.respondWith(personal(icon[1] + ".png", req)); return; }

  /* «Шкільна програма» — окрема сторінка, не підміняти головною */
  if (req.mode === "navigate" && /^\/shkola(\/(index\.html)?)?$/.test(path)) {
    if (path === "/shkola") { event.respondWith(Response.redirect(abs("shkola/") + url.search, 301)); return; }
    event.respondWith(fromShell(abs("shkola/index.html"), event)); return;
  }

  if (req.mode === "navigate") { event.respondWith(fromShell(INDEX, event)); return; }

  const key = url.origin + url.pathname;
  if (SHELL_URLS.has(key)) { event.respondWith(fromShell(key, event)); return; }
  /* решта файлів сайту: мережа (і копія в кеш), без мережі — кеш, якщо є */
  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === "basic" && !/\.(mp4|mp3|jpg|jpeg|webm)$/i.test(url.pathname)) { const copy = res.clone(); event.waitUntil(caches.open(VERSION).then((c) => c.put(key, copy)).catch(() => {})); }
      return res;
    } catch (e) {
      return (await caches.match(key, { cacheName: VERSION })) || (await caches.match(req, { ignoreSearch: true })) || new Response("", { status: 504 });
    }
  })());
});
