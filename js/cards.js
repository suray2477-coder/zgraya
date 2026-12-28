/* Зграя 2 — картки досягнень (canvas), сторінка батьків/друга (?card=), тарифи (#pro), чесний paywall.
   API: ZG.cards.mount(el, game, prog, ctx), ZG.cards.buildCard(game, prog, ctx) → CARD, ZG.cards.render(card, variant) → Promise<Blob>,
        ZG.paywall(el, feature, game). Маршрути: "card", "pro". */
(function () {
  "use strict";
  const ZG = window.ZG;
  if (!ZG) return;
  const E = ZG.esc;
  const T = ZG.t;

  /* ---------- дрібниці ---------- */
  const locale = () => ({ uk: "uk-UA", en: "en-GB", ru: "ru-RU" }[ZG.lang] || undefined);
  const dateStr = (ts) => { try { return new Date(ts || ZG.now()).toLocaleDateString(locale()); } catch (e) { return ""; } };
  const isYoung = (ag) => !ZG.isTeen(ag);
  const regionOf = (cc) => (cc === "UA" ? "UA" : "EU");
  const num = (v, d) => (typeof v === "number" && isFinite(v) ? v : d);

  function leagueName(n) {
    const m = { "Бронза": T("Бронза"), "Срібло": T("Срібло"), "Золото": T("Золото"), "Платина": T("Платина"), "Діамант": T("Діамант"), "Майстер": T("Майстер") };
    return m[n] || n || "";
  }
  function leagueColor(n) { const l = ZG.LEAGUES.find((x) => x[1] === n); return l ? l[2] : "#c98b4f"; }
  function badgeName(id) {
    const m = {
      first: T("Перша місія"), streak10: T("Серія 10"), boss: T("Бос переможений"), iron: T("Залізний режим без помилок"),
      speed: T("Спідранер"), master10: T("10 карток Майстер"), masterAll: T("Майстер колоди"), revenge: T("Реванш"),
      oracle: T("Точний прогноз"), runaways: T("Ловець утікачів"),
    };
    return m[id] || "";
  }
  function kindLabel(k) {
    const m = { session: T("Тренування"), sim: T("Симулятор"), revenge: T("Реванш"), boss: T("Бос"), badge: T("Відзнака") };
    return m[k] || m.session;
  }
  function examName(ex) {
    const m = { "Самостійна": T("Самостійна"), "Контрольна": T("Контрольна"), "Тематична": T("Тематична"), "Тест": T("Тест"), "Іспит": T("Іспит") };
    return m[ex] || ex || "";
  }
  const gradeTxt = (g, cc) => (g == null || g === "" ? "" : ZG.gradeLabel(g, cc));
  /** Заголовок/звання для картки 12+. */
  function earnedTitle(card) {
    if (card.badge && badgeName(card.badge)) return badgeName(card.badge);
    if (card.kind === "boss") return T("Бос переможений");
    if (card.kind === "revenge") return T("Реванш");
    if (card.total && card.master >= card.total) return T("Майстер колоди");
    if (card.q && card.r === card.q) return T("Ідеально — жодної помилки");
    if (card.weak) return T("Пробна спроба");
    if (card.kind === "sim") return T("Симулятор пройдено");
    if (card.dRating > 0) return T("Рейтинг росте");
    return T("Тренування завершено");
  }

  /* ---------- CARD ---------- */
  function lastSim(prog) { const s = prog && prog.sims && prog.sims[prog.sims.length - 1]; return s ? { pred: s.pred, real: s.real, ex: s.ex } : null; }
  function buildCard(game, prog, ctx) {
    ctx = ctx || {};
    prog = prog || ZG.progress.load(game.id);
    const s = ZG.progress.summary(game, prog);
    const last = (prog.sessions && prog.sessions[prog.sessions.length - 1]) || {};
    const kind = ["session", "sim", "revenge", "boss", "badge"].includes(ctx.kind) ? ctx.kind : "session";
    let sim = ctx.sim ? { pred: ctx.sim.pred, real: ctx.sim.real, ex: ctx.sim.ex } : null;
    if (!sim && (kind === "sim" || kind === "revenge")) sim = lastSim(prog);
    const card = {
      v: 1, kind, gd: ZG.gender(), t: game.t, n: prog.nick || ZG.profile.get().nick || T("Гравець"), ag: game.ag, cc: game.cc,
      rating: s.rating, league: s.league.name, master: s.master, kn: s.known, total: s.total, mp: Math.round(s.masteryPct * 100), ts: ZG.now(),
      gid: game.id, r: num(ctx.right, num(last.right, 0)), q: num(ctx.total, num(last.total, 0)),
      th: (document.body && document.body.dataset.theme) || ZG.themeFor(game),
    };
    if (ctx.weak) card.weak = 1;
    if (ctx.dRating) card.dRating = Math.round(ctx.dRating);
    if (sim && sim.pred != null) card.sim = sim;
    if (ctx.badge) card.badge = ctx.badge;
    if (num(ctx.caught, 0) > 0) card.cg = ctx.caught;
    if (ctx.bestMs) card.ms = ctx.bestMs;
    if (game.raw && game.raw.length < 2500 && !game.pv) card.gl = game.raw; /* приватну колоду репетитора в картку не кладемо */
    return card;
  }

  /* ---------- кольори ---------- */
  let _pc;
  function rgb(c) {
    if (!_pc) _pc = document.createElement("canvas").getContext("2d");
    _pc.fillStyle = "#000"; _pc.fillStyle = String(c || "#000");
    const s = _pc.fillStyle;
    if (s[0] === "#") return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
    const m = s.match(/[\d.]+/g) || [0, 0, 0];
    return [+m[0], +m[1], +m[2]];
  }
  const css = (a, al) => (al == null ? "rgb(" + a.join(",") + ")" : "rgba(" + a.join(",") + "," + al + ")");
  function lum(a) { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(a[0]) + 0.7152 * f(a[1]) + 0.0722 * f(a[2]); }
  function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  /** Найменший контраст з кількома тлами. */
  const minC = (c, bgs) => Math.min.apply(null, bgs.map((b) => contrast(c, b)));
  /** Підганяє колір до потрібного контрасту, затемнюючи/висвітлюючи. */
  function readable(c, bgs, need) {
    if (minC(c, bgs) >= need) return c;
    const dark = lum(bgs[0]) > 0.4, tgt = dark ? [10, 10, 20] : [255, 255, 255];
    for (let t = 0.1; t <= 1; t += 0.1) { const m = mix(c, tgt, t); if (minC(m, bgs) >= need) return m; }
    return tgt;
  }
  /** Кольори теми t для canvas (тимчасово перемикає data-theme, без перемальовки). */
  function paletteFor(theme) {
    const b = document.body, prev = b.dataset.theme;
    if (theme && ZG.THEMES[theme] && theme !== prev) b.dataset.theme = theme;
    const tc = ZG.themeColors();
    const okv = getComputedStyle(b).getPropertyValue("--ok").trim(), gold = getComputedStyle(b).getPropertyValue("--gold").trim();
    if (b.dataset.theme !== prev) b.dataset.theme = prev;
    const P = { bg: rgb(tc.bg), bg2: rgb(tc.bg2), panel: rgb(tc.panel), ink: rgb(tc.ink), mute: rgb(tc.mute), accent: rgb(tc.accent), accent2: rgb(tc.accent2), ok: rgb(okv || "#3dffa2"), gold: rgb(gold || "#ffd23f"), display: tc.display };
    const bgs = [P.bg, P.bg2];
    const cands = [P.ink, P.panel, [255, 255, 255], [16, 14, 30]];
    P.fg = cands.reduce((best, c) => (minC(c, bgs) > minC(best, bgs) ? c : best), cands[0]);
    P.dark = lum(mix(P.bg, P.bg2, 0.5)) < 0.3;
    P.fgMute = readable(mix(P.fg, P.bg, 0.3), bgs, 4.5);
    P.acc = readable(P.accent, bgs, 3);
    P.acc2 = readable(P.accent2, bgs, 3);
    P.okc = readable(P.ok, bgs, 3);
    P.pink = readable(P.ink, [P.panel], 4.5);
    P.paccent = readable(P.accent, [P.panel], 3);
    return P;
  }

  /* ---------- шрифти ---------- */
  const BODY = 'Inter, "Segoe UI", Roboto, Arial, sans-serif';
  async function displayFont(stack) {
    const first = (String(stack || "").split(",")[0] || "Russo One").trim().replace(/^["']|["']$/g, "");
    let ok = false;
    try {
      if (document.fonts && document.fonts.load) {
        await Promise.race([document.fonts.load('400 80px "' + first + '"', "ЗграяAZ"), new Promise((r) => setTimeout(r, 1500))]);
        ok = document.fonts.check('400 80px "' + first + '"', "Зграя");
        /* check() повертає true і для неіснуючих шрифтів — перевіряємо, чи шрифт справді завантажено */
        if (ok) ok = Array.from(document.fonts).some((f) => f.family.replace(/["']/g, "") === first && f.status === "loaded");
      }
    } catch (e) { ok = false; }
    return { fam: '"' + first + '", "Arial Black", Impact, sans-serif', w: ok ? "400" : "900" };
  }

  /* ---------- малювання тексту з підгонкою ---------- */
  function rr(c, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function wrap(c, text, maxW) {
    const words = String(text).split(/\s+/).filter(Boolean), lines = [];
    let cur = "";
    words.forEach((w) => { const t = cur ? cur + " " + w : w; if (!cur || c.measureText(t).width <= maxW) cur = t; else { lines.push(cur); cur = w; } });
    if (cur) lines.push(cur);
    return lines.length ? lines : [""];
  }
  function ellip(c, s, maxW) { if (c.measureText(s).width <= maxW) return s; while (s.length > 1 && c.measureText(s + "…").width > maxW) s = s.slice(0, -1); return s.trimEnd() + "…"; }
  /** Підбирає розмір і рядки. fnt(size) → рядок font. */
  function fit(c, text, maxW, max, min, lines, fnt, maxH) {
    let s = max;
    for (;;) {
      c.font = fnt(s);
      const L = lines > 1 ? wrap(c, text, maxW) : [String(text)];
      if (L.length <= lines && L.every((l) => c.measureText(l).width <= maxW) && (!maxH || s * (1.1 + (L.length - 1) * 1.12) <= maxH)) return { size: s, lines: L };
      if (s <= min) break;
      s = Math.max(min, Math.floor(s * 0.94));
    }
    c.font = fnt(min);
    let L = lines > 1 ? wrap(c, text, maxW) : [String(text)];
    if (L.length > lines) { L = L.slice(0, lines); L[lines - 1] = L[lines - 1] + "…"; }
    return { size: min, lines: L.map((l) => ellip(c, l, maxW)) };
  }
  /** Малює текст; y — верх блоку. Повертає висоту. */
  function text(c, s, x, y, o) {
    const f = fit(c, s, o.maxW, o.max, o.min || Math.round(o.max * 0.45), o.lines || 1, o.font, o.maxH);
    const lh = o.lh || 1.12;
    c.font = o.font(f.size); c.textAlign = o.align || "left"; c.textBaseline = "alphabetic";
    f.lines.forEach((l, i) => {
      const by = y + f.size * (0.86 + i * lh);
      if (o.under) { c.fillStyle = o.under; c.fillText(l, x + (o.uo || 6), by + (o.uo || 6)); }
      c.fillStyle = o.color; c.fillText(l, x, by);
    });
    return f.size * (0.86 + (f.lines.length - 1) * lh) + f.size * 0.24;
  }
  function seeded(seed) { let a = parseInt(ZG.hash(seed), 36) || 7; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function star(c, cx, cy, R, r, n) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / n, rad = i % 2 ? r : R; c.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); } c.closePath(); }
  function logo(c, x, y, s, P) {
    const g = c.createLinearGradient(x, y, x + s, y + s);
    g.addColorStop(0, css(P.accent)); g.addColorStop(0.5, css(P.accent2)); g.addColorStop(1, css(P.accent));
    c.fillStyle = g; rr(c, x, y, s, s, s * 0.3); c.fill();
  }

  /* ---------- картка 12+ (сторіс 1080×1920) ---------- */
  function drawTeen(c, card, P, F) {
    const W = 1080, H = 1920, pad = 72, cw = W - pad * 2;
    const D = (s) => F.w + " " + s + "px " + F.fam, B = (s) => "700 " + s + "px " + BODY, Bm = (s) => "600 " + s + "px " + BODY;
    /* тло */
    const g = c.createLinearGradient(0, 0, W * 0.3, H);
    g.addColorStop(0, css(P.bg)); g.addColorStop(0.45, css(P.bg2)); g.addColorStop(1, css(P.bg));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const glow = (x, y, r, col, a) => { const rg = c.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, css(col, a)); rg.addColorStop(1, css(col, 0)); c.fillStyle = rg; c.fillRect(0, 0, W, H); };
    glow(W * 0.9, 120, 700, P.accent2, P.dark ? 0.28 : 0.22);
    glow(W * 0.5, 960, 620, P.accent, P.dark ? 0.22 : 0.2);
    /* сітка крапок */
    c.fillStyle = css(P.fg, 0.07);
    for (let y = 40; y < H; y += 48) for (let x = (y / 48) % 2 ? 24 : 48; x < W; x += 48) c.fillRect(x, y, 4, 4);
    /* діагональні смуги */
    c.save(); c.translate(W / 2, 262); c.rotate(-0.2);
    c.fillStyle = css(P.fg, P.dark ? 0.05 : 0.08); c.fillRect(-900, -120, 1800, 200);
    c.fillStyle = css(P.accent, 0.9); c.fillRect(-900, 96, 1800, 10);
    c.fillStyle = css(P.accent2, 0.9); c.fillRect(-900, 118, 1800, 10);
    c.restore();

    /* верхній рядок */
    const tag = kindLabel(card.kind).toUpperCase();
    c.font = B(30); const tw = Math.min(520, c.measureText(tag).width + 48);
    c.fillStyle = css(P.acc); rr(c, pad, 72, tw, 54, 27); c.fill();
    text(c, tag, pad + tw / 2, 82, { maxW: tw - 32, max: 30, min: 18, font: B, color: css(lum(P.acc) > 0.4 ? [12, 12, 24] : [255, 255, 255]), align: "center" });
    text(c, dateStr(card.ts), W - pad, 84, { maxW: 380, max: 30, min: 20, font: Bm, color: css(P.fgMute), align: "right" });

    /* Я КРУТИЙ */
    const head = card.weak ? T("Я ТРЕНУЮСЬ") : ZG.gt("Я КРУТИЙ", "Я КРУТА", "Я ПРОФІ");
    if (P.dark) { c.save(); c.shadowColor = css(P.accent, 0.8); c.shadowBlur = 40; }
    text(c, head, W / 2, 168, { maxW: cw, max: 200, min: 60, lines: 2, maxH: 225, font: D, color: css(P.fg), under: css(P.acc2, 0.85), uo: 9, align: "center" });
    if (P.dark) c.restore();

    /* звання */
    const title = earnedTitle(card).toUpperCase();
    const py = 410, ph = 100;
    c.fillStyle = css(P.panel, 0.92); rr(c, pad + 30, py, cw - 60, ph, 50); c.fill();
    c.lineWidth = 6; c.strokeStyle = css(P.accent); c.stroke();
    text(c, title, W / 2, py + 22, { maxW: cw - 140, max: 50, min: 26, font: D, color: css(P.paccent), align: "center" });

    /* нік */
    text(c, card.n || "", W / 2, 548, { maxW: cw, max: 118, min: 56, font: D, color: css(P.fg), align: "center" });

    /* медальйон ліги */
    const cx = W / 2, cy = 884, R = 180;
    c.save(); c.translate(cx, cy);
    for (let i = 0; i < 28; i++) { c.rotate(Math.PI / 14); c.fillStyle = css(P.fg, P.dark ? 0.05 : 0.07); c.beginPath(); c.moveTo(0, 0); c.lineTo(-40, -620); c.lineTo(40, -620); c.closePath(); c.fill(); }
    c.restore();
    const lc = rgb(leagueColor(card.league));
    c.beginPath(); c.arc(cx, cy, R + 26, 0, Math.PI * 2); c.fillStyle = css(lc); c.fill();
    c.beginPath(); c.arc(cx, cy, R + 26, 0, Math.PI * 2); c.lineWidth = 8; c.strokeStyle = css(P.dark ? [255, 255, 255] : [16, 14, 30], 0.35); c.stroke();
    c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fillStyle = css(P.panel); c.fill();
    text(c, T("Рейтинг знань").toUpperCase(), cx, cy - 100, { maxW: 300, max: 30, min: 18, font: B, color: css(readable(P.mute, [P.panel], 4.5)), align: "center" });
    text(c, String(card.rating || 1000), cx, cy - 58, { maxW: 300, max: 140, min: 80, font: D, color: css(P.pink), align: "center" });
    if (card.dRating > 0) {
      c.save(); c.translate(cx + 166, cy - 156); c.rotate(0.18);
      const dt = "+" + card.dRating; c.font = D(52); const dw = Math.max(130, c.measureText(dt).width + 50);
      c.fillStyle = css(P.ok); rr(c, -dw / 2, -42, dw, 84, 42); c.fill();
      c.lineWidth = 5; c.strokeStyle = css(P.bg); c.stroke();
      text(c, dt, 0, -32, { maxW: dw - 30, max: 52, min: 30, font: D, color: css(lum(P.ok) > 0.4 ? [10, 20, 14] : [255, 255, 255]), align: "center" });
      c.restore();
    }
    text(c, leagueName(card.league).toUpperCase(), cx, cy + R + 44, { maxW: cw, max: 68, min: 40, font: D, color: css(readable(lc, [P.bg, P.bg2], 3)), align: "center" });

    /* статистика */
    let y = cy + R + 132;
    const bw = (cw - 24) / 2, bh = 150;
    const box = (x, yy, w, h) => { c.fillStyle = css(P.panel, 0.94); rr(c, x, yy, w, h, 28); c.fill(); c.lineWidth = 3; c.strokeStyle = css(P.accent, 0.6); c.stroke(); };
    const pct = card.total ? Math.min(1, (card.kn != null ? card.kn : card.master || 0) / card.total) : 0;
    box(pad, y, bw, bh);
    text(c, card.kn != null ? T("Знаю: {0}/{1}", card.kn, card.total || 0) : T("{0}/{1} Майстер", card.master || 0, card.total || 0), pad + 30, y + 26, { maxW: bw - 60, max: 54, min: 26, font: D, color: css(P.pink) });
    c.fillStyle = css(P.ink, 0.15); rr(c, pad + 30, y + bh - 50, bw - 60, 18, 9); c.fill();
    if (pct > 0) { const bg = c.createLinearGradient(pad + 30, 0, pad + bw - 30, 0); bg.addColorStop(0, css(P.accent)); bg.addColorStop(1, css(P.accent2)); c.fillStyle = bg; rr(c, pad + 30, y + bh - 50, Math.max(18, (bw - 60) * pct), 18, 9); c.fill(); }
    box(pad + bw + 24, y, bw, bh);
    const sx = pad + bw + 54;
    if (card.q) text(c, T("{0}/{1} правильно", card.r || 0, card.q), sx, y + 26, { maxW: bw - 60, max: 54, min: 26, font: D, color: css(P.pink) });
    else text(c, T("Колода: {0} карток", card.total || 0), sx, y + 26, { maxW: bw - 60, max: 54, min: 26, font: D, color: css(P.pink) });
    const sub = card.ms ? T("Час: {0} с", Math.round(card.ms / 100) / 10) : kindLabel(card.kind);
    text(c, sub, sx, y + 92, { maxW: bw - 60, max: 34, min: 20, font: Bm, color: css(readable(P.mute, [P.panel], 4.5)) });
    y += bh + 24;

    /* симулятор (лише якщо підліток погодився показати) */
    if (card.sim && card.sim.pred != null) {
      box(pad, y, cw, 110);
      const st = card.sim.real != null && card.sim.real !== "" ? T("Прогноз {0} · Реальність {1}", gradeTxt(card.sim.pred, card.cc), gradeTxt(card.sim.real, card.cc)) : T("Прогноз {0}", gradeTxt(card.sim.pred, card.cc));
      text(c, st, W / 2, y + 26, { maxW: cw - 60, max: 54, min: 28, font: D, color: css(P.paccent), align: "center" });
      y += 134;
    }

    /* колода */
    text(c, T("Колода").toUpperCase(), pad, y + 6, { maxW: cw, max: 28, min: 18, font: B, color: css(P.fgMute) });
    /* низ */
    const by = H - 140;
    const avail = by - 40 - (y + 46), two = avail >= 62 * 2.1;
    text(c, card.t || "", pad, y + 46, { maxW: cw, max: Math.min(62, Math.floor(avail / (two ? 2.1 : 1.1))), min: 28, lines: two ? 2 : 1, font: D, color: css(P.fg) });
    c.fillStyle = css(P.fg, 0.18); c.fillRect(pad, by - 26, cw, 3);
    logo(c, pad, by + 4, 64, P);
    text(c, T("Зграя"), pad + 84, by + 8, { maxW: 360, max: 50, min: 28, font: D, color: css(P.fg) });
    if (!card.weak) text(c, T("Побий мій рекорд") + " →", W - pad, by + 14, { maxW: 470, max: 40, min: 22, font: D, color: css(P.acc), align: "right" });
  }

  /* ---------- картка до 12 (1080×1350, яскрава) ---------- */
  function drawKid(c, card, P, F) {
    const W = 1080, H = 1350, pad = 64, cw = W - pad * 2;
    const D = (s) => F.w + " " + s + "px " + F.fam, B = (s) => "700 " + s + "px " + BODY;
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, css(P.bg)); g.addColorStop(1, css(P.bg2)); c.fillStyle = g; c.fillRect(0, 0, W, H);
    /* промені */
    c.save(); c.translate(W / 2, 560);
    for (let i = 0; i < 24; i++) { c.rotate(Math.PI / 12); c.fillStyle = css(i % 2 ? P.accent : P.gold, 0.1); c.beginPath(); c.moveTo(0, 0); c.lineTo(-90, -900); c.lineTo(90, -900); c.closePath(); c.fill(); }
    c.restore();
    /* конфеті — лише по краях, щоб не заважати тексту */
    const rnd = seeded((card.n || "") + card.ts), cols = [P.accent, P.accent2, P.gold, P.ok, [255, 95, 162]];
    for (let i = 0; i < 40; i++) {
      const side = i % 2, x = side ? W - 14 - rnd() * 56 : 14 + rnd() * 56, y = 30 + rnd() * (H - 150);
      c.save(); c.translate(x, y); c.rotate(rnd() * 6.28); c.fillStyle = css(cols[i % cols.length], 0.85);
      if (i % 3 === 0) { c.beginPath(); c.arc(0, 0, 9 + rnd() * 7, 0, 6.28); c.fill(); } else if (i % 3 === 1) { rr(c, -16, -6, 32, 12, 6); c.fill(); } else { star(c, 0, 0, 16, 7, 5); c.fill(); }
      c.restore();
    }
    /* заголовок */
    let y = 60;
    y += text(c, card.weak ? T("Я вчуся!") : T("Мамо, тату, дивись!"), W / 2, y, { maxW: cw - 60, max: 100, min: 54, lines: 2, font: D, color: css(P.acc2), under: css(P.gold, 0.9), uo: 6, align: "center" });
    /* зірка з числом */
    const cg = card.cg || 0, big = cg > 0 ? cg : card.r || card.master || 0;
    const SR = y > 200 ? 190 : 215, sx = W / 2, sy = y + 24 + SR;
    c.save(); c.shadowColor = "rgba(0,0,0,.18)"; c.shadowOffsetY = 14; star(c, sx, sy, SR, SR * 0.56, 5); c.fillStyle = css(P.gold); c.fill(); c.restore();
    star(c, sx, sy, SR, SR * 0.56, 5); c.lineWidth = 12; c.lineJoin = "round"; c.strokeStyle = "#ffffff"; c.stroke();
    text(c, big || !card.weak ? String(big) : "🌱", sx, sy - SR * 0.3, { maxW: SR * 0.9, max: Math.round(SR * 0.62), min: 50, font: D, color: css([42, 33, 64]), align: "center" });
    /* головне */
    let main;
    if (card.kind === "boss") main = ZG.gt("Переміг боса теми!", "Перемогла боса теми!", "Бос теми переможений!");
    else if (cg > 0) main = ZG.gt("Спіймав {0} утікачів!", "Спіймала {0} утікачів!", "Спіймано {0} утікачів!", cg);
    else if (card.r > 0) main = T("{0} правильних відповідей!", card.r);
    else main = card.weak ? T("Ще вчимося — і вийде!") : ZG.gt("Я тренувався!", "Я тренувалася!", "Тренування виконано!");
    y = sy + SR * 0.81 + 40;
    y += text(c, main, W / 2, y, { maxW: cw - 40, max: y > 760 ? 76 : 86, min: 44, lines: 2, font: D, color: css(P.fg), align: "center" }) + 22;
    /* панель майстерності */
    const ph = 140;
    c.fillStyle = css(P.panel); rr(c, pad, y, cw, ph, 36); c.fill();
    c.lineWidth = 6; c.strokeStyle = css(P.accent); c.stroke();
    /* «Знаю» і вище — те, що вже вивчено; «Майстер» з'являється лише після повторень у різні дні, тож одразу після ідеального раунду там 0 */
    const kn = card.kn != null ? card.kn : card.master || 0;
    text(c, T("Знаю: {0} з {1} карток", kn, card.total || 0), W / 2, y + 22, { maxW: cw - 80, max: 52, min: 28, font: D, color: css(P.pink), align: "center" });
    const pct = card.total ? Math.min(1, kn / card.total) : 0;
    c.fillStyle = css(P.ink, 0.12); rr(c, pad + 50, y + ph - 48, cw - 100, 22, 11); c.fill();
    const bg = c.createLinearGradient(pad + 50, 0, W - pad - 50, 0); bg.addColorStop(0, css(P.accent)); bg.addColorStop(1, css(P.accent2));
    c.fillStyle = bg; rr(c, pad + 50, y + ph - 48, Math.max(22, (cw - 100) * pct), 22, 11); c.fill();
    y += ph + 22;
    const by = H - 92;
    text(c, card.t || "", W / 2, y, { maxW: cw - 80, max: 48, min: 26, lines: 2, maxH: Math.max(40, by - 20 - y), font: D, color: css(P.fg), align: "center" });
    /* низ */
    logo(c, pad, by, 52, P);
    text(c, T("Зграя"), pad + 68, by + 4, { maxW: 300, max: 42, min: 24, font: D, color: css(P.fg) });
    text(c, card.n || "", W - pad, by + 8, { maxW: 560, max: 40, min: 22, font: B, color: css(P.fgMute), align: "right" });
  }

  /** variant: "story" | "kid" | {size, theme}. Повертає Promise<Blob> PNG. */
  async function render(card, variant) {
    const v = typeof variant === "string" ? { size: variant } : variant || {};
    const kid = v.size ? v.size === "kid" : isYoung(card.ag);
    const theme = kid ? "kids" : v.theme || card.th || (document.body && document.body.dataset.theme) || "arena";
    const P = paletteFor(theme);
    const F = await displayFont(P.display);
    const cv = document.createElement("canvas");
    cv.width = 1080; cv.height = kid ? 1350 : 1920;
    const c = cv.getContext("2d");
    if (kid) drawKid(c, card, P, F); else drawTeen(c, card, P, F);
    return new Promise((res, rej) => {
      if (cv.toBlob) cv.toBlob((b) => (b ? res(b) : rej(new Error("toBlob"))), "image/png");
      else { try { const d = atob(cv.toDataURL("image/png").split(",")[1]), a = new Uint8Array(d.length); for (let i = 0; i < d.length; i++) a[i] = d.charCodeAt(i); res(new Blob([a], { type: "image/png" })); } catch (e) { rej(e); } }
    });
  }
  const fileOf = (blob) => { try { return new File([blob], "zgraya.png", { type: "image/png" }); } catch (e) { return null; } };
  const canShareFile = (f) => { try { return !!(f && navigator.share && navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) { return false; } };

  /* ---------- блок «Поділитися досягненням» ---------- */
  function reportText(game, prog) {
    const rep = ZG.report.make(game, prog), lines = [];
    lines.push(T("Звіт «Зграя»: {0}", game.t));
    lines.push(T("Учень (нік): {0}", rep.n));
    if (rep.s && rep.s.total) lines.push(T("Остання сесія: {0} з {1}", rep.s.right, rep.s.total));
    lines.push(rep.kn != null ? T("Знаю: {0} з {1} карток (з них «Майстер»: {2})", rep.kn, rep.total, rep.master) : T("Майстер: {0} з {1} карток", rep.master, rep.total));
    if (rep.runaways) lines.push((rep.runaways % 10 === 1 && rep.runaways % 100 !== 11 ? T("Ще тренує: {0} картку з помилками", rep.runaways) : rep.runaways % 10 >= 2 && rep.runaways % 10 <= 4 && (rep.runaways % 100 < 12 || rep.runaways % 100 > 14) ? T("Ще тренує: {0} картки з помилками", rep.runaways) : T("Ще тренує: {0} карток з помилками", rep.runaways)));
    lines.push(T("Рейтинг знань: {0} ({1})", rep.rating, leagueName(rep.league)));
    if (rep.sim && rep.sim.pred != null) lines.push(rep.sim.real != null ? T("Симулятор: прогноз {0}, реальна оцінка {1}", gradeTxt(rep.sim.pred, rep.cc), gradeTxt(rep.sim.real, rep.cc)) : T("Симулятор: прогноз {0}", gradeTxt(rep.sim.pred, rep.cc)));
    lines.push("");
    lines.push(T("Відкрити звіт у кабінеті репетитора:"));
    return lines.join("\n");
  }
  /** Посилання на звіт для кабінету вчителя (замість довгого коду, 06.12). */
  const reportLink = (game, prog) => ZG.report.link(ZG.report.make(game, prog));

  /** Посилання-виклик: гра разом із результатом того, хто кидає виклик. */
  function dareLinkOf(game, prog, ctx) {
    ctx = ctx || {}; const last = (prog.sessions && prog.sessions[prog.sessions.length - 1]) || {};
    if (game.pv) return ZG.link({ card: ZG.enc(buildCard(game, prog, ctx)) }); /* приватна колода: ділимося лише карткою, без самої гри */
    const c = { n: prog.nick || T("Гравець"), right: num(ctx.right, last.right || 0), total: num(ctx.total, last.total || 0), ms: ctx.bestMs || last.ms || 0, rating: ZG.elo.rating(prog.theta) };
    return game.raw ? ZG.link({ g: game.raw, c: ZG.enc(c) }) : ZG.gameLink(game, { c: ZG.enc(c) });
  }
  function mount(el, game, prog, ctx) {
    if (!el || !game) return;
    prog = prog || ZG.progress.load(game.id);
    ctx = ctx || {};
    const teen = ZG.isTeen(game.ag);
    let showGrade = false, blob = null, url = "", seq = 0;
    const id = "zc" + Math.random().toString(36).slice(2, 7);
    /* картка фіксується на момент показу, щоб посилання було однаковим і його можна було заздалегідь скоротити */
    let cardMemo = null;
    const cardNow = () => { if (!cardMemo) { const c = buildCard(game, prog, ctx); if (teen && !showGrade) delete c.sim; cardMemo = c; } return cardMemo; };
    const parentLink = () => ZG.link({ card: ZG.enc(cardNow()) });
    const hasSim = !!(ctx.sim || ((ctx.kind === "sim" || ctx.kind === "revenge") && lastSim(prog)));
    const last = (prog.sessions && prog.sessions[prog.sessions.length - 1]) || {};

    el.innerHTML = `<section class="zc zc-${teen ? "teen" : "kid"}" id="${id}">
      ${/* заголовок «Мамо, тату, дивись!» / «Я крутий» є на самій картинці, тож над нею не повторюємо (28.12) */ ""}<h2 class="zc-sub">${E(teen ? T("Поділитися досягненням") : ZG.gt("Покажи рідним, як ти постарався", "Покажи рідним, як ти постаралася", "Покажи рідним свої старання"))}</h2>
      <div class="zc-prev"><div class="zc-load">${E(T("Малюю картку…"))}</div><img alt="${E(T("Картка досягнення"))}" hidden></div>
      ${teen && hasSim ? `<label class="ck zc-ck"><input type="checkbox" data-k="grade"> <span>${E(T("Показати оцінку"))}</span></label>` : ""}
      <div class="zc-btns">
        ${teen ? `<button class="btn wide" data-k="img">${E(T("Поділитися картинкою"))}</button>
          ${ctx.weak || game.pv ? "" : `<button class="btn alt wide" data-k="dare">${E(T("Побий мій рекорд"))}</button>`}`
        : `<button class="btn wide" data-k="kid">${E(T("Показати мамі / татові"))}</button>`}
      </div>
      <div class="zc-save" hidden><p>${E(T("Натисни й утримуй картинку, щоб зберегти її, або завантаж файл."))}</p>
        <div class="row"><a class="btn ghost sm" data-k="dl" download="zgraya.png">${E(T("Завантажити PNG"))}</a><button class="btn ghost sm" data-k="cp">${E(T("Копіювати посилання"))}</button></div></div>
      <div class="row zc-small">
        ${teen ? `<button class="btn ghost sm" data-k="par">${E(T("Показати батькам"))}</button>` : ""}
        <button class="btn ghost sm" data-k="rep">${E(T("Звіт репетитору"))}</button>
      </div>
      <div class="zc-rep" hidden></div>
    </section>`;
    const root = ZG.$("#" + id, el), $k = (k) => ZG.$('[data-k="' + k + '"]', root);
    const img = ZG.$(".zc-prev img", root), load = ZG.$(".zc-load", root);

    async function draw() {
      const my = ++seq;
      try {
        const b = await render(cardNow(), teen ? "story" : "kid");
        if (my !== seq) return;
        blob = b; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b);
        img.src = url; img.hidden = false; load.hidden = true;
        const dl = $k("dl"); if (dl) dl.href = url;
      } catch (e) { load.textContent = T("Не вдалося намалювати картку"); }
    }
    draw();

    const g = $k("grade"); if (g) g.onchange = () => { showGrade = g.checked; cardMemo = null; draw(); warm(); };

    const dareLink = () => (game.pv ? parentLink() : dareLinkOf(game, prog, ctx));
    const dareText = () => T("Мій результат у «{0}»: {1} з {2}. Побий мій рекорд!", game.t, num(ctx.right, last.right || 0), num(ctx.total, last.total || 0));
    /** Текст для батьків: назва гри, результат сесії і прогрес колоди — посилання йде окремим рядком. */
    const parentText = (kid) => {
      const c = cardNow(), lines = [kid ? T("Мамо, тату, подивіться, що в мене вийшло в «{0}»!", game.t) : T("Подивіться мій результат у «{0}»", game.t)];
      if (c.q) lines.push(T("Остання сесія: {0} правильних із {1}.", c.r || 0, c.q));
      if (c.total) lines.push(c.mp != null ? T("Тему вивчено на {0}% (карток на рівні «Майстер»: {1} з {2}).", c.mp, c.master || 0, c.total) : T("Вивчено до рівня «Майстер»: {0} з {1} карток.", c.master || 0, c.total));
      return lines.join("\n");
    };
    const withLink = (text, link) => text + "\n" + ZG.shortNow(link);
    /* заздалегідь отримуємо короткі посилання, щоб у месенджер пішло охайне «zgraya.org/?s=…» */
    function warm() { ZG.short(parentLink()); if (teen) ZG.short(dareLink()); }
    warm();

    if (teen) {
      $k("img").onclick = () => {
        const f = blob && fileOf(blob);
        if (canShareFile(f)) ZG.share(dareText(), dareLink(), [f]);
        else { ZG.$(".zc-save", root).hidden = false; ZG.copy(withLink(dareText(), dareLink())); img.scrollIntoView({ behavior: "smooth", block: "center" }); }
      };
      if ($k("dare")) $k("dare").onclick = () => ZG.share(dareText(), dareLink());
      $k("par").onclick = () => ZG.share(parentText(false), parentLink());
    } else {
      $k("kid").onclick = () => {
        const f = blob && fileOf(blob);
        ZG.share(parentText(true), parentLink(), canShareFile(f) ? [f] : undefined);
      };
    }
    const cp = $k("cp"); if (cp) cp.onclick = () => ZG.copy(withLink(dareText(), dareLink()));
    $k("rep").onclick = () => {
      const box = ZG.$(".zc-rep", root), txt = reportText(game, prog), lnk = reportLink(game, prog), sid = id + "-rep";
      box.hidden = false;
      box.innerHTML = `<p class="mute">${E(T("Надішли репетитору — він відкриє посилання, і звіт з’явиться в його кабінеті. Більше нічого про тебе не передається."))}</p>
        ${ZG.shareButtons(sid, txt, lnk, { noTelegram: game.cc !== "UA", main: T("Надіслати звіт") })}`;
      ZG.bindShare(sid, txt, lnk);
    };
  }

  /* ---------- код від батьків: 6 цифр під'єднують телефон дитини (кодів Pro немає з 27.12.2026) ---------- */
  function joinForm(onOk) {
    const id = "cf" + Math.random().toString(36).slice(2, 7);
    const html = `<div class="zc-code" id="${id}"><label class="f" for="${id}-i">${E(T("6 цифр від батьків"))}</label>
      <div class="zc-coderow"><input id="${id}-i" placeholder="000 000" inputmode="numeric" maxlength="7" autocomplete="off">
      <button class="btn sm" id="${id}-b">${E(T("Під'єднати"))}</button></div></div>`;
    const bind = () => {
      const b = document.getElementById(id + "-b"), i = document.getElementById(id + "-i"); if (!b) return;
      const go = async () => {
        b.disabled = true;
        const r = await ZG.pro.join(i.value);
        b.disabled = false;
        if (r && r.ok) { ZG.toast(ZG.pro.okText(ZG.pro.state()).filter((x, n) => !n || !ZG.pro.isPro()).join(". ")); ZG.haptic("success"); if (onOk) onOk(); }
        else if (r && r.error === "kept") ZG.toast(ZG.pro.errText(r));
        else { ZG.toast(ZG.pro.errText(r), true); ZG.haptic("error"); }
      };
      b.onclick = go; i.onkeydown = (e) => { if (e.key === "Enter") go(); };
    };
    return { html, bind };
  }
  /* Способи оплати. Поки оплату не підключено (ZG.PAY_LINKS порожні), кнопки — заглушка:
     показують «Оплата після завершення пробного періоду». */
  const PAY_METHODS = { UA: ["gpay", "apple", "liqpay", "card", "paypal"], EU: ["gpay", "apple", "card", "paypal", "liqpay"] };
  function payMethods(cc) {
    const list = PAY_METHODS[regionOf(cc)] || PAY_METHODS.EU;
    const apple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent || "");
    return apple ? ["apple"].concat(list.filter((m) => m !== "apple")) : list;
  }
  function payLabel(m) { return { gpay: "Google Pay", apple: "Apple Pay", liqpay: "LiqPay", card: T("Карткою"), paypal: "PayPal" }[m] || m; }
  function payButton(cc, label) {
    const reg = regionOf(cc);
    return `<div class="zc-paybox" data-cc="${E(reg)}">
      <button class="btn wide zc-pay" data-cc="${E(reg)}">${E(label)}</button>
      <div class="zc-methods" role="group" aria-label="${E(T("Спосіб оплати"))}" hidden>
        <p class="zc-paylbl mute">${E(T("Спосіб оплати"))}</p>
        <div class="zc-mgrid">${payMethods(reg).map((m) => `<button class="btn ghost sm zc-m zc-m-${m}" data-m="${m}">${E(payLabel(m))}</button>`).join("")}</div>
      </div>
      <div class="zc-paynote" hidden></div>
    </div>`;
  }
  function payNote(box) {
    const n = ZG.$(".zc-paynote", box), st = proStatus(), l = ZG.pro.trialLeft();
    let sub = "", trialBtn = false;
    if (st.on && st.trial) sub = T("Зараз Pro уже працює. Залишилось днів пробного періоду: {0}.", l);
    else if (st.on) sub = st.text;
    else if (st.used) sub = T("Оплату ще підключаємо. Поки що працює безкоштовна версія.");
    else { sub = T("Спершу 14 днів Pro безкоштовно — без картки й без списань. Пробний період відкриває дорослий після входу."); trialBtn = true; }
    n.innerHTML = `<p class="zc-paynote-h">${E(T("Оплата після завершення пробного періоду"))}</p><p class="mute">${E(sub)}</p>` +
      (trialBtn ? `<button class="btn alt sm zc-paytrial">${E(T("Почати пробний період"))}</button>` : "");
    n.hidden = false;
    const tb = ZG.$(".zc-paytrial", n);
    if (tb) tb.onclick = () => ZG.acctUI.tryTrial(() => payNote(box));
  }
  function bindPay(root) {
    ZG.$$(".zc-paybox", root).forEach((box) => {
      const main = ZG.$(".zc-pay", box), methods = ZG.$(".zc-methods", box);
      main.onclick = () => {
        const link = ZG.pro.payLink(box.dataset.cc);
        if (link) { window.open(link, "_blank", "noopener"); return; }
        methods.hidden = !methods.hidden;
        if (methods.hidden) ZG.$(".zc-paynote", box).hidden = true;
      };
      ZG.$$(".zc-m", box).forEach((b) => (b.onclick = () => {
        ZG.$$(".zc-m", box).forEach((x) => x.setAttribute("aria-pressed", x === b));
        ZG.store.set("zg2:paym", b.dataset.m);
        payNote(box);
      }));
    });
  }
  function proStatus() {
    const s = ZG.pro.state();
    if (s.until > ZG.now()) return { on: true, text: T("Pro активний до {0}", dateStr(s.until)) };
    const l = ZG.pro.trialLeft();
    if (l > 0) return { on: true, trial: true, text: T("Пробний період: залишилось днів — {0}", l) };
    if (l === 0) return { on: false, used: true, text: T("Пробний період уже використано") };
    return { on: false, text: "" };
  }

  /* ---------- сторінка батьків / друга (?card=) ---------- */
  function cardPage() {
    const app = ZG.$("#app");
    const card = ZG.dec(ZG.params.get("card"));
    if (!card || card.v !== 1) {
      ZG.setTheme(ZG.myTheme());
      app.innerHTML = `<div class="panel" data-route="card"><h2>${E(T("Посилання пошкоджене"))}</h2><p class="mute">${E(T("Попроси надіслати його ще раз."))}</p><a class="btn" href="./">${E(T("На головну"))}</a></div>`;
      return;
    }
    ZG._gOverride = card.gd === "m" || card.gd === "f" ? card.gd : "";  /* стать дитини з картки, не з пристрою батьків */
    const young = isYoung(card.ag), cc = card.cc || "XX", reg = regionOf(cc);
    ZG.setTheme(young ? "kids" : "space");
    const n = card.n || T("Гравець"), t = card.t || "";
    let did;
    if (card.kind === "boss") did = ZG.gt("Переміг боса теми «{0}» — це складна перевірка всієї колоди.", "Перемогла боса теми «{0}» — це складна перевірка всієї колоди.", "Бос теми «{0}» переможений — це складна перевірка всієї колоди.", t);
    else if (card.kind === "revenge") did = ZG.gt("Опрацював помилки зі справжньої контрольної з теми «{0}».", "Опрацювала помилки зі справжньої контрольної з теми «{0}».", "Помилки зі справжньої контрольної з теми «{0}» опрацьовано.", t);
    else if (card.kind === "sim") did = ZG.gt("Написав пробну контрольну з теми «{0}».", "Написала пробну контрольну з теми «{0}».", "Пробну контрольну з теми «{0}» написано.", t);
    else if (card.kind === "badge" && badgeName(card.badge)) did = ZG.gt("Отримав відзнаку «{0}» у грі «{1}».", "Отримала відзнаку «{0}» у грі «{1}».", "Нова відзнака «{0}» у грі «{1}».", badgeName(card.badge), t);
    else did = ZG.gt("Потренувався з теми «{0}».", "Потренувалася з теми «{0}».", "Тренування з теми «{0}» виконано.", t);
    let pct = +(card.mp != null ? card.mp : card.total ? Math.round((100 * (card.master || 0)) / card.total) : 0);
    pct = isFinite(pct) ? Math.max(0, Math.min(100, Math.round(pct))) : 0;
    const lines = [];
    if (card.q) lines.push(T("Остання сесія: {0} правильних із {1}.", card.r || 0, card.q));
    if (card.cg) lines.push(T("Виправлено карток, на яких раніше були помилки: {0}.", card.cg));
    lines.push(card.mp != null ? T("Тему вивчено на {0}% (карток на рівні «Майстер»: {1} з {2}).", card.mp, card.master || 0, card.total || 0)
      : T("Вивчено до рівня «Майстер»: {0} з {1} карток.", card.master || 0, card.total || 0));
    lines.push(T("Рейтинг знань {0} · ліга {1}", card.rating || 1000, leagueName(card.league)) + (card.dRating > 0 ? " · +" + card.dRating : ""));
    let simLine = "";
    if (card.sim && card.sim.pred != null) {
      const ex = examName(card.sim.ex);
      simLine = card.sim.real != null && card.sim.real !== ""
        ? T("Симулятор передбачав {0}, реальна оцінка — {1}.", gradeTxt(card.sim.pred, cc), gradeTxt(card.sim.real, cc))
        : T("Прогноз симулятора: {0}. Реальної оцінки ще немає.", gradeTxt(card.sim.pred, cc));
      if (ex) simLine = ex + ": " + simLine;
    }
    const reacts = card.weak ? [["help", T("Давай разом розберемо")], ["keep", T("Так тримати")], ["proud", T("Пишаюся")], ["respect", T("Респект!")]] : [["respect", T("Респект!")], ["proud", T("Пишаюся")], ["keep", T("Так тримати")], ["help", T("Давай разом розберемо")]];
    const plan = ZG.PLANS.family, st = proStatus();

    app.innerHTML = `<div class="zc-parent" data-route="card">
      <div class="panel zc-ph">
        <p class="pill">${E(T("Картка досягнення"))} · ${E(dateStr(card.ts))}</p>
        <h1>${E(card.weak ? T("{0} тренується", n) : T("{0} ділиться успіхом", n))}</h1>
        <div class="zc-prev zc-prev-p"><div class="zc-load">${E(T("Малюю картку…"))}</div><img alt="${E(T("Картка досягнення"))}" hidden></div>
      </div>
      <div class="panel">
        <h2>${E(T("Що зроблено"))}</h2>
        <p>${E(did)}</p>
        <ul class="zc-facts">${lines.map((l) => `<li>${E(l)}</li>`).join("")}${simLine ? `<li>${E(simLine)}</li>` : ""}</ul>
        <div class="bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
        <p class="mute zc-note">${E(T("Рейтинг і ліга показують, як дитина справляється із завданнями цієї гри, а не офіційну оцінку."))}</p>
      </div>
      <div class="panel zc-tip">
        <h3>${E(T("Як відреагувати"))}</h3>
        <ul>
          <li>${E(ZG.gt("Похваліть зусилля й наполегливість, а не «розумність»: «Бачу, ти добре попрацював».", "Похваліть зусилля й наполегливість, а не «розумність»: «Бачу, ти добре попрацювала».", "Похваліть зусилля й наполегливість, а не «розумність»: «Бачу, як добре ти попрацював(-ла)»."))}</li>
          <li>${E(T("Запропонуйте разом розібрати помилки — у грі є пояснення до кожної."))}</li>
          <li>${E(T("Краще не обіцяти подарунків чи грошей за оцінки: важливіше, щоб дитині було цікаво вчитися самій."))}</li>
        </ul>
        <div class="zc-react">${reacts.map(([k, l]) => `<button class="btn ${(card.weak ? k !== "help" : k === "help") ? "ghost" : ""}" data-r="${k}">${E(l)}</button>`).join("")}</div>
        <details class="zc-ackd"><summary class="mute small">${E(T("Гру задав репетитор? Підтвердьте йому, що бачили результат"))}</summary><button class="btn ghost wide sm" id="zc-ack">${E(T("Надіслати репетитору підтвердження"))}</button></details>
        ${card.gl ? `<a class="btn alt wide" id="zc-try" href="${E(ZG.link({ g: card.gl }))}">${E(T("Спробувати самому"))}</a>` : ""}
      </div>
      ${ZG.pro.isChild() ? "" : `<div class="panel zc-pro" id="zc-pro">
        <p class="pill">${E(T("Для батьків"))}</p>
        <h2>${E(T("Родина Pro"))}</h2>
        ${st.text ? `<p class="ok">${E(st.text)}</p>` : ""}
        <p class="zc-price"><b>${E(ZG.pro.price(reg))}</b> <span class="mute">${E(T("або {0}", reg === "UA" ? plan.yearUA : plan.yearEU))}</span></p>
        ${st.on || st.used ? "" : `<p class="zc-free">${E(T("14 днів безкоштовно"))}</p>`}
        <ul class="zc-perks">${perkList()}</ul>
        ${payButton(reg, T("Оформити Pro"))}
        <p class="mute zc-legal">${E(T("Без реклами й лутбоксів. Скасування будь-коли."))} <a href="#pro">${E(T("Усі тарифи"))}</a> · <a href="#legal">${E(T("Умови й конфіденційність"))}</a></p>
      </div>`}
    </div>`;
    bindPay(app);
    const img = ZG.$(".zc-prev-p img"), load = ZG.$(".zc-prev-p .zc-load");
    render(card).then((b) => { img.src = URL.createObjectURL(b); img.hidden = false; load.hidden = true; }, () => { load.textContent = T("Не вдалося намалювати картку"); });

    let react = "";
    const tryUrl = card.gl ? ZG.link({ g: card.gl }) : "";
    if (tryUrl) ZG.short(tryUrl);
    const msg = (k) => ({
      respect: T("Респект! Бачу твій результат у «{0}». Круто!", t),
      proud: ZG.gt("Пишаюся тобою! Видно, що ти добре попрацював над грою «{0}».", "Пишаюся тобою! Видно, що ти добре попрацювала над грою «{0}».", "Пишаюся тобою! Видно, як добре ти попрацював(-ла) над грою «{0}».", t),
      keep: T("Так тримати! Твоя праця над грою «{0}» помітна.", t),
      help: T("Давай разом розберемо складні питання з «{0}»? Я поруч.", t),
    }[k]);
    ZG.$$("[data-r]", app).forEach((b) => (b.onclick = () => {
      react = b.dataset.r;
      ZG.$$("[data-r]", app).forEach((x) => x.setAttribute("aria-pressed", x === b));
      ZG.share(msg(react), tryUrl || undefined);
    }));
    ZG.$("#zc-ack").onclick = () => {
      const ack = { v: 1, gid: card.gid || (card.gl ? ZG.hash(card.gl) : ""), t, n, ts: ZG.now(), react: react || "respect" };
      ZG.share(T("Батьки переглянули результат: {0}, тема «{1}».", n, t) + "\n" + T("Відкрити в кабінеті репетитора:"), ZG.link({ ack: ZG.enc(ack) }));
    };
  }
  function perkList() {
    const p = [T("Симулятор контрольної з прогнозом оцінки"), T("Порівняння з реальною оцінкою і реванш"), T("Боси і спідран"), T("Персональна шпаргалка з твоїми помилками")];
    return p.map((x) => `<li>${E(x)}</li>`).join("");
  }

  /* ---------- тарифи (#pro) ---------- */
  function guessRegion() {
    const saved = ZG.store.get("zg2:region", "");
    if (saved === "UA" || saved === "EU") return saved;
    /* країна навчання з профілю важливіша за часовий пояс (12.12.2026) */
    try { const cc = (ZG.profile.get() || {}).cc; if (cc && ZG.COUNTRIES && ZG.COUNTRIES[cc]) return cc === "UA" ? "UA" : "EU"; } catch (e) {}
    try { if (/Kiev|Kyiv|Zaporozhye|Uzhgorod|Simferopol/.test(Intl.DateTimeFormat().resolvedOptions().timeZone)) return "UA"; } catch (e) {}
    return ZG.lang === "uk" ? "UA" : "EU";
  }
  function proPage() {
    const app = ZG.$("#app"), reg = guessRegion(), F = ZG.PLANS.family, st = proStatus(), child = ZG.pro.isChild(); /* дитині — без цін, оплати й входу (рішення власника 20.12) */
    if (!document.body.dataset.theme || !ZG.THEMES[document.body.dataset.theme]) ZG.setTheme(ZG.myTheme());
    const cf = joinForm(() => proPage()), want = st.on ? "" : ZG.wantTheme.get(); /* want — Pro-стиль, з якого сюди прийшли (28.12) */
    const yes = `<span class="zc-y" aria-label="${E(T("так"))}">✓</span>`, no = `<span class="zc-n" aria-label="${E(T("ні"))}">—</span>`;
    const rows = [
      [T("Ігри з фото аркуша"), T("3 на тиждень"), T("30 на місяць")], [T("Пристрої в родині"), "2", "5"],
      [T("Створення ігор зі свого матеріалу"), 1, 1], [T("Тренування з поясненнями"), 1, 1], [T("Рівні майстерності"), 1, 1], [T("Виклик другу"), 1, 1],
      [T("Картки досягнень"), 1, 1], [T("Рейтинг і ліги"), 1, 1], [T("Шпаргалка на одну сторінку"), 1, 1], [T("{0} ігрових стилів", ZG.FREE_THEMES.length), 1, 1],
      [T("Симулятор контрольної + порівняння з реальною оцінкою + реванш"), 0, 1], [T("Боси теми"), 0, 1], [T("Спідран"), 0, 1],
      [T("Персональна шпаргалка з твоїми помилками"), 0, 1], [T("Ще {0} стилів у дусі улюблених ігор", Math.max(0, Object.keys(ZG.THEMES).length - ZG.FREE_THEMES.length)), 0, 1],
    ];
    const faq = [
      [T("Чи потрібен дитині акаунт?"), T("Ні. Без реєстрації, пошти й телефону. Дитина обирає нік без особистих даних.")],
      [T("Навіщо дорослому входити?"), T("Щоб пробний період і Pro трималися за вами, а не за браузером: очищення браузера чи новий телефон нічого не губить. Вхід через Google або Telegram, без пароля. Ми не зберігаємо ні пошти, ні імені.")],
      [T("Де зберігаються дані?"), T("Прогрес і оцінки зберігаються лише на пристрої дитини. Батькам чи репетитору вони потрапляють, тільки коли дитина сама надсилає картку чи звіт.")],
      [T("Як скасувати?"), T("Будь-коли, у сервісі оплати. Доступ залишається до кінця оплаченого періоду. Ваші права споживача зберігаються повністю.")],
      [T("Чи є реклама або внутрішні покупки?"), T("Ні. Без реклами, без лутбоксів і без віртуальної валюти за гроші.")],
      [T("Що буде після пробного періоду?"), T("Pro-функції просто вимкнуться. Автоматичного списання немає: пробний період не вимагає картки.")],
    ];
    app.innerHTML = `<div class="zc-propage" data-route="pro"><div class="cr-top"><button class="btn ghost sm" id="pr-back">← ${E(T("Назад"))}</button></div>
      <div class="panel zc-hero">
        <h1>${E(child ? T("Що дає Pro") : T("Тарифи"))}</h1>
        <p class="mute">${E(T("Базове навчання безкоштовне. Pro додає перевірку перед контрольною."))}</p>
        ${child ? "" : `<div class="seg" id="zc-reg" role="group" aria-label="${E(T("Регіон оплати"))}"><button data-g="UA" aria-pressed="${reg === "UA"}">${E(T("Україна, грн"))}</button><button data-g="EU" aria-pressed="${reg === "EU"}">${E(T("ЄС, €"))}</button></div>`}
        ${st.on ? "" : `${want ? `<p class="zc-want"><span class="sw sw-${E(want)}" aria-hidden="true"></span> ${E(T("Стиль «{0}» — у Pro.", T(ZG.THEMES[want])))}</p>` : ""}<button type="button" class="btn alt sm zc-free-back" id="pr-free">${E(T("Залишитися на безкоштовній"))}</button>`}
        <div class="zc-status">${st.text && ZG.pro.who() !== "adult" ? `<p class="${st.on ? "ok" : "mute"}">${E(st.text)}</p>` : ""}</div>
        ${child ? "" : ZG.acctUI.panel("zc-acct")}
      </div>
      ${child ? (st.on ? "" : `<div class="panel">${ZG.pro.who() === "kid" ? `<p class="ok"><b>${E(T("Цей пристрій під'єднано до батьків"))}</b></p><p class="mute">${E(T("Pro запрацює тут, щойно його ввімкнуть батьки."))}</p>` : parentsBox()}</div>`) : `<div class="panel zc-plan zc-plan-main">
        <p class="pill">${E(T("Для батьків"))}</p>
        <h2>${E(T("Родина Pro"))}</h2>
        <p class="zc-price"><b>${E(reg === "UA" ? F.priceUA : F.priceEU)}</b></p>
        <p class="mute">${E(T("або {0}", reg === "UA" ? F.yearUA : F.yearEU))}</p>
        <ul class="zc-perks">${perkList()}</ul>
        ${payButton(reg, T("Оформити Pro"))}
      </div>
      <a class="panel zc-tutor" href="#teacher" id="zc-tutor"><b>${E(T("Ви репетитор?"))}</b>
        <span>${E(T("Кабінет репетитора безкоштовний: групи учнів, спільне ДЗ, приватні колоди під ваш підручник чи НМТ і звіт про кожного учня."))}</span></a>`}
      <div class="panel">
        <h2>${E(T("Безкоштовно чи Pro"))}</h2>
        <div class="scroll"><table class="zc-table"><thead><tr><th></th><th>${E(T("Безкоштовно"))}</th><th>Pro</th></tr></thead>
        <tbody>${rows.map(([n, a, b]) => `<tr><td>${E(n)}</td><td>${typeof a === "string" ? E(a) : a ? yes : no}</td><td>${typeof b === "string" ? E(b) : b ? yes : no}</td></tr>`).join("")}</tbody></table></div>
      </div>
      ${ZG.pro.who() === "adult" ? "" : `<div class="panel" id="zc-join"><h2>${E(T("Код від батьків"))}</h2><p class="mute small">${E(T("Батьки бачать його у себе: «Pro» → «Додати пристрій дитини»."))}</p>${cf.html}</div>`}
      <div class="panel zc-faq"><h2>${E(T("Питання й відповіді"))}</h2>
        ${(child ? [faq[2], faq[4]] : faq).map(([q, a]) => `<details><summary>${E(q)}</summary><p>${E(a)}</p></details>`).join("")}
        <p class="mute zc-legal"><a href="#legal">${E(T("Умови користування й політика конфіденційності"))}</a></p>
      </div>
    </div>`;
    { const bk = ZG.$("#pr-back"); if (bk) bk.onclick = () => ZG.leaveSection(); }
    { const fr = ZG.$("#pr-free"); if (fr) fr.onclick = () => { ZG.wantTheme.clear(); ZG.leaveSection(); }; }
    { const tu = ZG.$("#zc-tutor"); if (tu) tu.onclick = (e) => { e.preventDefault(); if (ZG.creator && ZG.creator.nav) ZG.creator.nav("teacher"); else ZG.go("teacher"); }; }
    cf.bind(); bindPay(app);
    sig = proSig();
    ZG.$$("#zc-reg [data-g]").forEach((b) => (b.onclick = () => { ZG.store.set("zg2:region", b.dataset.g); proPage(); }));
    if (!child) ZG.acctUI.render("zc-acct", () => proPage());
    if (sessionStorage.getItem("zg:acct-focus")) { sessionStorage.removeItem("zg:acct-focus"); const ac = ZG.$("#zc-acct"); if (ac) setTimeout(() => ac.scrollIntoView({ behavior: "smooth", block: "center" }), 80); }
  }

  /* ---------- paywall ---------- */
  /* onOk — що зробити, коли Pro відкрито (пробний період або код від батьків); без нього — повернення на гру/головну */
  function paywall(el, feature, game, onOk) {
    if (!el) return;
    const titles = { sim: T("Симулятор контрольної"), boss: T("Бос теми"), speed: T("Спідран"), themes: T("Ігрові стилі") };
    const descs = {
      sim: T("Пробна контрольна з прогнозом оцінки, порівняння з реальною оцінкою і реванш над помилками."),
      boss: T("Фінальна перевірка всієї теми. Перемогти можна, лише знаючи матеріал."),
      speed: T("Уся колода на час — і твій привид поруч."),
      themes: T("Ще {0} стилів у дусі улюблених ігор", Math.max(0, Object.keys(ZG.THEMES).length - ZG.FREE_THEMES.length)),
    };
    const st = proStatus(), id = "pw" + Math.random().toString(36).slice(2, 7), adult = ZG.pro.who() === "adult", child = ZG.pro.isChild();
    if (st.on) { el.innerHTML = `<div class="zc-pw"><p class="ok">${E(st.text)}</p></div>`; return; }
    const back = () => (onOk ? onOk() : ZG.go(location.search.includes("g=") ? "play" : "home"));
    const cf = joinForm(back);
    el.innerHTML = `<div class="zc-pw" id="${id}">
      <p class="zc-pw-tag">Pro</p>
      <h3>${E(titles[feature] || T("Функція Pro"))}</h3>
      <p class="mute">${E(descs[feature] || "")}</p>
      <p>${E(adult ? (st.used ? T("Це в Pro. Пробний період уже використано.") : T("Це в Pro. Можна спробувати 14 днів безкоштовно — без оплати.")) : T("Це в Pro."))}</p>
      <div class="zc-pw-btns">
        ${adult && !st.used ? `<button class="btn" data-p="trial">${E(T("Спробувати 14 днів безкоштовно"))}</button>` : ""}
        ${!child ? `<a class="btn${adult ? " ghost" : ""} sm" href="${E(ZG.base)}#pro">${E(T("Тарифи"))}</a>` : `<button class="btn" data-p="par">${E(T("Pro відкривають батьки"))}</button>`}
        ${adult ? "" : `<button class="btn ghost sm" data-p="code">${E(T("Код від батьків"))}</button>`}
      </div>
      <div class="zc-pw-par" hidden>${parentsBox()}</div>
      <div class="zc-pw-code" hidden>${cf.html}</div>
    </div>`;
    const root = document.getElementById(id), q = (k) => ZG.$('[data-p="' + k + '"]', root);
    const tb = q("trial");
    if (tb) tb.onclick = () => ZG.acctUI.tryTrial(back);
    if (q("par")) q("par").onclick = () => { ZG.$(".zc-pw-par", root).hidden = false; q("par").hidden = true; };
    if (q("code")) q("code").onclick = () => { ZG.$(".zc-pw-code", root).hidden = false; cf.bind(); q("code").hidden = true; };
  }

  /* Нейтральний блок для дитини (20.12.2026): без цін і без закликів купити чи просити купити.
     Батьки самі сканують QR (сторінка для батьків з умовами) або пишуть у Telegram-бот. */
  const PARENT_BOT = "https://t.me/zgraya_org_bot";
  function parentsBox() {
    const url = ZG.base + "#pro", qr = ZG.qr ? ZG.qr(url, 3) : "";
    return `<div class="zc-par">
      <p><b>${E(T("Pro відкривають батьки"))}</b></p>
      <p class="mute">${E(T("Вирішують дорослі. Якщо їм буде цікаво, вони відкриють сторінку для батьків за цим кодом на своєму телефоні."))}</p>
      ${qr ? `<img class="zc-par-qr" src="${qr}" alt="${E(T("QR-код сторінки для батьків"))}">` : ""}
      <p class="mute small">${E(T("Або в Telegram: {0}", "@zgraya_org_bot"))} · <a href="${PARENT_BOT}" target="_blank" rel="noopener">t.me/zgraya_org_bot</a></p>
      <p class="mute small">${E(T("Коли батьки під'єднають твій телефон, вони покажуть QR або 6 цифр. Їх вводять у полі «Код від батьків»."))}</p>
      <p class="mute small">${E(T("А ти тим часом грай: усе головне працює безкоштовно."))}</p>
    </div>`;
  }
  ZG.parentsBox = parentsBox;
  /* батьки ввімкнули Pro, поки в дитини відкрито «Що дає Pro», — показуємо одразу (26.12) */
  const proSig = () => ZG.pro.who() + ZG.pro.isPro();
  let sig = "";
  document.addEventListener("zg:pro", () => { if (ZG.curRoute === "pro" && ZG.pro.isChild() && proSig() !== sig) proPage(); });

  ZG.cards = { mount, buildCard, render, reportText, reportLink, dareLink: dareLinkOf };
  ZG.paywall = paywall;
  ZG.route("card", cardPage);
  ZG.route("pro", proPage);
})();
