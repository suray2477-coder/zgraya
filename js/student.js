/* Зграя 2 — модуль учня: маршрут "play" (хаб гри, режими, екран питання, підсумок).
   Залежить лише від window.ZG (core.js). Необов'язкові модулі: ZG.cards, ZG.paywall. */
(function () {
  "use strict";
  const ZG = window.ZG;
  if (!ZG) return;
  const E = (s) => ZG.esc(s);
  if (!ZG.gt) ZG.gt = function (m, f, n) { const a = [n || m].concat([].slice.call(arguments, 3)); return ZG.t.apply(null, a); };
  const app = () => ZG.$("#app");

  /* ---------- стан модуля ---------- */
  let G = null;          // гра
  let P = null;          // прогрес
  let KEYS = [];         // унікальні ключі карток
  let BY = {};           // ключ → пара
  let onEnter = null;    // дія для Enter на поточному екрані
  let tick = null;       // таймер спідрану/виклику
  const ui = { themeOpen: false, pay: "" };
  let GS = null;         // відкриті налаштування гри: { close, after }

  /* ---------- навігація всередині гри ----------
     Раунд, підсумок, симулятор, рівняння — «підекрани» меню гри. Входячи в них, додаємо запис в історію,
     тож кнопка «Назад» телефона/браузера і «← До меню гри» ведуть у меню гри, а не з сайту.
     Незавершений раунд (крім спідрану, симулятора й виклику на час) зберігається й продовжується з меню гри. */
  /* після F5 у раунді запис «підекрана» лишається в історії — підхоплюємо його, інакше перше «Назад» нічого не робить (26.12) */
  let inSub = !!(history.state && history.state.zgsub), skipPop = false, onSubExit = null;
  /** Час для вимірювань (таймери, секундомір, захист від подвійного тапу): не залежить від переведення годинника пристрою (26.12). */
  const mono = () => performance.now();
  const wallMs = (S) => (S.m0 != null ? mono() - S.m0 : Math.max(0, ZG.now() - S.t0));
  const voiceOn = () => !ZG.sound || ZG.sound.isEnabled(); /* «Звук вимкнено» вимикає й автоматичну озвучку; 🔊 вручну працює завжди (26.12) */
  function enterSub() { if (inSub) return; inSub = true; try { history.pushState({ zgsub: 1 }, "", location.href); } catch (e) {} }
  function leaveSub() { if (!inSub) return; inSub = false; onSubExit = null; if (history.state && history.state.zgsub) { skipPop = true; history.back(); } }
  window.addEventListener("popstate", (e) => {
    if (skipPop) { skipPop = false; return; }
    /* «Назад» при відкритих налаштуваннях гри закриває лише їх, а раунд лишається */
    if (GS) { GS.close(); if (inSub && !(e.state || {}).zgsub) { inSub = false; enterSub(); return; } }
    const q = new URLSearchParams(location.search);
    if (!q.get("g")) return;
    const stt = e.state || {};
    if (q.get("sheet") && ZG.routes.sheet && ZG.curRoute !== "sheet") { inSub = false; ZG.params = q; return ZG.go("sheet"); }
    if (!q.get("sheet") && ZG.curRoute === "sheet") { ZG.params = q; return ZG.go("play"); }
    if (ZG.curRoute === "play" && inSub && !stt.zgsub) { inSub = false; const f = onSubExit || hub; onSubExit = null; f(); }
  });
  const RUNKEY = () => "zg2:run:" + G.id;
  const pausable = (S) => !S.cfg.speed && !S.cfg.sim && !S.cfg.timer;
  /** Картка, на яку вже відповіли, але «Далі» ще не натиснули, — пройдена: після F5 чи виходу продовжуємо з наступної (23.12). */
  const nextI = (S) => S.i + (S.cur && S.cur.it === S.queue[S.i] && (S.cur.done || S.cur.retry) ? 1 : 0);
  function saveRun(S) {
    if (!pausable(S)) return;
    try { ZG.store.set(RUNKEY(), { v: 1, ts: ZG.now(), cfg: S.cfg, mode: S.mode, queue: S.queue, planned: S.planned, i: nextI(S), right: S.right, total: S.total, streak: S.streak, best: S.best,
      t0: S.t0, ms: Math.round(wallMs(S)), r0: S.r0, lv0: S.lv0, wrong: S.wrong, log: S.log, retries: S.retries, lives: S.lives, hp: S.hp, hpMax: S.hpMax, dead: !!S.dead }); } catch (e) {}
  }
  function dropRun() { if (G) ZG.store.del(RUNKEY()); }
  function loadRun() {
    const r = G ? ZG.store.get(RUNKEY(), null) : null;
    if (!r) return null;
    if (typeof r !== "object" || r.v !== 1 || ZG.now() - r.ts > 7 * ZG.DAY || !Array.isArray(r.queue) || !r.queue.length || r.i > r.queue.length || r.queue.some((x) => !x || !BY[x.k])) { dropRun(); return null; }
    /* дані зі сховища/?imp= не довіряємо: числа — у межі, режим — лише відомий формат */
    const N = (v, lo, hi) => { v = +v; return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0; };
    ["i", "right", "total", "streak", "best", "t0", "r0", "lv0", "lives", "hp", "hpMax", "retries", "ms"].forEach((k) => { if (r[k] != null && typeof r[k] !== "object") r[k] = N(r[k], 0, 4e12); });
    if (typeof r.mode !== "string" || !/^[a-z]{1,12}$/.test(r.mode)) { dropRun(); return null; }
    if (r.i < 0 || r.i !== Math.floor(r.i)) { dropRun(); return null; }
    r.dead = r.dead === true;
    return r; /* i === довжині черги: відповіли на все, лишився підсумок */
  }
  function resumeRun() {
    const r = loadRun(); if (!r) return hub();
    clearTick(); clearBanners();
    const S = Object.assign({ dRating: 0, penalty: 0, activeMs: 0, qStart: 0, paused: true, dead: false, flash: null, lastOk: {} }, r);
    S.m0 = mono() - (S.ms != null ? S.ms : Math.max(0, S.ts - S.t0)); delete S.v; delete S.ts; delete S.ms;
    S.cfg = Object.assign({}, S.cfg); applyDiff(S.cfg); /* складність могли змінити в меню гри, поки раунд стояв на паузі */
    if (!Array.isArray(S.log)) S.log = [];
    S.log.forEach((x) => { if (x && BY[x.k]) S.lastOk[x.k] = !!x.ok; }); /* «спіймано» у «Втікачах» рахує й відповіді до паузи */
    liveS = S; /* закрили вкладку після «Продовжити» — теж «кинули раунд» */
    renderQ(S);
  }
  /** Вихід із раунду: звичайний раунд — на паузу (продовжиш із меню), на час — завершити з підсумком. */
  function exitRound(S) {
    clearTick();
    liveS = null;
    if (pausable(S)) { if (S.total) courseEv("quit", S.total, false, S.stage); if (S.total) saveRun(S); return hub(); } /* кинули раунд: n — скільки відповідей встигли дати */
    if (S.total && !S.cfg.sim) finish(S, true); else hub();
  }
  /** «← Мої ігри»: якщо гру відкрили з головної — назад туди (зі збереженою прокруткою), інакше — на головну. */
  function goLib() { if (courseAsk(goLib0)) return; courseEv("leave", P && P.sessions ? P.sessions.length : 0); goLib0(); }
  function goLib0() {
    { const c = ccNow(); if (c) { location.href = ZG.course.link(c.d); return; } } /* гра з курсу — назад на сторінку курсу */
    let fromHome = false;
    try { const u = new URL(document.referrer); fromHome = u.origin === location.origin && u.pathname === location.pathname && !u.searchParams.get("g") && !u.hash; } catch (e) {} /* з #create («Грати зараз») — на головну, а не назад у творець */
    if (fromHome && history.length > 1) history.back(); else location.href = ZG.base;
  }

  /* ---------- Курс (15.12.2026, рішення власника) ----------
     Гра курсу (G.kc): одна гра з обраних тем курсу, теми — етапи. Раунд «Тренування» бере картки поточного етапу
     (плюс трохи карток попередніх етапів на повтор); етап пройдено, коли 80% його карток — щонайменше «Майже знаю».
     Тема курсу, відкрита окремо: смужка курсу й «Грати весь курс». Налаштування курсу (рівень, карток за раунд) діють і там, і там.
     При виході з гри курсу — «Далі може бути цікаво — хочеш продовжити?» (раз на добу). Події — ZG.course.ev (лише після згоди). */
  let CC = null, ccFor = "", autoGo = false;
  const STAGE_OK = 0.8;
  /** Контекст курсу для поточної гри: { d, game:true } для гри курсу, { d, i } для окремої теми; звірений з наборами курсу. */
  function courseCtx(cb) {
    if (!ZG.course || !G) return;
    const gid = G.id;
    if (CC && ccFor === gid) return cb(CC);
    if (G.kc) {
      const d0 = ZG.course.dir(String(G.kc)); if (!d0) return;
      ZG.course.load(d0, () => { if (!G || G.id !== gid) return; const d = ZG.course.isGame(G); if (!d) return; CC = { d, game: true }; ccFor = gid; mergeBest(d); cb(CC); });
      return;
    }
    const c = ZG.course.of(gid); if (!c) return;
    /* ks із посилання приймаємо, лише якщо тема курсу справді ця гра (захист від підробленого ks) */
    ZG.course.load(c.d, () => { if (G && G.id === gid && ZG.course.check(gid, c)) { CC = { d: c.d, i: c.i }; ccFor = gid; mergeBest(c.d); cb(CC); } });
  }
  const ccNow = () => (CC && G && ccFor === G.id ? CC : null);
  /** Прогрес карток з інших ігор курсу (тема окремо ↔ гра курсу): беремо вищий рівень, щоб не вчити вивчене вдруге. */
  function mergeBest(d) {
    const best = ZG.course.bestCards(d); let ch = false;
    KEYS.forEach((k) => { const b = best[k], c = P.cards[k]; if (b && (!c || b.lvl > c.lvl)) { P.cards[k] = Object.assign({}, b); ch = true; } });
    if (ch) ZG.progress.save(G.id, P);
  }
  /** Етапи гри курсу: [{ j, ti — номер теми курсу, t — назва, keys }]. */
  function stages() {
    if (!G || !G.kc || !Array.isArray(G.h)) return [];
    const h = G.h.filter((x) => Array.isArray(x) && x[0] >= 0 && x[0] < G.p.length).sort((a, b) => a[0] - b[0]);
    return h.map((x, j) => { const end = j + 1 < h.length ? h[j + 1][0] : G.p.length; const keys = uniq(G.p.slice(x[0], end).map(ZG.cardKey));
      return { j, ti: Array.isArray(G.ki) ? G.ki[j] : j, t: String(x[1] || ""), keys }; });
  }
  const stagePct = (s) => (s.keys.length ? s.keys.filter((k) => lvl(k) >= 2).length / s.keys.length : 1);
  /** Поточний етап: перший не пройдений; усі пройдені — останній. */
  function curStage() {
    const ss = stages(), c = ccNow(), dn = c ? ZG.course.doneList(c.d) : [];
    return ss.find((s) => stagePct(s) < STAGE_OK && dn.indexOf(s.ti) < 0) || ss[ss.length - 1] || null;
  }
  const stageOk = (s) => { const c = ccNow(); return stagePct(s) >= STAGE_OK || !!(c && ZG.course.doneList(c.d).indexOf(s.ti) >= 0); };
  /** Подія курсу для поточної гри (лише звірений курс). Для гри курсу route — тема поточного етапу. */
  function courseEv(kind, n, first, ti) { const c = ccNow(); if (!c) return; ZG.course.ev(kind, c.d, ti != null ? ti : c.game ? (curStage() || {}).ti : c.i, n, first); }
  /** Налаштування курсу для «Тренування» (рівень, карток за раунд) або null, якщо гра не з курсу. */
  function courseSet() { const c = ccNow(); return c ? ZG.course.settings(c.d) : null; }
  const started = () => !!(P && P.sessions && P.sessions.length);
  function courseStrip(sel, end, R) {
    courseCtx((c) => {
      const box = ZG.$(sel); if (!box) return;
      const lib = ZG.$("#s-lib"); if (lib) lib.textContent = "← " + ZG.t("До курсу");
      const st = ZG.course.stat(c.d, c.game ? G.ki : null), nm = ZG.t(c.d.name), share = `<button type="button" class="btn ghost" data-crs="share">↗ ${E(ZG.t("Поділитися курсом"))}</button>`;
      const allA = `<a class="btn ghost" data-crs="all" href="${E(ZG.course.link(c.d))}">${E(ZG.t("Усі ігри курсу"))}</a>`;
      let body = "", fbTi = c.i;
      if (c.game) {
        const ss = stages(), cur = curStage(), pc = cur ? Math.round(stagePct(cur) * 100) : 100, done = ss.filter(stageOk).length, all = done >= ss.length;
        fbTi = R && R.stage != null ? R.stage : cur ? cur.ti : null;
        body = `${R && R.stageUp ? `<p class="s-crs-up">🎉 ${E(all ? ZG.t("Усі етапи курсу пройдено!") : ZG.t("Етап пройдено! Далі — етап {0}.", cur.j + 1))}</p>` : ""}
          <p class="s-crs-nx">${cur && !all ? `${E(ZG.t("Етап {0} з {1}", cur.j + 1, ss.length))}: <b>${E(cur.t)}</b> <span class="mute">· ${E(ZG.t("вивчено {0}%, треба {1}%", pc, Math.round(STAGE_OK * 100)))}</span>` : all ? E(ZG.t("Усі етапи пройдено. Повторюй, щоб не забулося.")) : ""}</p>
          <div class="s-stages" aria-label="${E(ZG.t("Пройдено етапів: {0} з {1}", done, ss.length))}">${ss.map((s) => `<i class="${stageOk(s) ? "ok" : cur && s.j === cur.j ? "cur" : ""}" title="${E(s.t)}"></i>`).join("")}</div>
          <div class="row">${allA}${share}</div>`;
      } else {
        body = `<p class="mute s-crs-nx">${E(ZG.t("Ця гра — тема {0} курсу. Увесь курс — одна гра з етапами.", c.i + 1))}</p>
          <div class="row"><button type="button" class="btn${end ? "" : " ghost"}" data-crs="play">▶ ${E(ZG.t("Грати весь курс"))}</button>${allA}${share}</div>`;
      }
      box.innerHTML = `<div class="${end ? "s-crs s-crs-end" : "panel s-crs"}"><div class="s-kicker">📚 ${E(ZG.t("Курс «{0}»", nm))}</div>
        ${ZG.course.barHTML(st)}${body}
        ${end && fbTi != null && !(ZG.store.get("zg2:crs:fb", {}) || {})[c.d.id + "." + fbTi] ? `<div class="s-crs-fb" role="group" aria-label="${E(ZG.t("Тема була цікава?"))}"><span>${E(ZG.t("Тема була цікава?"))}</span><button type="button" class="btn ghost sm" data-like="1" aria-label="${E(ZG.t("Так, цікава"))}">👍</button><button type="button" class="btn ghost sm" data-like="0" aria-label="${E(ZG.t("Ні, не дуже"))}">👎</button></div>` : ""}</div>`;
      const pb = box.querySelector('[data-crs="play"]'); if (pb) pb.onclick = () => { snd("ui_click"); ZG.course.play(c.d, "play_topic", c.i); };
      /* «Тема цікава?» — один тап, один раз на тему: прямий сигнал, які теми подобаються */
      const fb = box.querySelector(".s-crs-fb");
      if (fb) fb.querySelectorAll("[data-like]").forEach((b) => b.onclick = () => {
        const m = ZG.store.get("zg2:crs:fb", {}) || {}; m[c.d.id + "." + fbTi] = b.dataset.like; ZG.store.set("zg2:crs:fb", m);
        ZG.course.ev(b.dataset.like === "1" ? "like" : "dislike", c.d, fbTi);
        fb.innerHTML = `<span class="mute">${E(ZG.t("Дякуємо! Це допоможе зробити курс кращим."))}</span>`;
      });
      box.querySelector('[data-crs="share"]').onclick = () => ZG.course.share(c.d);
      /* «Вчитися і грати» для курсу (go=1): одразу раунд «Тренування» з налаштуваннями курсу */
      if (!end && autoGo) { autoGo = false; startMode("train"); }
    });
  }
  /** Вибір карток для «Тренування» в курсі: n — з налаштувань; у грі курсу — картки поточного етапу + до 30% повтору попередніх. */
  function coursePick(cs) {
    const c = ccNow(), n0 = cs.n;
    if (!c || !c.game) return pickTrain(n0);
    const cur = curStage(); if (!cur) return pickTrain(n0);
    const prev = stages().filter((s) => s.j < cur.j).flatMap((s) => s.keys).filter((k) => ZG.mastery.isDue(st(k)) || ZG.mastery.isRunaway(st(k)));
    const nRev = Math.min(prev.length, Math.floor(n0 * 0.3));
    const main = pickTrain(n0 - nRev, cur.keys), rev = pickTrain(nRev, prev);
    return ZG.shuf(main.concat(rev));
  }
  /** «Далі може бути цікаво — хочеш продовжити?» при виході з гри курсу. Лише якщо вже грали й є наступний етап; не частіше разу на добу. */
  function courseAsk(go) {
    if (document.getElementById("crs-ov") || !started()) return false;
    const c = ccNow(); if (!c || !c.game || ZG.course.snoozed(c.d)) return false;
    try { if (sessionStorage.getItem("zg:crsask:" + c.d.id)) return false; sessionStorage.setItem("zg:crsask:" + c.d.id, "1"); } catch (e) {}
    const ss = stages(), cur = curStage(); if (!cur || ss.filter(stageOk).length >= ss.length) return false;
    const nx = ss[cur.j + 1], low = stagePct(cur) < 0.3;
    const back = document.activeElement;
    const ov = document.createElement("div"); ov.id = "crs-ov"; ov.className = "fb-ov";
    const txt = low ? ZG.t("Далі — етап {0}: «{1}».", cur.j + 1, cur.t) : nx ? ZG.t("Ще трохи на етапі {0} — і відкриється етап {1}: «{2}».", cur.j + 1, nx.j + 1, nx.t) : ZG.t("Ще трохи — і останній етап «{0}» пройдено.", cur.t);
    ov.innerHTML = `<div class="panel fb-box crs-box" role="dialog" aria-modal="true" aria-labelledby="crs-h" aria-describedby="crs-d">
      <h2 id="crs-h">✨ ${E(ZG.t("Далі може бути цікаво"))}</h2>
      <p id="crs-d">${E(txt)} ${E(ZG.t("Хочеш продовжити?"))}</p>
      ${ZG.course.barHTML(ZG.course.stat(c.d, G.ki))}
      <div class="fb-act"><button type="button" class="btn ghost" id="crs-no">${E(ZG.t("Не зараз"))}</button><button type="button" class="btn" id="crs-yes">▶ ${E(ZG.t("Так, продовжити"))}</button></div></div>`;
    document.body.appendChild(ov);
    /* Esc і тап повз вікно — просто закрити й лишитися в грі (без приглушення); «Не зараз» — вийти й не питати добу */
    const stay = () => { close(); try { back && back.focus(); } catch (x) {} };
    const key = (e) => { if (e.key === "Escape") { e.preventDefault(); stay(); } else if (e.key === "Tab") { const f = [ov.querySelector("#crs-no"), ov.querySelector("#crs-yes")]; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + 1) % 2].focus(); } };
    const close = () => { document.removeEventListener("keydown", key, true); ov.remove(); };
    ov.querySelector("#crs-no").onclick = () => { ZG.course.snooze(c.d); close(); ZG.course.ev("ask_no", c.d, cur.ti, Math.round(stagePct(cur) * 100)); go(); };
    ov.querySelector("#crs-yes").onclick = () => { close(); ZG.course.ev("ask_yes", c.d, cur.ti, Math.round(stagePct(cur) * 100)); startMode("train"); };
    ov.addEventListener("click", (e) => { if (e.target === ov) stay(); });
    document.addEventListener("keydown", key, true);
    setTimeout(() => { try { ov.querySelector("#crs-yes").focus(); } catch (e) {} }, 30);
    return true;
  }
  /* закрили вкладку посеред раунду курсу — це теж «кинули раунд» (подія піде разом із чергою статистики) */
  let liveS = null;
  window.addEventListener("pagehide", () => { if (liveS && liveS.total && liveS.i < liveS.queue.length && !liveS.done) { courseEv("quit", liveS.total, false, liveS.stage); liveS = null; } });

  /* Виклик від друга (&c=) — читаємо одразу, щоб інші модулі мали доступ. */
  function readChallenge() {
    let c = null;
    try { c = ZG.dec(ZG.params.get("c")); } catch (e) { c = null; }
    if (!c || typeof c !== "object" || !(+c.total > 0)) return null;
    const tot = Math.min(1000, Math.round(+c.total));
    return { n: ZG.cleanNick(c.n) || "?", right: Math.max(0, Math.min(tot, Math.round(+c.right || 0))), total: tot, ms: Math.max(0, Math.min(36e5, +c.ms || 0)), rating: Math.max(0, Math.min(3000, Math.round(+c.rating || 0))) };
  }
  ZG.student = { challengeTarget: readChallenge() };

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !onEnter || e.isComposing || GS) return;
    const tg = e.target, tn = tg && tg.tagName;
    if (tn === "BUTTON" || tn === "A" || tn === "TEXTAREA" || tn === "SUMMARY") return;
    if (tn === "INPUT" && !tg.closest(".s-play")) return;
    e.preventDefault();
    onEnter();
  });

  /* ---------- екранна клавіатура ----------
     На телефоні клавіатура закриває нижню частину екрана. Коли поле відповіді в грі у фокусі, вмикаємо компактний режим
     (body.zg-kb), а екран гри (.s-shell) займає видиму частину над клавіатурою. */
  const VV = window.visualViewport;
  let baseH = window.innerHeight, kbTimers = [];
  const gameField = (el) => !!(el && el.tagName === "INPUT" && !el.readOnly && el.closest && el.closest(".s-play"));
  function keepVisible() {
    const el = document.activeElement;
    const open = gameField(el) && (!VV || baseH - VV.height > 120 || ZG.coarse);
    document.body.classList.toggle("zg-kb", !!open);
    if (!gameField(el)) return;
    shellVV(); shellFit();
    const sc = el.closest(".s-scroll"); if (!sc) return;
    const sg = ZG.$("#s-sug", sc), c = sc.getBoundingClientRect(), r = { top: el.getBoundingClientRect().top, bottom: (sg && sg.firstChild && c.height > 130 ? sg : el).getBoundingClientRect().bottom };
    if (r.bottom > c.bottom - 6) sc.scrollTop += r.bottom - c.bottom + 6; else if (r.top < c.top + 6) sc.scrollTop -= c.top + 6 - r.top;
    shellMore();
  }
  function scheduleKeep() { kbTimers.forEach(clearTimeout); kbTimers = [0, 120, 350, 700].map((t) => setTimeout(keepVisible, t)); }
  ZG.coarse = !!(window.matchMedia && matchMedia("(pointer: coarse)").matches);
  document.addEventListener("focusin", (e) => { if (gameField(e.target)) scheduleKeep(); });
  document.addEventListener("focusout", () => setTimeout(() => { if (!gameField(document.activeElement)) document.body.classList.remove("zg-kb"); }, 60));
  if (VV) VV.addEventListener("resize", () => { if (!gameField(document.activeElement)) baseH = Math.max(baseH, window.innerHeight); scheduleKeep(); });
  window.addEventListener("orientationchange", () => { baseH = 0; setTimeout(() => { baseH = window.innerHeight; scheduleKeep(); }, 400); });
  try { if (window.Telegram && Telegram.WebApp && Telegram.WebApp.onEvent) Telegram.WebApp.onEvent("viewportChanged", scheduleKeep); } catch (e) {}
  /** Кнопка не забирає фокус у поля — клавіатура не закривається між питаннями. */
  const keepFocusOn = (btn) => { if (btn) ["pointerdown", "mousedown"].forEach((t) => btn.addEventListener(t, (e) => { if (gameField(document.activeElement)) e.preventDefault(); })); };

  /* ---------- допоміжне ---------- */
  const save = () => ZG.progress.save(G.id, P);
  const st = (k) => P.cards[k];
  const lvl = (k) => (P.cards[k] ? P.cards[k].lvl : 0);
  const rating = () => ZG.elo.rating(P.theta);
  let bannerT = [];
  const clearTick = () => { if (tick) { clearInterval(tick); tick = null; } stopQ(); };
  /* ---------- час на питання: смужка в секундах + фоновий ритм (рішення власника 06.12) ----------
     Лише видно, нічого не карає: смужка доходить до нуля й лишається. Швидка правильна відповідь — «⚡».
     Без малечі 4–6, симулятора контрольної й спідрану (там свій секундомір). */
  let qtick = null;
  const RH = () => (ZG.sound && ZG.sound.rhythm) || null;
  function stopQ() { if (qtick) { clearInterval(qtick); qtick = null; } const r = RH(); if (r) r.stop(); }
  const qTimed = (S) => G && !S.cfg.sim && !S.cfg.speed; /* 20.12: таймер для будь-якого віку (рішення власника) */
  function qLimit(S, c) { return (c.choice ? 15 : 25) + (String(c.v.prompt || "").length > 60 ? 5 : 0) + (G.ag === "k" ? 10 : 0); } /* малечі питання спершу озвучують — +10 с */
  function startQ(S) {
    stopQ();
    const c = S.cur; if (!c || !qTimed(S)) return;
    const lim = qLimit(S, c), t0 = mono(), bar = ZG.$("#s-qt i"), num = ZG.$("#s-qt b");
    c.t0 = t0; c.lim = lim;
    const r = RH(); if (r && r.isOn() && ZG.sound.isEnabled()) r.start();
    /* Після нуля (рішення власника 06.12): звуковий сигнал, далі ще 20 с ритм грає, а на смужці по 5 с смайлики 🤔🤫🫣🥹;
       потім ритм зупиняється й з'являється підказка, що робити далі: обрати відповідь або «Не знаю» (20.12). Нічого не знімається й не зараховується як помилка. */
    const EMO = ["🤔", "🤫", "🫣", "🥹"], OVER = 20;
    let phase = 0;
    const up = () => {
      if (GS && S.cur === c && !c.done) return; /* відкриті налаштування: час на питання стоїть */
      if (S.cur !== c || c.done || !bar || !bar.isConnected) { if (qtick) { clearInterval(qtick); qtick = null; } const rr = RH(); if (rr) rr.stop(); return; }
      const el = (mono() - c.t0) / 1000, left = Math.max(0, lim - el), box = ZG.$("#s-qt");
      if (left > 0) {
        bar.style.width = ((left / lim) * 100).toFixed(1) + "%";
        if (num) num.textContent = Math.ceil(left) + " " + ZG.t("с");
        if (box) box.classList.toggle("low", left <= 5);
        return;
      }
      if (!box) return;
      const over = el - lim, emo = box.querySelector(".s-qte");
      if (phase === 0) {
        phase = 1; const rr = RH(); if (rr && rr.timeUp) rr.timeUp();
        box.classList.remove("low"); box.classList.add("over"); bar.style.width = "0%"; if (num) num.textContent = "";
      }
      if (over < OVER) {
        if (emo) { emo.textContent = EMO[Math.min(EMO.length - 1, Math.floor(over / 5))]; emo.style.left = ((over / OVER) * 100).toFixed(1) + "%"; }
        return;
      }
      { const rr = RH(); if (rr) rr.stop(); }
      box.classList.remove("over"); box.classList.add("out");
      const m = box.querySelector(".s-qtm");
      if (m && !m.textContent) {
        const msg = ZG.t("Обери відповідь або натисни «Не знаю»");
        m.textContent = msg;
        /* дошкільнята ще не читають — підказку озвучуємо (рішення власника 20.12) */
        if (pre() && voiceOn()) ZG.speak(msg, { cc: G.cc, sb: gsb() });
      }
      if (qtick) { clearInterval(qtick); qtick = null; }
    };
    up(); qtick = setInterval(up, 100);
  }
  /* під час озвучки ритм притихає */
  if (ZG.speak && !ZG.speak.__rh) {
    const sp = ZG.speak;
    ZG.speak = function (t, o) {
      const r = RH(); if (r) r.duck(true);
      const oo = Object.assign({}, o || {}), end = oo.onend;
      oo.onend = function () { const r2 = RH(); if (r2) r2.duck(false); if (end) return end.apply(this, arguments); };
      setTimeout(() => { const r3 = RH(); if (r3) r3.duck(false); }, 9000);
      return sp.call(this, t, oo);
    };
    ZG.speak.__rh = 1;
  }
  const clearBanners = () => {
    bannerT.forEach(clearTimeout); bannerT = [];
    const b = document.getElementById("zg-banner"); if (b) b.className = "";
  };
  const uniq = (a) => Array.from(new Set(a));
  /* звук події (js/sound.js — необов'язковий модуль) */
  const snd = (ev, meta) => { try { return !!(ZG.sound && ZG.sound.play(ev, meta)); } catch (e) { return false; } };
  /** Пояснення після відповіді — завжди повністю, без «ще» (рішення власника 13.12: відповіді не обрізаються).
      Структуроване пояснення від AI («Формула: … Розв'язання: … Пояснення: …») — окремими рядками, формула першою й помітно. */
  function explHtml(expl) {
    const x = String(expl || "").trim();
    if (!x) return "";
    const parts = ZG.explParts ? ZG.explParts(x) : null;
    if (parts) return `<div class="s-expl s-expl-st"><b>${E(ZG.t("Чому так:"))}</b>${parts.map(([l, t]) => `<div class="s-exr${ZG.isFormulaLabel(l) ? " s-exf" : ""}">${l ? `<span class="s-exl">${E(l)}:</span> ` : ""}<span>${ZG.chemHtml(t)}</span></div>`).join("")}</div>`;
    return `<div class="s-expl"><b>${E(ZG.t("Чому так:"))}</b> <span class="s-eh">${ZG.chemHtml(x)}</span></div>`;
  }
  document.addEventListener("click", (e) => {
    const b = e.target && e.target.closest && e.target.closest(".s-more");
    if (!b) return;
    const box = b.parentNode, rest = box.querySelector(".s-rest"), head = box.querySelector(".s-eh");
    b.hidden = true; if (rest) rest.hidden = false; if (b.dataset.full && head) head.hidden = true;
  });
  const splitAlts = (s) => {
    const str = String(s == null ? "" : s);
    if (str.indexOf("|") >= 0) return str.split("|").map((x) => x.trim()).filter(Boolean);
    const parts = str.split(/\s+\/\s+/).map((x) => x.trim()).filter(Boolean);
    /* «360 / КОБ.А» — це формула (ділення), а не дві відповіді: якщо в частині є цифра або вона коротка змінна — не ділимо */
    const formula = (x) => /\d/.test(x) || /[=+*×÷^%()]/.test(x) || /(^|[\s.])[A-ZА-ЯІЇЄҐ]{2,}([\s.]|$)/.test(x) || /^[A-Za-zА-Яа-яІіЇїЄєҐґ]{1,4}\.[A-Za-zА-Яа-яІіЇїЄєҐґ]{1,4}$/.test(x);
    if (parts.length > 1 && parts.some(formula)) return [str.trim()];
    return parts;
  };
  /** Клас масштабу за довжиною тексту: довгі відповіді — менший шрифт, щоб не рвати слова. */
  const lenCls = (t) => { const n = String(t == null ? "" : t).length; return n > 44 ? " L3" : n > 28 ? " L2" : n > 16 ? " L1" : ""; };
  const fmtAlts = (arr) => arr.map(ZG.fmt).join(' <span class="s-or">/</span> ');
  const kid = () => !ZG.isTeen(G.ag);
  const fmtMs = (ms) => {
    const s = Math.max(0, ms) / 1000, m = Math.floor(s / 60), r = s - m * 60;
    return m ? m + ":" + (r < 10 ? "0" : "") + r.toFixed(1) : r.toFixed(1) + " " + ZG.t("с");
  };
  const fmtDate = (ts) => { try { return new Date(ts).toLocaleDateString(ZG.lang === "custom" ? undefined : ZG.lang, { day: "numeric", month: "short" }); } catch (e) { return ""; } };
  /** Вік гравця: з налаштувань гри, інакше з профілю. Діти (4–11) — словесний відгук без цифр і червоного. */
  const ageOf = () => G.ag || (ZG.profile.get() || {}).age || "";
  const kidAge = () => ageOf() === "k" || ageOf() === "p";
  /* ---------- малеча 4–6, яка ще не читає: гра читає все вголос, дитина торкається картинки ---------- */
  const pre = () => G.ag === "k";
  /* емодзі живих істот (тварини, люди): такою картинкою не можна відповідати на «де живе / що це за річ» */
  const LIVING = /[\u{1F400}-\u{1F43F}\u{1F980}-\u{1F9AE}\u{1F466}-\u{1F487}\u{1F9D1}-\u{1F9DF}\u{1F64B}-\u{1F64F}]/u;
  const kidTask = () => G.tk || ZG.t("Слухай питання і торкнись правильної картинки.");
  /** Що гра читає вголос для картки: слова питання (без емодзі); картинку без слів — завданням гри, ніколи не «Обери: Відповідь». */
  /* предмет гри — для правил озвучки (хімія: Fe → «ферум») */
  let gsbMemo = null;
  const gsb = () => { if (gsbMemo === null) { try { gsbMemo = (ZG.subjectOf && G && G.id ? ZG.subjectOf(G.id, G) : "") || ""; } catch (e) { gsbMemo = ""; } } return gsbMemo; };
  /** Озвучити правильну відповідь після помилки (06.12, рішення власника) — якщо звук увімкнено. */
  const sayRight = (c, auto) => {
    const a = (c.v.alts || [])[0]; if (!a) return;
    const txt = ZG.splitEmo ? ZG.splitEmo(String(a)).text || String(a) : String(a);
    if (auto && ZG.sound && ZG.sound.isEnabled && !ZG.sound.isEnabled()) return;
    /* як учитель (рішення власника 06.12, «ця частина має бути людиною»): питання → правильна відповідь.
       «Картина «Цар-Колос». Хто автор? Правильна відповідь — Катерина Білокур.» */
    let q = ""; try { q = String(sayText(c.v) || "").trim(); } catch (e) {}
    if (bil() && sayRightBil(c, q)) return;
    sayParts([q, ZG.t("Правильна відповідь —") + " " + txt + "."]);
  };
  /* Фрази гри читаємо частинами: кожна готується заздалегідь (sayAhead), тож голос звучить одразу після події,
     а не чекає на сервер; питання й пояснення не озвучуються на сервері двічі (25.12, рішення власника). */
  const sayParts = (parts, onend) => ZG.speakSeq(parts.map((text) => ({ text })), { cc: G.cc, sb: gsb(), onend });
  const sayAhead = (parts) => { if (ZG.speakPrefetch) parts.forEach((x) => { if (x) ZG.speakPrefetch(x.text || x, G.cc, { sb: gsb(), lang: x.lang }); }); };
  /** Підготувати все, що може прозвучати після відповіді на цю картку. */
  function aheadCard(S, c) {
    if (S.cfg.sim) return;
    if (pre()) { sayAhead([sayText(c.v), ZG.t("Ні, спробуй ще раз."), kidShow(c), c.v.expl].concat(kidPraise())); return; }
    if (ZG.sound && ZG.sound.isEnabled && !ZG.sound.isEnabled()) return; /* без звуку сама не озвучує */
    const a = (c.v.alts || [])[0]; if (!a) return;
    const q = String(sayText(c.v) || "").trim();
    sayAhead((bil() && rightBilParts(c, q)) || [q, ZG.t("Правильна відповідь —") + " " + (ZG.splitEmo(String(a)).text || String(a)) + "."]);
  }
  const kidPraise = () => [ZG.gt("Молодець!", "Молодчинка!", "Чудово!"), ZG.t("Так, правильно!"), ZG.t("Чудово!"), ZG.t("Ура, правильно!")];
  const kidShow = (c) => { const a = ZG.splitEmo(String(c.v.alts[0] || "")).text; return ZG.t("Ось правильна картинка.") + (a ? " " + a + "." : ""); };
  const endDot = (t) => (/[.!?…:]$/.test(t) ? t : t + ".");
  const GENERIC = /^(питання|відповідь|question|answer|вопрос|ответ)$/i;
  /** Підпис стовпця → живе питання: «Автор» → «Хто автор?», «Столиця» → «Яка столиця?», «Значення» → «Яке значення?» */
  function labelAsk(label) {
    const l = String(label || "").replace(/[:：]\s*$/, "").trim();
    if (!l || GENERIC.test(l)) return "";
    const uk = /[\p{Script=Cyrillic}]/u.test(l) && (ZG.lang === "uk" || /[іїєґ]/i.test(l) || !/[ыэъё]/i.test(l));
    if (!uk) return l + "?";
    const low = /^[A-ZА-ЯІЇЄҐ0-9]{2,}$/.test(l) ? l : l.charAt(0).toLowerCase() + l.slice(1);
    const w = low.split(/\s+/)[0].toLowerCase();
    if (/^(хто|що|як|який|яка|яке|які|коли|де|скільки|чому|навіщо|куди|звідки)$/.test(w)) return low.charAt(0).toUpperCase() + low.slice(1) + "?";
    if (/^(автор|художни|письменни|поет|композитор|винахідни|вчен|науков|дослідни|герой|персонаж|правител|князь|княгин|гетьман|президент|засновни|відкривач|мандрівни|полководц|скульптор|архітектор|режисер|співа|виконав|людин|особ)/.test(w)) return "Хто " + low + "?";
    if (/^(переклад|translation)/.test(w)) return "Як це перекласти?";
    if (w === "рік") return "У якому році?";
    const g = /(ння|ття|ще|о|е)$/.test(w) ? "Яке" : /(а|я|ість|сть|ь)$/.test(w) && !/(ень|інь|ець)$/.test(w) ? "Яка" : /(и|і)$/.test(w) ? "Які" : "Який";
    return g + " " + low + "?";
  }
  /** Що читає «учитель»: завдання картки, а якщо це не питання — ще й саме питання за підписом стовпця. */
  const sayText = (v) => {
    if (pre()) return !ZG.emojiOnly(v.prompt) ? ZG.splitEmo(v.prompt).text || v.prompt : kidTask();
    const base = !ZG.emojiOnly(v.prompt) ? String(v.prompt || "").trim() : "";
    if (base && /[?？]\s*$/.test(base)) return base;
    const ask = labelAsk(v.label) || (G.tk ? G.tk : "");
    if (!base) return ask || ZG.t("Обери: {0}", v.label);
    return ask ? endDot(base) + " " + ask : base;
  };
  /* ---------- двомовні ігри: рівні Початківець / Середній / Ейнштейн ---------- */
  const bil = () => !!(G && ZG.bil && ZG.bil.active(G));
  const blv = () => (bil() ? ZG.bil.get(G.id) : "e");
  const plainTxt = (x) => (ZG.splitEmo ? ZG.splitEmo(String(x || "")).text || String(x || "") : String(x || ""));
  /** Переклади картки в мапі «оригінал → переклад» (питання, відповіді, хибні варіанти, пояснення). */
  let bilMap = null, bilFor = null;
  const bilTable = () => {
    if (bilMap && bilFor === G) return bilMap;
    bilMap = new Map(); bilFor = G;
    const add = (o, t) => { const k = ZG.norm(o); if (k && t && !bilMap.has(k)) bilMap.set(k, t); };
    (G.p || []).forEach((c) => {
      const tr = c[4]; if (!Array.isArray(tr)) return;
      add(c[0], tr[0]); add(c[2], tr[2]);
      const pr = (o, t) => { const os = String(o || "").split("|").map((x) => x.trim()), ts = String(t || "").split("|").map((x) => x.trim()); os.forEach((x, i) => add(x, ts[i] || "")); };
      pr(c[1], tr[1]); pr(c[3], tr[3]);
    });
    return bilMap;
  };
  const trOf = (o) => bilTable().get(ZG.norm(o)) || "";
  /** Переклад питання/відповіді картки для показу й голосу. */
  const trView = (v) => {
    if (!bil()) return null;
    const alts = (v.alts || []).map(trOf).filter(Boolean);
    return { prompt: trOf(v.prompt), alts, expl: trOf(v.expl) };
  };
  /** Додає рядок перекладу під елементом (рівні Початківець і Середній). */
  const trLine = (txt, cls) => (txt ? `<div class="s-tr ${cls || ""}">${ZG.fmt(txt)}</div>` : "");
  /** Голос питання за рівнем. pre — ключ фрази, що озвучується перед питанням («Ні, спробуй ще раз.»). */
  function sayQ(v, pre) {
    const o = { cc: G.cc, sb: gsb() };
    const lv = blv(), tv = trView(v);
    if (!bil() || !tv || !tv.prompt) return ZG.speak((pre ? ZG.t(pre) + " " : "") + sayText(v), o);
    const oc = ZG.bil.voice(G.l), tc = ZG.bil.voice(ZG.bil.trLang(G));
    const origTxt = (pre ? ZG.bil.tIn(G.l, pre) + " " : "") + plainTxt(v.prompt);
    const mainTxt = (pre ? ZG.t(pre) + " " : "") + sayText(Object.assign({}, v, { prompt: tv.prompt }));
    const parts = lv === "e" ? [{ text: origTxt, lang: oc }] : lv === "m" ? [{ text: mainTxt, lang: tc }] : [{ text: mainTxt, lang: tc }, { text: origTxt, lang: oc }];
    ZG.speakSeq(parts, o);
  }
  /** Голос «Правильна відповідь — X» за рівнем. */
  function sayRightBil(c, q) {
    const parts = rightBilParts(c, q); if (!parts) return false;
    ZG.speakSeq(parts, { cc: G.cc, sb: gsb() });
    return true;
  }
  function rightBilParts(c, q) {
    const a = (c.v.alts || [])[0]; if (!a) return null;
    const tv = trView(c.v), lv = blv();
    if (!tv || !tv.prompt || !tv.alts[0]) return null;
    const oc = ZG.bil.voice(G.l), tc = ZG.bil.voice(ZG.bil.trLang(G));
    const origTxt = endDot(plainTxt(c.v.prompt)) + " " + ZG.bil.tIn(G.l, "Правильна відповідь —") + " " + plainTxt(a) + ".";
    const mq = sayText(Object.assign({}, c.v, { prompt: tv.prompt }));
    const mainTxt = (mq ? endDot(mq) + " " : "") + ZG.t("Правильна відповідь —") + " " + plainTxt(tv.alts[0]) + ".";
    return lv === "e" ? [{ text: origTxt, lang: oc }] : lv === "m" ? [{ text: mainTxt, lang: tc }] : [{ text: mainTxt, lang: tc }, { text: origTxt, lang: oc }];
  }
  /** Стиль «Командир (DOS)»: питання виводиться по літері, як у терміналі. Текст у DOM з'являється поступово. */
  let _typeT = 0;
  function typeQ() {
    clearInterval(_typeT);
    if (document.body.dataset.theme !== "dos" || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    const els = [".s-prompt", ".s-trq"].map((q) => ZG.$("#s-card " + q)).filter(Boolean); if (!els.length) return;
    const nodes = [];
    els.forEach((el) => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.nodeValue.trim()) nodes.push([n, n.nodeValue]); });
    const total = nodes.reduce((a, x) => a + x[1].length, 0); if (!total) return;
    els[0].style.minHeight = els[0].offsetHeight + "px";
    nodes.forEach((x) => (x[0].nodeValue = "")); els[0].classList.add("dos-typing");
    els.forEach((el) => el.setAttribute("aria-busy", "true")); /* читалка екрана чекає, поки питання допишеться, а не читає по літері */
    const step = Math.max(1, Math.ceil(total / 90)); let shown = 0;
    _typeT = setInterval(() => {
      shown += step;
      if (!els[0].isConnected) { clearInterval(_typeT); return; }
      let left = shown; nodes.forEach((x) => { const k = Math.max(0, Math.min(x[1].length, left)); x[0].nodeValue = x[1].slice(0, k); left -= k; });
      if (shown >= total) { clearInterval(_typeT); els[0].classList.remove("dos-typing"); els[0].style.minHeight = ""; els.forEach((el) => el.removeAttribute("aria-busy")); }
    }, 28);
  }
  /** Після відмальовки питання: рядки перекладу під питанням і варіантами, перемикач рівня. */
  function bilDecorate(S) {
    if (!bil()) return;
    const c = S.cur, lv = blv(), card = ZG.$("#s-card"); if (!c || !card) return;
    if (lv !== "e") {
      const tv = trView(c.v), pr = card.querySelector(".s-prompt");
      if (pr && tv && tv.prompt) pr.insertAdjacentHTML("afterend", trLine(tv.prompt, "s-trq"));
      card.querySelectorAll(".s-opt").forEach((b) => { const o = c.opts && c.opts[+b.dataset.i], t = o && trOf(o); if (t && ZG.norm(t) !== ZG.norm(o)) b.insertAdjacentHTML("beforeend", `<small class="s-otr">${ZG.chemHtml(t)}</small>`); });
    }
    const top = ZG.$(".s-topbar");
    if (top && !ZG.$("#s-blv")) {
      top.insertAdjacentHTML("beforeend", `<button type="button" class="s-blv" id="s-blv" aria-haspopup="dialog" aria-label="${E(ZG.t("Рівень"))}: ${E(ZG.t(ZG.bil.names[lv][0]))}" title="${E(ZG.t("Рівень"))}"><span class="s-blv-ch">${ZG.PICS.lvl(ZG.bil.ch[lv])}</span></button>`);
      ZG.$("#s-blv").onclick = () => bilPicker(S);
    }
  }
  /* ---------- налаштування просто в грі (25.12, рішення власника): складність, «Поділитися грою», звук, стиль ----------
     Одна кнопка ⚙ у верхньому рядку гри й меню гри: екран гри лишається нерухомим, усе решта — у вікні знизу. */
  const DIFFS = ["e", "m", "h"], DIFF_MODES = ["train", "runaways"];
  /** Складність гри. e — завжди варіанти відповіді (малечі — 2 картинки), m — звичайна, h — одразу вводиш сам. Гра курсу бере рівень курсу. */
  function diff() {
    const cs = G.ag === "k" ? null : courseSet(); if (cs) return cs.lv;
    const v = ZG.store.get("zg2:dif:" + G.id, null);
    return DIFFS.indexOf(v) >= 0 && !(v === "h" && G.ag === "k") ? v : "m";
  }
  function setDiff(v) {
    const c = G.ag === "k" ? null : ccNow();
    if (c) ZG.course.setSettings(c.d, { lv: v }); else ZG.store.set("zg2:dif:" + G.id, v);
  }
  /** У яких режимах складність діє. Бос, спідран, контрольна, виклик, реванш — з однаковими правилами для всіх (рекорди, бейджі, прогноз). */
  const diffOn = (mode) => (G.ag === "k" ? mode !== "challenge" : DIFF_MODES.indexOf(mode) >= 0);
  function applyDiff(cfg) {
    if (G.ag === "k" || !diffOn(cfg.mode)) return;
    const d = diff();
    cfg.choice = d === "e"; cfg.typed = d === "h" || (d === "m" && cfg.mode === "runaways");
  }
  const gearHtml = () => `<button type="button" class="s-rhy s-gear" id="s-gear" aria-haspopup="dialog" aria-label="${E(ZG.t("Налаштування гри"))}" title="${E(ZG.t("Налаштування гри"))}">⚙️</button>`;
  const bindGear = (S) => { const b = ZG.$("#s-gear"); if (b) b.onclick = () => gameSettings(S); };
  /** Посилання на саму гру. Гру від батьків дитина передає друзям без особистого повідомлення батьків. */
  function shareGame() {
    const c = ccNow(); if (c && c.game) return ZG.course.share(c.d);
    let link = ZG.link({ g: G.raw });
    if (G.r === "parent" && (ZG.profile.get() || {}).role !== "parent") {
      const g = Object.assign({}, G, { r: "student" }); ["id", "raw", "tok", "pm"].forEach((k) => delete g[k]);
      link = ZG.gameLink(g);
    }
    return ZG.share(ZG.t("Спробуй гру «{0}» у Зграї. Без реєстрації.", G.t), link);
  }
  /** S — поточний раунд (у меню гри й «Рівняннях» — нічого). */
  function gameSettings(S) {
    if (GS) return;
    const k = G.ag === "k", mode = S ? S.mode : "", on = mode ? diffOn(mode) : ZG.curRoute === "play" && !ZG.$(".s-m-eq"), was = diff(), t0 = mono(), cur = S && S.cur;
    const names = k ? { e: [ZG.t("2 картинки"), ZG.t("Легше: обираєш одну з двох картинок.")], m: [ZG.t("4 картинки"), ZG.t("Звичайно: обираєш одну з чотирьох картинок.")] }
      : { e: [ZG.t("Легкий"), ZG.t("Завжди з варіантами відповіді. До «Майстра» картка дійде, коли введеш відповідь без варіантів.")],
        m: [ZG.t("Середній"), ZG.t("Нові картки з варіантами, далі вводиш відповідь.")], h: [ZG.t("Складний"), ZG.t("Одразу вводиш відповідь, без варіантів.")] };
    const r = RH(), prev = document.activeElement;
    const d = document.createElement("div"); d.id = "s-gs"; d.className = "s-blvp s-gs"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-labelledby", "s-gs-h");
    d.innerHTML = `<div class="s-blvp-bg"></div><div class="s-blvp-box">
      <div class="s-gs-top"><h3 id="s-gs-h">${E(ZG.t("Налаштування гри"))}</h3><button type="button" class="btn ghost sm" id="s-gs-x" aria-label="${E(ZG.t("Закрити"))}">✕</button></div>
      <section><h4>${E(ZG.t("Складність"))}</h4>${on
        ? `<div class="seg s-gs-dif" role="group" aria-label="${E(ZG.t("Складність"))}">${Object.keys(names).map((x) => `<button type="button" data-dif="${x}" aria-pressed="${x === was}">${E(names[x][0])}</button>`).join("")}</div><p class="mute small" id="s-gs-note" aria-live="polite">${E(names[was][1])}</p>`
        : `<p class="mute small">${E(ZG.t("У режимі «{0}» правила однакові для всіх. Складність можна змінити в «Тренуванні».", modeTitle(mode || "eq")))}</p>`}</section>
      <section>${G.pv ? `<p class="mute small">${E(ZG.t("Ця гра відкривається за кодом репетитора, тому поділитися нею може лише репетитор."))}</p>`
        : `<button type="button" class="btn wide" id="s-gs-share">↗ ${E(ZG.t("Поділитися грою"))}</button>`}</section>
      ${ZG.sound ? `<section class="row"><button type="button" class="s-chip s-sndchip" data-snd-tg aria-pressed="${ZG.sound.isEnabled()}">${E(ZG.sound.label())}</button>${r ? `<button type="button" class="s-chip s-sndchip" id="s-rhy" aria-pressed="${r.isOn()}">${r.isOn() ? "🎵" : "🔇"} ${E(ZG.t("Фоновий ритм"))}</button>` : ""}</section>` : ""}
      <section><h4>${E(ZG.t("Стиль"))}</h4><div id="s-gs-th"></div></section>
      <div class="s-gs-ok"><button type="button" class="btn wide" id="s-gs-ok">${E(ZG.t("Готово"))}</button></div></div>`;
    document.body.appendChild(d);
    const release = ZG.trapFocus(d);
    const esc = (e) => { if (e.key === "Escape") { e.preventDefault(); GS && GS.close(); } };
    document.addEventListener("keydown", esc, true);
    const me = GS = { after: null, close() {
      if (GS !== me) return;
      GS = null; d.remove(); release(); document.removeEventListener("keydown", esc, true);
      const bk = prev && prev.isConnected && prev !== document.body ? prev : ZG.$("#s-gear"); try { bk && bk.focus({ preventScroll: true }); } catch (e) {}
      if (!S) { if (ZG.$(".s-hub")) hub(); return; }
      if (cur && cur.t0) cur.t0 += mono() - t0;
      if (diff() !== was) {
        applyDiff(S.cfg);
        /* питання ще без відповіді — одразу перемальовуємо; на відповіданому нова складність діє з наступного */
        if (cur && S.cur === cur && !cur.done && !cur.retry) { cur.it.dir = null; return renderQ(S); }
        if (pausable(S) && S.total) saveRun(S);
      }
      if (me.after) me.after();
    } };
    d.querySelector(".s-blvp-bg").onclick = d.querySelector("#s-gs-x").onclick = d.querySelector("#s-gs-ok").onclick = () => me.close();
    d.querySelectorAll("[data-dif]").forEach((b) => (b.onclick = () => {
      snd("ui_click"); setDiff(b.dataset.dif);
      d.querySelectorAll("[data-dif]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      d.querySelector("#s-gs-note").textContent = names[b.dataset.dif][1];
    }));
    { const b = d.querySelector("#s-gs-share"); if (b) b.onclick = shareGame; }
    { const b = d.querySelector("#s-rhy"); if (b) b.onclick = () => {
      const v = !r.isOn(); r.setOn(v); b.textContent = (v ? "🎵 " : "🔇 ") + ZG.t("Фоновий ритм"); b.setAttribute("aria-pressed", v);
      if (v && cur && !cur.done && qTimed(S) && ZG.sound.isEnabled()) r.start();
    }; }
    const th = d.querySelector("#s-gs-th");
    ZG.themePicker(th, () => { shellFit(); kidFit(); }, document.body.dataset.theme);
    th.addEventListener("click", () => setTimeout(() => { const p = th.querySelector(".theme-pay"); if (p && p.firstChild) p.scrollIntoView({ block: "nearest" }); }, 60)); /* стиль із Pro: показуємо пояснення, а не лишаємо його внизу */
    d.querySelector("#s-gs-x").focus({ preventScroll: true });
  }
  /** Вибір рівня просто в грі: картка перемальовується, прогрес не скидається. */
  function bilPicker(S) {
    if (ZG.$("#s-blvp")) { ZG.$("#s-blvp").remove(); return; }
    const d = document.createElement("div"); d.id = "s-blvp"; d.className = "s-blvp"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", ZG.t("Рівень"));
    const prevFocus = document.activeElement;
    d.innerHTML = `<div class="s-blvp-bg"></div><div class="s-blvp-box"><h3>${E(ZG.t("Рівень"))}</h3>${ZG.bil.tiles(G.id)}<button type="button" class="btn ghost wide" id="s-blvp-x">${E(ZG.t("Закрити"))}</button></div>`;
    document.body.appendChild(d);
    const release = ZG.trapFocus(d);
    const close = () => { d.remove(); release(); document.removeEventListener("keydown", esc, true); const bk = prevFocus && prevFocus.isConnected ? prevFocus : ZG.$("#s-blv"); try { bk && bk.focus(); } catch (e) {} };
    const esc = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    document.addEventListener("keydown", esc, true);
    ZG.bil.bindTiles(d, G.id, () => { close(); if (S && S.cur && !S.cur.done && !S.cur.retry && S.queue && S.queue[S.i] && !S.cfg.sim) { renderQ(S); } });
    d.querySelector(".s-blvp-bg").onclick = close; d.querySelector("#s-blvp-x").onclick = close;
    const f = d.querySelector(".bl-tile.on") || d.querySelector(".bl-tile"); if (f) f.focus();
  }
  const LV = () => [ZG.t("Нова"), ZG.t("Вчу"), ZG.t("Майже знаю"), ZG.t("Знаю"), ZG.t("Майстер")];
  function leagueName(n) {
    const m = { "Бронза": ZG.t("Бронза"), "Срібло": ZG.t("Срібло"), "Золото": ZG.t("Золото"), "Платина": ZG.t("Платина"), "Діамант": ZG.t("Діамант"), "Майстер": ZG.t("Майстер") };
    return m[n] || n;
  }
  function badgeInfo(id) {
    const m = {
      first: [ZG.t("Перша місія"), ZG.gt("Пройшов першу сесію", "Пройшла першу сесію", "Перша сесія пройдена")],
      streak10: [ZG.t("Серія 10"), ZG.t("10 правильних поспіль")],
      boss: [ZG.t("Бос переможений"), ZG.gt("Переміг боса теми", "Перемогла боса теми", "Бос теми переможений")],
      iron: [ZG.t("Залізний режим"), ZG.t("Колода без жодної помилки")],
      speed: [ZG.t("Спідранер"), ZG.gt("Пройшов колоду на час", "Пройшла колоду на час", "Колода пройдена на час")],
      master10: [ZG.t("10 карток Майстер"), ZG.t("10 карток на рівні Майстер")],
      masterAll: [ZG.t("Майстер колоди"), ZG.t("Уся колода на рівні Майстер")],
      revenge: [ZG.t("Реванш"), ZG.gt("Опрацював помилки справжньої контрольної", "Опрацювала помилки справжньої контрольної", "Помилки справжньої контрольної опрацьовано")],
      oracle: [ZG.t("Точний прогноз"), ZG.t("Прогноз симулятора збігся з оцінкою")],
      runaways: [ZG.t("Ловець утікачів"), ZG.gt("Спіймав усіх утікачів", "Спіймала усіх утікачів", "Усіх утікачів спіймано")],
    };
    const b = ZG.BADGES[id] || {};
    const rare = b.rare === "рідкісний" ? ZG.t("рідкісний") : b.rare === "дуже рідкісний" ? ZG.t("дуже рідкісний") : "";
    return { name: (m[id] || [b.name || id])[0], desc: (m[id] || ["", b.desc || ""])[1], rare };
  }
  function examName(x) {
    const m = { "Самостійна": ZG.t("Самостійна"), "Контрольна": ZG.t("Контрольна"), "Тематична": ZG.t("Тематична"), "ДПА": ZG.t("ДПА"), "НМТ": ZG.t("НМТ"),
      "Тест": ZG.t("Тест"), "Іспит": ZG.t("Іспит") };
    return m[x] || x;
  }
  const country = () => ZG.COUNTRIES[G.cc] || ZG.COUNTRIES.XX;
  const gl = (g) => ZG.gradeLabel(g, G.cc);
  const leagueChip = (lg) => `<span class="s-league" style="--lg:${E(lg.color)}"><i></i>${E(leagueName(lg.name))}</span>`;
  function setTop() {
    const tr = ZG.$("#topright");
    if (tr) tr.innerHTML = P && P.nick ? `<span class="pill s-nickpill">${E(P.nick)}</span>` : "";
  }
  function praise() {
    const a = [ZG.t("Чисто!"), ZG.t("Влучно!"), ZG.t("Точно в ціль!"), ZG.t("Є!"), ZG.t("Красиво!"), ZG.t("Так тримати!"), ZG.t("Без шансів для помилки!"), ZG.t("Майстерно!"), ZG.gt("Ти крутий!", "Ти крута!", "Ти профі!"), ZG.gt("Ти сьогодні сильний!", "Ти сьогодні сильна!", "Сильний хід!")];
    return a[Math.floor(Math.random() * a.length)];
  }

  /* Pro вимкнули чи ввімкнули, поки відкрито меню гри, — перемальовуємо замки на режимах; розпочатий раунд не чіпаємо */
  let wasPro = null;
  document.addEventListener("zg:pro", () => { const p = ZG.pro.isPro(); if (G && ZG.curRoute === "play" && ZG.$(".s-hub") && p !== wasPro) hub(); wasPro = p; });

  function loadP() {
    P = ZG.progress.load(G.id);
    P.conf = P.conf || {};
    P.eq = P.eq && Array.isArray(P.eq.solved) ? P.eq : { solved: [] };
    P.best = P.best || {};
  }
  /* оцінку чи позначки після контрольної вже вводять — меню не перемальовуємо, щоб їх не стерти (26.12) */
  const typing = () => { const i = ZG.$("#s-real"); return !!(i && (i.value.trim() || i === document.activeElement)) || !!ZG.$(".s-ck input:checked"); };
  /* та сама гра у двох вкладках: прогрес з іншої вкладки підхоплюємо одразу, щоб наступне збереження його не стерло (26.12) */
  const syncP = () => { if (!G || ZG.curRoute !== "play" || !P || !P.nick) return; loadP(); if (ZG.$(".s-hub") && !GS && !typing()) { const y = window.scrollY; hub(); window.scrollTo(0, y); } };
  window.addEventListener("storage", (e) => { if (G && e.key === ZG.progress.key(G.id) && e.newValue) syncP(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) syncP(); });

  /* ---------- маршрут ---------- */
  ZG.route("play", function () {
    if (GS) { document.getElementById("s-gs").remove(); GS = null; }
    onEnter = null; clearTick();
    const game = ZG.loadGame();
    if (!game) {
      app().innerHTML = `<div class="panel s-err"><div class="s-kicker">${E(ZG.t("Помилка"))}</div><h2>${E(ZG.t("Гру не вдалося відкрити"))}</h2>
        <p class="mute">${E(ZG.t("Посилання пошкоджене або обрізане. Попроси надіслати його ще раз — повністю, без змін."))}</p>
        <a class="btn" href="./">${E(ZG.t("На головну"))}</a></div>`;
      return;
    }
    G = game;
    ZG.setChem(ZG.subjectOf(G.id, G), G.p);
    ZG.voiceAge = G.ag || ""; /* голос озвучки: малеча 4–6 — лише теплі голоси */
    gsbMemo = null;
    if (ZG.wiki && ZG.wiki.prefetchStress) setTimeout(() => ZG.wiki.prefetchStress(G), 400); /* наголоси з Вікіпедії для озвучки */
    BY = {};
    KEYS = uniq(G.p.map((p) => { const k = ZG.cardKey(p); if (!BY[k]) BY[k] = p; return k; }));
    try {
      /* гра від батьків, відкрита вперше за посиланням (а не створена на цьому пристрої) → «Завдання від батьків» */
      const known = ZG.library.list().some((x) => x.id === G.id);
      ZG.library.add(!known && G.r === "parent" ? Object.assign({}, G, { from: "parent" }) : G);
    } catch (e) {}
    ZG.setTheme(ZG.themeFor(G));
    loadP();
    ZG.student.challengeTarget = readChallenge();
    CC = null; ccFor = "";
    /* «Вчитися і грати» курсу (go=1): після меню гри одразу раунд; параметр прибираємо, щоб «Назад» не запускав раунд знову */
    autoGo = ZG.params.get("go") === "1";
    if (autoGo) { try { const q = new URLSearchParams(location.search); q.delete("go"); history.replaceState(history.state, "", ZG.base + "?" + q.toString().replace(/%2B/g, "+") + location.hash); ZG.params = q; } catch (e) {} }
    if (!P.nick) onboarding(); else hub();
  });

  /* ---------- перший запуск: нік і стиль ---------- */
  function onboarding() {
    onEnter = null; clearTick(); setTop();
    app().innerHTML = `<div class="s-onb">
      <div class="panel s-hero">
        <div class="s-kicker">${E(ZG.t("Новий гравець"))}</div>
        <h1 class="s-title">${E(G.t)}</h1>
        <h3>${E(ZG.t("Твій нік у грі"))}</h3>
        <p class="mute">${E(ZG.gt("Без справжнього імені, телефону чи пошти. Результат бачать лише ті, кому ти сам його надішлеш.", "Без справжнього імені, телефону чи пошти. Результат бачать лише ті, кому ти сама його надішлеш.", "Без справжнього імені, телефону чи пошти. Результат бачать лише ті, кому ти його надішлеш."))}</p>
        <div class="s-nickrow">
          <input id="s-nick" maxlength="20" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="${E(ZG.t("Нік"))}" value="${E((ZG.profile && ZG.profile.get().nick) || ZG.randomNick())}">
          <button class="btn ghost" id="s-gen" aria-label="${E(ZG.t("Згенерувати"))}"><span aria-hidden="true">🎲</span> <span class="s-gen-t">${E(ZG.t("Згенерувати"))}</span></button>
        </div>
      </div>
      <div class="panel"><h3>${E(ZG.t("Обери свій стиль"))}</h3><p class="mute">${E(ZG.t("Змінити можна будь-коли в меню гри."))}</p><div id="s-themes"></div></div>
      <button class="btn wide s-big" id="s-start">${E(ZG.t("Погнали"))}</button>
    </div>`;
    ZG.themePicker(ZG.$("#s-themes"));
    const inp = ZG.$("#s-nick");
    ZG.$("#s-gen").onclick = () => { inp.value = ZG.randomNick(); };
    const go = () => {
      const raw = inp.value.trim(), n = ZG.cleanNick(raw) || (raw ? "" : ZG.randomNick());
      if (!n) { ZG.toast(ZG.t("Цей нік не підходить. Обери інший: без лайки, телефонів, посилань і @"), true); inp.focus(); return; }
      ZG.toastOff(); P.nick = n; ZG.profile.set({ nick: n }); save(); hub(); window.scrollTo(0, 0);
    };
    ZG.$("#s-start").onclick = go;
    inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } };
  }

  /* ---------- ХАБ ---------- */
  function proStatus() {
    const s = ZG.pro.state();
    if (s.until > ZG.now()) return ZG.t("Pro активний");
    const tl = ZG.pro.trialLeft();
    if (tl) return ZG.t("Пробний Pro: ще {0} дн.", tl);
    if (tl === 0) return ZG.t("Пробний період завершено");
    return ZG.t("Безкоштовна версія");
  }

  function modeList(s) {
    const n = KEYS.length;
    const run = KEYS.filter((k) => ZG.mastery.isRunaway(st(k))).length;
    const due = KEYS.filter((k) => !st(k) || ZG.mastery.isDue(st(k))).length;
    const c2 = KEYS.filter((k) => lvl(k) >= 2).length, need = Math.ceil(n * 0.5);
    const out = [];
    out.push({ id: "train", ico: "train", rec: true, name: ZG.t("Тренування"),
      sub: due ? (due % 10 === 1 && due % 100 !== 11 ? ZG.t("{0} картка чекає повтору", due) : due % 10 >= 2 && due % 10 <= 4 && (due % 100 < 12 || due % 100 > 14) ? ZG.t("{0} картки чекають повтору", due) : ZG.t("{0} карток чекають повтору", due)) : ZG.t("Усе повторено — можна закріпити") });
    out.push({ id: "runaways", ico: "run", name: ZG.t("Втікачі"),
      sub: run ? ZG.t("Втікачів: {0}. Спіймай кожного!", run) : ZG.t("Втікачів немає — чисто"), off: !run, offWhy: ZG.t("Втікачів немає — чисто") });
    if (G.ag !== "k") out.push({ id: "boss", ico: "boss", pro: "boss", name: ZG.t("Бос теми"), sub: ZG.t("Найважчі картки. 3 життя.") });
    if (ZG.isTeen(G.ag)) {
      out.push({ id: "speed", ico: "speed", pro: "speed", name: ZG.t("Спідран"),
        sub: P.best.speed ? ZG.t("Рекорд: {0}. Побий привида.", fmtMs(P.best.speed)) : ZG.t("Гонка з власним привидом"),
        gate: c2 < need ? ZG.t("Відкриється, коли половина карток буде на «Майже знаю»: {0}/{1}", c2, need) : "" });
    }
    if (G.ag !== "k") out.push({ id: "iron", ico: "iron", name: ZG.t("Залізний режим"), sub: P.best.iron ? ZG.t("Пройдено. Повториш?") : ZG.t("Одна помилка — і кінець") });
    if (G.e && G.e.length) out.push({ id: "eq", ico: "eq", name: ZG.t("Рівняння"), sub: ZG.t("Розстав коефіцієнти: {0} шт.", G.e.length) });
    if (G.ag !== "k") out.push({ id: "sim", ico: "sim", pro: "sim", name: ZG.t("Симулятор контрольної"), sub: ZG.t("Без підказок. Прогноз оцінки.") });
    if (P.revenge && !P.revenge.done && P.revenge.keys && P.revenge.keys.length) {
      const ks = P.revenge.keys.filter((k) => BY[k]);
      const ok = ks.filter((k) => lvl(k) >= 3).length, today = ks.filter((k) => lvl(k) < 3 && ZG.mastery.isDue(st(k))).length;
      out.push({ id: "revenge", ico: "rev", pro: "sim", name: ZG.t("Реванш"), sub: ZG.t("Закріплено {0}/{1} · сьогодні {2}", ok, ks.length, today) });
    }
    return out;
  }

  function hub() {
    leaveSub();
    ZG.fbCtx = { mode: "hub", gid: G.id, title: G.t, ag: G.ag, card: null };
    onEnter = null; clearTick(); clearBanners(); setTop();
    ZG.setTheme(ZG.themeFor(G));
    const s = ZG.progress.summary(G, P);
    const r = s.rating, lg = s.league;
    const nx = ZG.LEAGUES.find((x) => x[0] > r);
    const nxPct = nx ? Math.round(((r - (lg.min || 1000)) / (nx[0] - (lg.min || 1000))) * 100) : 100; /* усі починають з 1000, тож смужка першої ліги — від 1000 (26.12) */
    const curTheme = document.body.dataset.theme || "arena";
    const ch = ZG.student.challengeTarget;
    const L = LV();
    const map = KEYS.map((k) => {
      const l = lvl(k), rw = ZG.mastery.isRunaway(st(k));
      return `<i class="s-cell l${l}${rw ? " rw" : ""}" title="${E(ZG.plain(BY[k][0]))} · ${E(L[l])}"></i>`;
    }).join("");
    const langs = ["uk", "en"].concat(ZG.customPack().name ? ["custom"] : []);
    const modes = modeList(s);
    const tiles = modes.map((m) => {
      const locked = m.pro && !ZG.pro.can(m.pro);
      const gated = !!m.gate;
      return `<button class="s-tile s-t-${m.id}${m.rec ? " rec" : ""}${locked ? " locked" : ""}${gated || m.off ? " gated" : ""}" data-m="${m.id}">
        <span class="s-ico s-ico-${m.ico}" aria-hidden="true"><i></i><i></i><i></i></span>
        <span class="s-tt"><b>${E(m.name)}</b><small>${E(gated ? m.gate : m.sub)}</small></span>
        ${m.rec ? `<span class="s-tag">${E(ZG.t("Рекомендовано"))}</span>` : ""}
        ${locked ? `<span class="s-tag pro">Pro</span>` : ""}
        ${gated ? `<span class="s-tag">${E(ZG.t("Закрито"))}</span>` : ""}
      </button>`;
    }).join("");

    const run = loadRun();
    app().innerHTML = `<div class="s-hub${G.ag === "k" ? " kid" : ""}">
      <div class="s-topbar s-hubtop"><button class="btn ghost sm" id="s-lib">← ${E(ZG.t("Мої ігри"))}</button>${gearHtml()}</div>
      <div class="panel s-head">
        <div class="s-kicker">${E(ZG.t("Гра"))} · ${E(ZG.plural(KEYS.length, ZG.t("картка"), ZG.t("картки"), ZG.t("карток")))}</div>
        <h1 class="s-title">${E(G.t)}</h1>
        ${G.au ? `<p class="mute s-au">${E(ZG.t("Автор: {0}", G.au))}</p>` : ""}
        ${G.pm ? `<div class="s-pm"><span class="s-kicker">${E(ZG.t("Повідомлення від батьків"))}</span><p>💬 ${E(ZG.cleanText(G.pm, 140, { phones: false, bad: false }))}</p></div>` : ""}
        ${G.vf ? `<p class="s-vf">✔ ${E(ZG.t("Перевірено дорослим"))}</p>` : ""}
        <div class="row s-headrow">
          <span class="pill s-me">${E(P.nick)}</span>
          <button class="s-chip" id="s-style" aria-expanded="${ui.themeOpen}">${E(ZG.t("Стиль: {0}", ZG.t(ZG.THEMES[curTheme] || ZG.THEMES.arena)))}</button>
          ${ZG.sound ? `<button class="s-chip s-sndchip" data-snd-tg aria-pressed="${ZG.sound.isEnabled()}">${E(ZG.sound.label())}</button>` : ""}
          <div class="seg s-lang" role="group" aria-label="${E(ZG.t("Мова інтерфейсу"))}">${langs.map((l) => `<button data-l="${l}" aria-pressed="${ZG.lang === l}">${l === "custom" ? E(ZG.customPack().name.slice(0, 3) || "…") : l.toUpperCase()}</button>`).join("")}</div>
        </div>
        ${ui.themeOpen ? `<div class="s-thpanel"><div id="s-themes"></div>${ZG.sound ? `<div class="s-sndset"><h3>${E(ZG.t("Звуки"))}</h3><div id="s-sound"></div></div>` : ""}<button class="btn ghost sm" id="s-thclose">${E(ZG.t("Готово"))}</button></div>` : ""}
      </div>

      <div id="s-crs"></div>
      ${run ? `<div class="panel s-resume"><div><div class="s-kicker">${E(ZG.t("Незавершений раунд"))}</div><b>${E(modeTitle(run.mode))} · ${run.i}/${run.queue.length}</b></div>
        <div class="row"><button class="btn" id="s-resume">▶ ${E(ZG.t("Продовжити"))}</button><button class="btn ghost sm" id="s-resx">${E(ZG.t("Почати спочатку"))}</button></div></div>` : ""}
      ${ch ? `<div class="panel s-chal">
        <div class="s-chal-x" aria-hidden="true"><i></i><i></i></div>
        <div><div class="s-kicker">${E(ZG.t("Виклик"))}</div>
        <b class="s-chal-t">${E(ZG.t("{0} кидає виклик: {1}/{2} за {3}. Поб'єш?", ch.n, ch.right, ch.total, fmtMs(ch.ms)))}</b></div>
        <button class="btn alt" id="s-chal">${E(ZG.t("Прийняти виклик"))}</button>
      </div>` : ""}

      <div class="panel s-rank${P.sessions.length ? "" : " empty"}">
        <div class="s-rank-top">
          <div class="s-rbox">
            <div class="s-rlabel">${E(ZG.t("Рейтинг знань"))}</div>
            <div class="s-rating">${r}</div>
            ${leagueChip(lg)}
          </div>
          <div class="s-stats">
            <div class="s-stat"><b>${s.master}<span>/${s.total}</span></b><small>${E(ZG.t("Майстер"))}</small></div>
            <div class="s-stat"><b class="${s.runaways ? "bad" : ""}">${s.runaways}</b><small>${E(ZG.t("Втікачі"))}</small></div>
            <div class="s-stat"><b>${Object.keys(P.badges).length}</b><small>${E(ZG.t("Бейджі"))}</small></div>
          </div>
        </div>
        <div class="s-next">${nx ? `<span class="mute">${E(ZG.t("До ліги «{0}»: {1}", leagueName(nx[1]), nx[0] - r))}</span>` : `<span class="gold">${E(ZG.t("Найвища ліга"))}</span>`}
          <div class="bar"><i style="width:${Math.max(3, Math.min(100, nxPct))}%"></i></div></div>
        ${P.sessions.length ? `<div class="s-maphead"><span>${E(ZG.t("Карта майстерності"))}</span><span class="mute">${E(ZG.t("Майстер {0}/{1}", s.master, s.total))} · ${E(ZG.t("Втікачі: {0}", s.runaways))}</span></div>
        <div class="s-map">${map}</div>
        <div class="s-legend">${L.map((n, i) => `<span><i class="s-cell l${i}"></i>${E(n)}</span>`).join("")}<span><i class="s-cell l1 rw"></i>${E(ZG.t("втікач"))}</span></div>` : ""}
        <div class="s-prost mute">${E(proStatus())}</div>
      </div>

      ${afterSimHtml()}
      ${revengeInfoHtml()}

      <h2 class="s-h">${E(ZG.t("Обери режим"))}</h2>
      <div id="s-pay"></div>
      <div class="s-modes">${tiles}</div>
      ${P.sessions.length && G.ag !== "k" ? `<div class="s-repwrap"><button class="btn ghost wide" id="s-rep">📨 ${E(ZG.t("Звіт репетитору"))}</button><div class="s-repbox" id="s-repbox" hidden></div></div>` : ""}
      <button class="panel s-sheetbtn" id="s-sheet"><span class="s-sheet-i" aria-hidden="true">📄</span><span><b>${E(ZG.t("Шпаргалка"))}</b><small>${E(ZG.t("Уся тема на одній сторінці — роздрукуй або збережи PDF"))}</small></span></button>

      ${historyHtml()}
      ${bil() ? `<section class="panel s-lvlblock" id="s-lvl"><h3>${E(ZG.t("Рівень"))}</h3>${ZG.bil.tiles(G.id)}</section>` : ""}
      ${badgesHtml()}
    </div>`;

    /* події */
    ZG.$("#s-lib").onclick = goLib; bindGear(null);
    courseStrip("#s-crs", false);
    { const lb = ZG.$("#s-lvl"); if (lb) ZG.bil.bindTiles(lb, G.id); }
    if (run) { ZG.$("#s-resume").onclick = () => { snd("ui_click"); resumeRun(); }; ZG.$("#s-resx").onclick = () => { dropRun(); hub(); }; }
    ZG.$("#s-style").onclick = () => { ui.themeOpen = !ui.themeOpen; hub(); if (ui.themeOpen) { const h = ZG.$(".s-head"); if (h && h.getBoundingClientRect().top < 0) h.scrollIntoView({ block: "start" }); } }; /* на широкому екрані кнопка збоку, а стилі — у картці вгорі */
    if (ui.themeOpen) {
      ZG.themePicker(ZG.$("#s-themes"), () => hub());
      if (ZG.sound && ZG.$("#s-sound")) { try { ZG.sound.settingsUI(ZG.$("#s-sound"), { noCustom: true }); } catch (e) {} }
      ZG.$("#s-thclose").onclick = () => { ui.themeOpen = false; hub(); };
    }
    ZG.$$("[data-l]").forEach((b) => (b.onclick = () => { ZG.setLang(b.dataset.l); hub(); }));
    ZG.$("#s-sheet").onclick = () => { snd("ui_click"); ZG.openSheet(ZG.priv ? ZG.priv.param(G) : G.raw, "1"); };
    const rb = ZG.$("#s-rep");
    if (rb) rb.onclick = () => {
      const box = ZG.$("#s-repbox"), txt = ZG.cards.reportText(G, P), lnk = ZG.cards.reportLink(G, P);
      box.hidden = false;
      box.innerHTML = `<p class="mute small">${E(ZG.t("Надішли репетитору — він відкриє посилання, і звіт з’явиться в його кабінеті. Більше нічого про тебе не передається."))}</p>${ZG.shareButtons("s-repsh", txt, lnk, { noTelegram: G.cc !== "UA", main: ZG.t("Надіслати звіт") })}`;
      ZG.bindShare("s-repsh", txt, lnk);
    };
    if (ch) ZG.$("#s-chal").onclick = () => { snd("ui_click"); startMode("challenge"); };
    ZG.$$(".s-tile").forEach((b) => (b.onclick = () => {
      const m = modes.find((x) => x.id === b.dataset.m);
      if (!m) return;
      snd("ui_click");
      if (m.gate) { ZG.toast(m.gate); return; }
      if (m.off) { ZG.toast(m.offWhy || m.sub); return; }
      if (m.pro && !ZG.pro.can(m.pro)) { showPay(m.pro); return; }
      startMode(m.id);
    }));
    bindAfterSim();
    if (ui.pay) { const f = ui.pay; ui.pay = ""; showPay(f); }
  }

  /* ---------- Pro: чесний блок ---------- */
  function showPay(feature) {
    const el = ZG.$("#s-pay");
    if (!el) return;
    el.innerHTML = "";
    if (ZG.paywall) { try { ZG.paywall(el, feature, G); } catch (e) { payFallback(el, feature); } } else payFallback(el, feature);
    // якщо paywall запустив пробний період — оновити хаб
    el.addEventListener("click", () => setTimeout(() => { if (ZG.pro.can(feature) && ZG.$("#s-pay") === el) hub(); }, 60));
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function payFallback(el, feature) {
    const adult = ZG.pro.who() === "adult", used = ZG.pro.trialUsed() || ZG.pro.trialLeft() !== null;
    const what = { boss: ZG.t("Бос теми"), speed: ZG.t("Спідран"), sim: ZG.t("Симулятор контрольної"), themes: ZG.t("Усі стилі") }[feature] || "Pro";
    el.innerHTML = `<div class="panel s-pay">
      <div class="s-kicker">Pro · ${E(what)}</div>
      <h3>${E(ZG.t("Це в Pro"))}</h3>
      <p>${!adult ? "" : used ? E(ZG.t("Пробний період уже використано.")) : E(ZG.t("Можна спробувати 14 днів безкоштовно — без оплати й без картки."))}</p>
      <div class="row">
        ${adult && !used ? `<button class="btn" id="s-trial">${E(ZG.t("Спробувати 14 днів безкоштовно"))}</button>` : ""}
        <button class="btn ghost" id="s-tell">${E(ZG.t("Pro відкривають батьки"))}</button>
        <button class="btn ghost sm" id="s-payx">${E(ZG.t("Закрити"))}</button>
      </div><div id="s-parbox" hidden>${ZG.parentsBox ? ZG.parentsBox() : ""}</div></div>`;
    const tr = ZG.$("#s-trial", el);
    if (tr) tr.onclick = () => ZG.acctUI ? ZG.acctUI.tryTrial(hub) : null;
    const tl = ZG.$("#s-tell", el);
    if (tl) tl.onclick = () => { const pb = ZG.$("#s-parbox", el); if (pb) pb.hidden = false; tl.remove(); };
    ZG.$("#s-payx", el).onclick = () => { el.innerHTML = ""; };
  }

  /* ---------- після справжньої контрольної ---------- */
  function pendingSim() {
    for (let i = P.sims.length - 1; i >= 0; i--) { const x = P.sims[i]; if (x.real == null && !x.skip) return x; }
    return null;
  }
  function afterSimHtml() {
    const sm = pendingSim();
    if (!sm || kidAge()) return ""; /* у молодших класах бальних оцінок немає — не просимо вводити оцінку */
    const rows = KEYS.map((k) => `<label class="ck s-ck"><input type="checkbox" value="${k}"><span>${ZG.fmt(BY[k][0])} <span class="mute">→ ${fmtAlts(splitAlts(BY[k][1]))}</span></span></label>`).join("");
    return `<div class="panel s-after">
      <div class="s-kicker">${E(ZG.t("Після справжньої контрольної"))}</div>
      <h3>${E(ZG.t("Як пройшла {0}?", examName(sm.ex)))}</h3>
      <p class="mute">${E(ZG.t("Симулятор {0}: прогноз {1}. Введи справжню оцінку — порівняємо.", fmtDate(sm.ts), gl(sm.pred)))}</p>
      <label class="f" for="s-real">${E(ZG.t("Оцінка (шкала {0})", country().scale))}</label>
      <input id="s-real" class="s-realin" inputmode="decimal" autocomplete="off" enterkeyhint="done">
      <details class="s-det"><summary>${E(ZG.t("Що було неправильно в контрольній? (необов'язково)"))}</summary>
        <p class="mute">${E(ZG.t("Познач картки — з них збереться реванш. Якщо нічого не позначиш, візьмемо помилки симулятора."))}</p>${rows}</details>
      <p class="s-micro">${E(ZG.t("Рейтинг росте, коли тренуєшся, а не коли вводиш оцінку"))}</p>
      <div class="row"><button class="btn" id="s-realok">${E(ZG.t("Зберегти"))}</button><button class="btn ghost sm" id="s-realskip">${E(ZG.t("Пропустити"))}</button></div>
    </div>`;
  }
  function bindAfterSim() {
    const sm = pendingSim();
    if (!sm || !ZG.$("#s-realok")) return;
    /* прогрес могла оновити інша вкладка — беремо той самий запис із нього */
    const cur = () => P.sims.find((x) => x.ts === sm.ts) || sm;
    ZG.$("#s-realskip").onclick = () => { cur().skip = 1; save(); hub(); };
    ZG.$("#s-realok").onclick = () => {
      const raw = ZG.$("#s-real").value.trim();
      const pct = ZG.gradeOk(raw, G.cc) ? ZG.gradeToPct(raw, G.cc) : null;
      if (pct == null) { ZG.toast(ZG.t("Введи оцінку числом за шкалою {0}", country().scale), true); ZG.$("#s-real").focus(); return; }
      const rec = cur();
      rec.real = parseFloat(raw.replace(",", "."));
      rec.realPct = pct;
      const checked = ZG.$$(".s-ck input:checked").map((x) => x.value);
      const keys = uniq(checked.length ? checked : (sm.wrong || [])).filter((k) => BY[k]);
      if (keys.length) {
        P.revenge = { keys, from: sm.ts };
        /* помилка на справжній контрольній: картка, що була «Знаю», повертається у «Вчу», інакше реванш закривався б ще до гри (26.12) */
        keys.forEach((k) => { const c = ZG.progress.card(P, k); if (c.lvl >= 3) c.lvl = 1; c.due = ZG.now(); });
      }
      let oracle = false;
      if (Math.abs((sm.predPct || 0) - pct) <= 0.1) oracle = ZG.progress.award(P, "oracle");
      save();
      hub();
      if (oracle) ZG.banner(ZG.t("Точний прогноз"), ZG.t("Симулятор вгадав твою оцінку"));
      else ZG.toast(ZG.t("Прогноз {0} → Реальність {1}", gl(rec.pred), gl(rec.real)));
    };
  }
  function revengeInfoHtml() {
    const rv = P.revenge;
    if (!rv || !rv.keys || !rv.keys.length) return "";
    if (rv.done) return "";
    const ks = rv.keys.filter((k) => BY[k]);
    const ok = ks.filter((k) => lvl(k) >= 3).length;
    return `<div class="panel s-rev">
      <div class="s-kicker">${E(ZG.t("Реванш"))}</div>
      <h3>${E(ZG.t("Помилки контрольної: {0}/{1} закріплено", ok, ks.length))}</h3>
      <div class="bar"><i style="width:${ks.length ? Math.round((ok / ks.length) * 100) : 0}%"></i></div>
      <p class="mute s-revp">${E(ZG.t("Кожна картка має дійти до «Знаю»: дай правильну відповідь з першої спроби — і помилку закрито."))}</p>
    </div>`;
  }
  function historyHtml() {
    const done = P.sims.filter((x) => x.real != null && x.realPct != null).slice(-8);
    if (!done.length) return "";
    const last = done[done.length - 1];
    const W = 320, H = 150, pad = 26, n = done.length;
    const X = (i) => (n === 1 ? W / 2 : pad + (i * (W - 2 * pad)) / (n - 1));
    const Y = (p) => H - 22 - p * (H - 44);
    const line = (f) => done.map((x, i) => X(i).toFixed(1) + "," + Y(f(x)).toFixed(1)).join(" ");
    const dots = (f, cls) => done.map((x, i) => `<circle class="${cls}" cx="${X(i).toFixed(1)}" cy="${Y(f(x)).toFixed(1)}" r="4"></circle>`).join("");
    const lbl = done.map((x, i) => `<text class="s-ch-t" x="${X(i).toFixed(1)}" y="${(Y(x.realPct) - 9).toFixed(1)}" text-anchor="middle">${E(gl(x.real))}</text>`).join("");
    return `<div class="panel s-hist">
      <div class="s-kicker">${E(ZG.t("Прогноз і реальність"))}</div>
      <h3>${E(ZG.t("Прогноз {0} → Реальність {1}", gl(last.pred), gl(last.real)))}</h3>
      <svg class="s-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${E(ZG.t("Історія прогнозів"))}">
        <line class="s-ch-ax" x1="${pad}" x2="${W - pad}" y1="${Y(0)}" y2="${Y(0)}"></line>
        <line class="s-ch-ax" x1="${pad}" x2="${W - pad}" y1="${Y(1)}" y2="${Y(1)}"></line>
        ${n > 1 ? `<polyline class="s-ch-pred" points="${line((x) => x.predPct)}"></polyline><polyline class="s-ch-real" points="${line((x) => x.realPct)}"></polyline>` : ""}
        ${dots((x) => x.predPct, "s-ch-pd")}${dots((x) => x.realPct, "s-ch-rd")}${lbl}
      </svg>
      <div class="s-chleg"><span><i class="pd"></i>${E(ZG.t("Прогноз"))}</span><span><i class="rd"></i>${E(ZG.t("Реальність"))}</span></div>
    </div>`;
  }
  function badgesHtml() {
    /* бейджі режимів, яких у грі цього віку немає, не обіцяємо — лише якщо вже здобуті (26.12) */
    const no = (ZG.isTeen(G.ag) ? [] : ["speed"]).concat(kidAge() ? ["revenge", "oracle"] : [], G.ag === "k" ? ["boss", "iron", "streak10"] : [], KEYS.length < 10 ? ["master10"] : []);
    const ids = Object.keys(ZG.BADGES).filter((id) => P.badges[id] || no.indexOf(id) < 0);
    const got = ids.filter((id) => P.badges[id]).length;
    /* поки немає жодного бейджа — список згорнутий, щоб не тиснув на першому вході */
    return `<details class="panel s-badges"${got ? " open" : ""}><summary class="s-kicker">${E(ZG.t("Бейджі"))} · ${got}/${ids.length}</summary>
      <div class="s-bgrid">${ids.map((id) => {
        const b = badgeInfo(id), got = !!P.badges[id];
        return `<div class="s-badge${got ? " got" : ""}"><span class="s-medal" aria-hidden="true"></span><b>${E(b.name)}</b><small>${E(b.desc)}${b.rare ? " · " + E(b.rare) : ""}</small></div>`;
      }).join("")}</div></details>`;
  }

  /* ---------- запуск режимів ---------- */
  function pickTrain(nOver, pool) {
    const ks = (pool || KEYS).slice();
    const score = (k) => {
      const s = st(k);
      if (!s) return 2.5 + Math.random();
      let v = 0;
      if (ZG.mastery.isRunaway(s)) v += 4;
      if (ZG.mastery.isDue(s)) v += 3 + (4 - s.lvl) * 0.3;
      v += (P.items[k] || 0) * 0.5;
      return v + Math.random() * 0.6;
    };
    const due = ks.filter((k) => ZG.mastery.isDue(st(k))).length;
    const n = nOver != null ? Math.min(ks.length, nOver) : G.ag === "k" ? Math.min(ks.length, 8) : Math.min(ks.length, Math.max(10, Math.min(15, due)));
    return ZG.shuf(ks.map((k) => [k, score(k)]).sort((a, b) => b[1] - a[1]).slice(0, n).map((x) => x[0]));
  }
  function hardest(n) {
    const sc = (k) => (P.items[k] || 0) + (ZG.mastery.isRunaway(st(k)) ? 1.5 : 0) + (st(k) ? st(k).lapses * 0.3 : 0) - lvl(k) * 0.2 + Math.random() * 0.2;
    return KEYS.slice().sort((a, b) => sc(b) - sc(a)).slice(0, n);
  }

  function startMode(id, opt) {
    ui.pay = "";
    const n = KEYS.length;
    if (!n && id !== "eq") { ZG.toast(ZG.t("У цій грі немає карток"), true); return; }
    switch (id) {
      case "train": {
        const cs = courseSet(), cur = G.kc ? curStage() : null;
        if (cs && cur) { const c = ccNow(); if (ZG.course.once("st:" + c.d.id + "." + cur.ti)) courseEv("stage_start", cur.j + 1, true, cur.ti); }
        if (cs) return session({ mode: "train", keys: coursePick(cs), retry: G.ag === "k" ? 1 : 2, choice: cs.lv === "e", typed: cs.lv === "h", stage: cur ? cur.ti : undefined, stageJ: cur ? cur.j : undefined });
        return session({ mode: "train", keys: pickTrain(), retry: G.ag === "k" ? 1 : 2 });
      }
      case "runaways": {
        const ks = KEYS.filter((k) => ZG.mastery.isRunaway(st(k)));
        if (!ks.length) { ZG.toast(ZG.t("Втікачів немає — чисто")); return; }
        return session({ mode: "runaways", keys: ZG.shuf(ks), retry: 3, typed: true });
      }
      case "boss": {
        const hp = Math.min(n, 12);
        return session({ mode: "boss", keys: ZG.shuf(hardest(hp)), boss: true, lives: 3, typed: ZG.isTeen(G.ag) });
      }
      case "speed": return session({ mode: "speed", keys: ZG.shuf(KEYS).slice(0, Math.min(15, n)), speed: true, typed: true });
      case "iron": return session({ mode: "iron", keys: ZG.shuf(KEYS), iron: true, typed: true });
      case "eq": return eqStart();
      case "sim": return simSetup();
      case "simrun": return session({ mode: "sim", keys: ZG.shuf(KEYS).slice(0, opt.n), sim: true, typed: true, ex: opt.ex });
      case "revenge": {
        const rv = P.revenge || { keys: [] };
        const ks = rv.keys.filter((k) => BY[k] && lvl(k) < 3);
        if (!ks.length) { ZG.toast(ZG.t("Реванш завершено")); return; }
        return session({ mode: "revenge", keys: ZG.shuf(ks), retry: 2, typed: true });
      }
      case "challenge": {
        const c = ZG.student.challengeTarget;
        const k = Math.min(n, (c && c.total) || 10);
        return session({ mode: "challenge", keys: ZG.shuf(KEYS).slice(0, k), typed: true, timer: ZG.isTeen(G.ag), chal: c });
      }
    }
  }

  /* ---------- симулятор: налаштування ---------- */
  function simSetup() {
    onEnter = null; clearTick();
    const exams = (country().exams || ["Тест"]).filter((x) => !(kidAge() && /НМТ|Matura|Abitur|Eindexamen|CE\b/.test(x))); /* молодшим — без випускних іспитів */
    let ex = exams.includes(G.ex) ? G.ex : G.ex || exams[0];
    const all = exams.includes(ex) ? exams : [ex].concat(exams);
    const n = KEYS.length;
    const sizes = [10, 20].filter((x) => x < n).concat([n]);
    let size = sizes.includes(20) ? 20 : sizes[sizes.length - 1];
    if (sizes.includes(10) && !sizes.includes(20)) size = n;
    const render = () => {
      app().innerHTML = `<div class="s-simset">
        <div class="panel s-hero">
          <div class="s-kicker">${E(ZG.t("Симулятор контрольної"))}</div>
          <h2>${E(G.t)}</h2>
          <p class="mute">${E(ZG.t("Як справжня контрольна: без підказок, відповіді перевіримо в кінці. Потім — бали, ймовірна оцінка й розбір помилок."))}</p>
          <label class="f">${E(ZG.t("Тип контрольної"))}</label>
          <div class="seg" id="s-ex">${all.map((x) => `<button data-x="${E(x)}" aria-pressed="${x === ex}">${E(examName(x))}</button>`).join("")}</div>
          <label class="f">${E(ZG.t("Кількість питань"))}</label>
          <div class="seg" id="s-n">${sizes.map((x) => `<button data-n="${x}" aria-pressed="${x === size}">${x === n ? E(ZG.t("Усі ({0})", n)) : x}</button>`).join("")}</div>
          <p class="s-micro">${E(ZG.t("Прогноз — це підказка, а не справжня оцінка."))}</p>
        </div>
        <div class="row"><button class="btn s-big" id="s-simgo">${E(ZG.t("Почати контрольну"))}</button><button class="btn ghost" id="s-hub">${E(ZG.t("До меню гри"))}</button></div>
      </div>`;
      ZG.$$("#s-ex [data-x]").forEach((b) => (b.onclick = () => { ex = b.dataset.x; render(); }));
      ZG.$$("#s-n [data-n]").forEach((b) => (b.onclick = () => { size = +b.dataset.n; render(); }));
      ZG.$("#s-simgo").onclick = () => startMode("simrun", { n: size, ex });
      ZG.$("#s-hub").onclick = hub; onSubExit = hub; enterSub();
    };
    render();
  }

  /* ---------- СЕСІЯ ---------- */
  function session(cfg) {
    clearTick(); clearBanners(); dropRun();
    applyDiff(cfg);
    const S = {
      cfg, mode: cfg.mode,
      queue: cfg.keys.map((k) => ({ k, dir: null })),
      planned: cfg.keys.length, i: 0, right: 0, total: 0, streak: 0, best: 0,
      t0: ZG.now(), m0: mono(), r0: rating(), lv0: {}, dRating: 0, wrong: [], log: [], retries: {},
      lives: cfg.lives || 0, hp: cfg.boss ? cfg.keys.length : 0, hpMax: cfg.keys.length,
      penalty: 0, activeMs: 0, qStart: 0, paused: true, dead: false, flash: null, lastOk: {},
    };
    KEYS.forEach((k) => (S.lv0[k] = lvl(k)));
    S.stage = cfg.stage; S.stageJ = cfg.stageJ; liveS = S;
    if (pre() && !cfg.sim) return renderIntro(S);
    renderQ(S);
  }
  /** Перед раундом малечі: велике «Завдання» — гра читає його вголос, дитина може послухати ще раз. */
  function renderIntro(S) {
    onEnter = null;
    const tk = kidTask();
    app().innerHTML = `<div class="s-play s-intro">
      <div class="s-topbar"><button class="btn ghost sm" id="s-exit">← ${E(ZG.t("До меню гри"))}</button><span class="s-modename">${E(G.t)}</span>${gearHtml()}</div>
      <div class="panel s-introcard">
        <button type="button" class="s-introsay" id="s-isay" aria-label="${E(ZG.t("Послухати завдання"))}">🔊</button>
        <p class="s-introtxt">${E(tk)}</p>
        <button class="btn s-big s-introgo" id="s-igo">▶ ${E(ZG.t("Почати"))}</button>
      </div>
    </div>`;
    const say = () => ZG.speak(tk, { cc: G.cc, sb: gsb() });
    ZG.$("#s-isay").onclick = say; bindGear(S);
    onSubExit = hub; ZG.$("#s-exit").onclick = () => onSubExit(); enterSub();
    const go = () => { snd("ui_click"); S.t0 = ZG.now(); S.m0 = mono(); renderQ(S); };
    ZG.$("#s-igo").onclick = go; onEnter = go;
    if (ZG.touched && voiceOn()) setTimeout(say, 0);
    /* перше питання — озвучити заздалегідь */
    if (S.queue[0] && ZG.speakPrefetch) ZG.speakPrefetch(sayText(itemView(S.queue[0])), G.cc, { sb: gsb() });
  }

  function itemView(it) {
    const p = BY[it.k];
    if (it.dir === 1) {
      const alts = uniq(G.p.filter((q) => ZG.norm(q[1]) === ZG.norm(p[1])).map((q) => q[0]));
      return { prompt: p[1], alts, label: lb(G.q), from: lb(G.a), expl: p[2] || "" };
    }
    let alts = splitAlts(p[1]);
    /* малечі показуємо одну правильну картинку — найдоречнішу: не тварину/людину, якщо питаємо про тварину (🐶 → 🏠, а не 🐕‍🦺) */
    if (pre() && alts.length > 1) {
      const bad = (a) => (LIVING.test(a) && LIVING.test(p[0]) ? 1 : 0);
      alts = alts.map((a, i) => [a, i]).sort((x, y) => bad(x[0]) - bad(y[0]) || x[1] - y[1]).map((x) => x[0]);
    }
    return { prompt: p[0], alts, label: lb(G.a), from: lb(G.q), expl: p[2] || "" };
  }
  /* стандартні підписи «Питання»/«Відповідь» перекладаємо, власні підписи автора гри — як є */
  const lb = (x) => (x === "Питання" || x === "Відповідь" ? ZG.t(x) : x);
  function useChoice(it, cfg) {
    if (G.ag === "k" || cfg.choice) return true;
    if (cfg.typed) return false;
    const l = lvl(it.k);
    if (G.ag === "p") return l < 2;
    return l === 0;
  }
  function options(it, v) {
    const all0 = uniq(G.p.map((q) => (it.dir === 1 ? q[0] : splitAlts(q[1])[0] || q[1])));
    /* добираючи хибні варіанти з відповідей інших карток, беремо схожі за типом і довжиною: число — до числа, слово — до слова (а не «4» і «кавоварка» поруч) */
    const isNum = (x) => /^[\d\s.,:\/+\-×÷=%°]+$/.test(String(x).trim());
    const a0 = v.alts[0] || "";
    const same = all0.filter((c) => isNum(c) === isNum(a0));
    const all = (same.length >= 3 ? same : all0).map((c) => [c, Math.abs(String(c).length - String(a0).length) + Math.random() * 4]).sort((x, y) => x[1] - y[1]).map((x) => x[0]);
    const taken = new Set(v.alts.map(ZG.norm));
    /* «6» і «шість» — та сама відповідь: не ставимо їх поруч як різні варіанти (28.12) */
    { const has = taken.has.bind(taken), sb = ZG.subjectOf ? ZG.subjectOf(G.id, G) : G.sb; taken.has = (n) => has(n) || (!ZG.LANG_SUBJ.includes(sb) && ZG.sameNumber && [...taken].some((x) => ZG.sameNumber(x, n))); }
    const pick = [];
    /* свої хибні варіанти картки (з тієї ж теми, від AI) — у першу чергу; малечі — 2, іншим — 3 */
    const own = it.dir === 1 ? [] : String(BY[it.k][3] || "").split("|").map((x) => x.trim()).filter(Boolean);
    if (own.length) {
      const want = 3;
      ZG.shuf(own).forEach((c) => { const n = ZG.norm(c); if (pick.length < want && !taken.has(n)) { pick.push(c); taken.add(n); } });
      const fill = pre() ? 3 : 2; /* малечі — завжди 4 картинки: добираємо відповідями інших карток, але не альтернативами цієї */
      all.forEach((c) => { if (pick.length < fill && !taken.has(ZG.norm(c))) { pick.push(c); taken.add(ZG.norm(c)); } });
      return ZG.shuf([v.alts[0]].concat(pick));
    }
    (P.conf[it.k] || []).forEach((c) => {
      if (pick.length >= 2) return;
      const n = ZG.norm(c);
      if (!taken.has(n) && all0.some((a) => ZG.norm(a) === n)) { pick.push(all0.find((a) => ZG.norm(a) === n)); taken.add(n); }
    });
    { const fill = pre() ? 3 : 2; all.forEach((c) => { if (pick.length < fill && !taken.has(ZG.norm(c))) { pick.push(c); taken.add(ZG.norm(c)); } }); }
    return ZG.shuf([v.alts[0]].concat(pick));
  }
  /* поблажливе порівняння: без лапок і кінцевої крапки/знаків («Земля.» = «Земля», «Хто написав Кобзар» = «Хто написав «Кобзар»») */
  const loose = (x) => ZG.norm(x).replace(/[«»"“”„'’`]/g, "").replace(/[\s.,!?;:…]+$/g, "").replace(/\s+/g, " ").trim();
  /** Усі відповіді гри з хибними варіантами й питаннями (ті питають у зворотному напрямку). */
  let gaFor = null, gaSet = null;
  function gameAnswers() {
    if (gaFor !== G) {
      gaFor = G; gaSet = new Set();
      G.p.forEach((p) => { splitAlts(p[1]).concat(splitAlts(p[0]), String(p[3] || "").split("|")).forEach((x) => { const n = ZG.norm(x); if (n) gaSet.add(n); }); });
    }
    return gaSet;
  }
  function judge(input, alts, q) {
    const raw = String(input == null ? "" : input).trim();
    if (!raw) return "empty";
    let near = false;
    for (const a of alts) {
      if (ZG.isIon(a)) {
        /* 29.12: йон чи рівняння можна ввести як завгодно (SO₄²⁻, SO4^2-, SO4 2-, SO42-), але великі й малі літери розрізняємо, як у формулах (G.cs): na+ ≠ Na+ */
        const x = ZG.chemKey(raw), y = ZG.chemKey(a);
        if (x === y || (!G.cs && x.toLowerCase() === y.toLowerCase())) return "ok";
        if (x.toLowerCase() === y.toLowerCase()) near = true;
      } else if (G.cs && ZG.isChem(a)) {
        if (ZG.tight(raw) === ZG.tight(a)) return "ok";
        if (ZG.norm(raw).replace(/\s/g, "") === ZG.norm(a).replace(/\s/g, "")) near = true;
      } else if (ZG.norm(raw) === ZG.norm(a) || loose(raw) === loose(a) || (/[\d\/+*=×÷^()]/.test(a) && ZG.norm(raw).replace(/\s+/g, "") === ZG.norm(a).replace(/\s+/g, ""))) return "ok";
    }
    if (near) return "case";
    if (alts.length && alts.every(ZG.isIon)) return "no"; /* NH4- ≠ NH4+: за числом чи як описку йони не зараховуємо */
    /* 13.12: число збігається — зараховуємо («450» = «450 м», «1» = «на 1 мм рт. ст.») */
    for (const a of alts) if (!ZG.isChem(a) && ZG.numMatch && ZG.numMatch(raw, a)) return "ok";
    /* 27.12: «6» = «шість» = «шість ніг», якщо питання не про саме слово і не про мову */
    if (q != null) { const sb = ZG.subjectOf ? ZG.subjectOf(G.id, G) : G.sb; for (const a of alts) if (!ZG.isChem(a) && ZG.numWordMatch(raw, a, q, sb)) return "ok"; }
    /* «нітрит» замість «нітрат» — сусідні клавіші, але це інша відповідь із цієї ж гри, а не описка */
    if (gameAnswers().has(ZG.norm(raw))) return "no";
    for (const a of alts) if (!(G.cs && ZG.isChem(a)) && ZG.isTypo(raw, a)) return "typo";
    return "no";
  }
  function noteConfusion(k, wrongText, dir) {
    const n = ZG.norm(wrongText);
    if (!n) return;
    const pool = G.p.map((q) => (dir === 1 ? q[0] : q[1]));
    const hit = pool.find((a) => splitAlts(a).some((x) => ZG.norm(x) === n));
    if (!hit) return;
    const arr = (P.conf[k] = (P.conf[k] || []).filter((x) => ZG.norm(x) !== n));
    arr.unshift(wrongText);
    if (arr.length > 4) arr.length = 4;
  }

  /** Верхній рядок гри: вихід, назва режиму з прогресом, лічильник, серія, ритм. У боса й спідрану прогрес — у їхньому табло. */
  function shellTop(S) {
    const N = S.queue.length, own = S.cfg.boss || S.cfg.speed, tier = S.streak >= 10 ? 3 : S.streak >= 5 ? 2 : S.streak >= 3 ? 1 : 0;
    const name = modeTitle(S.mode) + (S.stageJ != null && stages().length > 1 ? " · " + ZG.t("Етап {0} з {1}", S.stageJ + 1, stages().length) : "");
    return `<div class="s-topbar"><button class="btn ghost sm" id="s-exit" aria-label="${E(ZG.t("До меню гри"))}">←</button>
      <div class="s-tmid"><span class="s-modename">${E(name)}${S.cfg.iron ? ` <span class="s-shield" aria-hidden="true"></span>` : ""}</span>${own ? "" : `<div class="bar s-prog"><i style="width:${Math.round((S.i / N) * 100)}%"></i></div>`}</div>
      ${own ? "" : `<span class="s-count">${Math.min(S.i + 1, N)}/${N}</span>`}
      ${!own && S.cfg.timer ? `<span class="s-timer sm" id="s-timer">0.0</span>` : ""}
      ${!own && tier && !S.cfg.sim ? `<span class="s-combo t${tier}"><i class="s-flame"></i>x${S.streak}</span>` : ""}
      ${gearHtml()}</div>`;
  }
  const S_DOWN = `<button type="button" class="s-down" tabindex="-1" aria-hidden="true"></button>`;
  function hudHtml(S) {
    if (S.cfg.boss) {
      const hpPct = Math.round((S.hp / S.hpMax) * 100);
      return `<div class="s-bosshud">
        <div class="s-boss${S.flash && S.flash.hit ? " hit" : ""}${S.flash && S.flash.hurt ? " taunt" : ""}" aria-hidden="true"><i class="s-eye l"></i><i class="s-eye r"></i><i class="s-maw"></i></div>
        <div class="s-bossinfo"><div class="s-bossname">${E(ZG.t("Бос теми"))} <span class="mute">${E(ZG.t("HP {0}/{1}", S.hp, S.hpMax))}</span></div>
          <div class="s-hp"><i style="width:${hpPct}%"></i></div>
          <div class="s-lives" aria-label="${E(ZG.t("Життя: {0}", S.lives))}">${[0, 1, 2].map((i) => `<i class="s-heart${i < S.lives ? "" : " lost"}"></i>`).join("")}</div></div>
      </div>`;
    }
    if (S.cfg.speed) {
      const N = S.queue.length;
      return `<div class="s-speedhud">
        <div class="s-timer" id="s-timer">0.0</div>
        <div class="s-race"><span>${E(ZG.t("Ти"))}</span><div class="bar"><i style="width:${Math.round((S.i / N) * 100)}%"></i></div></div>
        ${P.best.speed ? `<div class="s-race ghost"><span>${E(ZG.t("Привид"))}</span><div class="bar"><i id="s-ghost" style="width:0%"></i></div><small class="mute">${E(fmtMs(P.best.speed))}</small></div>` : `<div class="mute s-race-no">${E(ZG.t("Перший забіг — він стане твоїм привидом"))}</div>`}
        ${S.penalty ? `<div class="bad s-pen">${E(ZG.t("Штраф +{0} с", S.penalty / 1000))}</div>` : ""}
      </div>`;
    }
    return "";
  }

  function startTick(S) {
    clearTick();
    if (!S.cfg.speed && !S.cfg.timer) return;
    const up = () => {
      const el = ZG.$("#s-timer");
      if (!el) return clearTick();
      const t = S.activeMs + (S.paused ? 0 : mono() - S.qStart) + S.penalty;
      el.textContent = fmtMs(t);
      const g = ZG.$("#s-ghost");
      if (g && P.best.speed) g.style.width = Math.min(100, (t / P.best.speed) * 100).toFixed(1) + "%";
    };
    up();
    tick = setInterval(up, 100);
  }

  /* ---------- гра на нерухомому екрані (25.12, рішення власника: нічого не «пливе», кнопка не губиться) ----------
     .s-shell: угорі рядок прогресу, внизу кнопка дії — завжди на тому самому місці; сторінка не гортається взагалі.
     Середина (.s-scroll) спершу стискається (f1…f3: менші відступи й шрифт), і лише коли текст усе одно довший — гортається сама,
     із затемненим краєм і стрілкою «нижче є ще». */
  const shell = () => ZG.$("#app > .s-shell");
  function shellMore() {
    const sh = shell(), sc = sh && ZG.$(".s-scroll", sh); if (!sc) return;
    sh.classList.toggle("more", sc.scrollHeight - sc.clientHeight - sc.scrollTop > 6);
    sh.classList.toggle("above", sc.scrollTop > 6);
  }
  function shellFit() {
    const sh = shell(), sc = sh && ZG.$(".s-scroll", sh); if (!sc) return;
    const y = sc.scrollTop;
    sh.classList.remove("f1", "f2", "f3");
    for (const f of ["f1", "f2", "f3"]) { if (sc.scrollHeight <= sc.clientHeight + 1) break; sh.classList.add(f); }
    sc.scrollTop = y; shellMore();
  }
  /** Відкрита клавіатура: екран гри займає рівно видиму частину над нею, тож кнопка «Перевірити» стоїть над клавіатурою. */
  function shellVV() {
    const st = document.documentElement.style, kb = VV && VV.scale < 1.05 && (baseH || window.innerHeight) - VV.height > 120; /* байдуже, де фокус: після відповіді клавіатура ще мить відкрита */
    st.setProperty("--vvt", kb ? Math.round(VV.offsetTop) + "px" : "0px"); st.setProperty("--vvh", kb ? Math.round(VV.height) + "px" : "100%");
    const sh = shell(); if (sh) sh.classList.toggle("tiny", !!kb && VV.height < 320); /* малий телефон або телефон боком із клавіатурою: лишаємо питання, поле й кнопки */
  }
  if (VV) { VV.addEventListener("resize", shellVV); VV.addEventListener("scroll", shellVV); }
  document.addEventListener("focusout", () => setTimeout(shellVV, 80));
  const shellRO = window.ResizeObserver ? new ResizeObserver(() => shellFit()) : null;
  let shellMO = null;
  if (!shellRO) window.addEventListener("resize", shellFit);
  try { document.fonts.addEventListener("loadingdone", shellFit); } catch (e) {}
  function shellWatch() {
    const sh = shell(), sc = sh && ZG.$(".s-scroll", sh); if (!sc) return;
    shellVV(); shellFit();
    sc.addEventListener("scroll", shellMore, { passive: true });
    ZG.$(".s-down", sh).onclick = () => sc.scrollBy({ top: sc.clientHeight * 0.8, behavior: "smooth" });
    if (shellRO) { shellRO.disconnect(); shellRO.observe(sc); }
    if (shellMO) shellMO.disconnect();
    /* з'явилася відповідь і пояснення: лишаємо вибраний і правильний варіанти, решту ховаємо; якщо все одно не вміщається — показуємо початок пояснення */
    shellMO = new MutationObserver(() => {
      sh.classList.toggle("done", !!ZG.$("#s-next", sh)); ZG.$$(".s-optw", sh).forEach((w) => w.classList.toggle("off", !w.querySelector(".right,.bad"))); shellFit();
      const fb = ZG.$("#s-fb", sh); if (!fb || !fb.firstChild) return;
      const over = fb.getBoundingClientRect().bottom - sc.getBoundingClientRect().bottom, top = fb.getBoundingClientRect().top - sc.getBoundingClientRect().top - 8;
      if (over > 0) { sc.scrollTop += Math.min(over, Math.max(0, top)); shellMore(); }
    });
    ["#s-fb", "#s-act"].forEach((q) => shellMO.observe(ZG.$(q, sh), { childList: true, subtree: q === "#s-fb" }));
  }
  /** «Далі» стоїть там, де щойно була «Перевірити» / «Не знаю»: подвійний тап чи затиснутий Enter не гортає картку. */
  const guard = (f) => { const t = mono(); return () => { if (mono() - t >= 350) f(); }; };

  /* ---------- малеча: уся гра на одному екрані (25.12, рішення власника) ----------
     Екран гри займає весь екран без прокрутки (css: .s-kidplay): шапка сайту схована, квадратики ділять вільне місце,
     а малюнок і напис заповнюють квадратик. Розміри рахує kidFit() — після кожної картки, відповіді й повороту екрана. */
  /* zg-side — на широкому екрані лого, «Меню» й налаштування стоять по боках гри (css, 26.12); zg-lock — раунд, який не можна поставити на паузу: випадковий дотик до «Меню» чи лого його б стер */
  const LOCK_MODES = ["speed", "sim", "challenge"];
  try { new MutationObserver(() => {
    const c = document.body.classList, round = !!ZG.$("#app > .s-kidplay, #app > .s-shell");
    c.toggle("zg-game", round); c.toggle("zg-side", !!ZG.$("#app > .s-hub, #app > .s-play, #app > .s-end, #app > .s-simset"));
    c.toggle("zg-lock", round && LOCK_MODES.some((m) => ZG.$("#app > .s-m-" + m)));
  }).observe(app(), { childList: true }); } catch (e) {}
  /** Прибрати порожні поля всередині малюнка: рамка svg — за самим малюнком, а не за полотном 100×100. */
  function kidCrop(svg) {
    if (svg.dataset.crop) return;
    svg.querySelectorAll('ellipse[opacity=".13"]').forEach((e) => e.remove()); /* тінь на підлозі забирала місце */
    try {
      const b = svg.getBBox(), m = 3; /* m — половина товщини контуру */
      if (!(b.width > 5 && b.height > 5)) return;
      const x = Math.max(0, b.x - m), y = Math.max(0, b.y - m), x2 = Math.min(100, b.x + b.width + m), y2 = Math.min(100, b.y + b.height + m);
      svg.setAttribute("viewBox", [x, y, x2 - x, y2 - y].map((n) => n.toFixed(1)).join(" ")); svg.dataset.crop = "1";
    } catch (e) {}
  }
  /** Розкласти картинки в коробці w×h якнайбільшими; oneRow — ряд «що далі?» не ламаємо на два. Повертає висоту. */
  function kidPack(box, w, h, oneRow) {
    const it = Array.from(box.children), n = it.length; if (!n) return 0;
    w -= 1; h -= 1; /* clientWidth округлює вгору — без запасу останній малюнок падав у новий ряд */
    let best = null;
    for (let c = oneRow ? n : 1; c <= n; c++) { const rows = Math.ceil(n / c), a = w / c, b = h / rows, z = Math.min(a, b); if (!best || z > best.z + 0.5) best = { z, a, b, rows }; }
    const ih = oneRow ? Math.min(best.b, best.a * 1.15) : best.b;
    it.forEach((e) => {
      const pic = e.classList.contains("pic"), z = Math.min(best.a, ih);
      e.style.width = Math.floor(pic ? best.a : z) + "px"; e.style.height = Math.floor(ih) + "px";
      e.style.fontSize = pic ? "" : Math.floor(z * 0.78) + "px";
      const v = pic && e.querySelector("svg"); if (v) kidCrop(v);
    });
    return Math.floor(ih) * best.rows;
  }
  /** Найбільший шрифт (однаковий для всіх els), з яким жоден напис не вилазить за висоту h(e) і не рве слово. */
  function kidText(els, max, min, h) {
    els = els.filter(Boolean); if (!els.length) return;
    const fits = (z) => { els.forEach((e) => (e.style.fontSize = z + "px")); return els.every((e) => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= h(e) + 1); };
    let z = Math.floor(max); while (z > min && !fits(z)) z--;
    els.forEach((e) => (e.style.fontSize = z + "px"));
  }
  function kidFit() {
    const root = ZG.$(".s-kidplay"), card = root && ZG.$("#s-card"); if (!card) return;
    const H = root.clientHeight, W = card.clientWidth;
    const qe = card.querySelector(".s-kq-emo"), qt = card.querySelector(".s-kq-txt");
    if (qe) { const n = qe.children.length; qe.style.height = kidPack(qe, qe.clientWidth, H * (H < 560 ? 0.15 : n > 6 ? 0.26 : 0.2), n <= 6) + "px"; }
    if (qt) kidText([qt], Math.min(38, W * 0.085), 16, () => H * (qe ? 0.13 : 0.24));
    const sh = (q) => Array.from(card.querySelectorAll(q)).filter((e) => e.offsetParent);
    const cell = (e) => { const b = e.closest(".s-opt"), c = getComputedStyle(b); return b.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom); };
    kidText(sh(".s-ko-txt"), Math.min(34, W * 0.075), 13, (e) => Math.max(18, cell(e) * 0.34));
    sh(".s-kt").forEach((e) => kidText([e], Math.min(46, W * 0.11), 12, cell));
    sh(".s-ko-emo").forEach((e) => kidPack(e, e.clientWidth, e.clientHeight));
  }
  const kidRO = window.ResizeObserver ? new ResizeObserver(() => kidFit()) : null;
  function kidWatch() {
    kidFit();
    if (kidRO) { kidRO.disconnect(); ZG.$$(".s-kidplay, .s-kidplay .s-opts").forEach((e) => kidRO.observe(e)); }
  }
  if (!kidRO) window.addEventListener("resize", kidFit);
  try { document.fonts.addEventListener("loadingdone", kidFit); } catch (e) {}
  /** Відповідь є: лишаємо тільки правильний малюнок — на весь простір. */
  function kidDone() {
    const p = ZG.$(".s-kidplay"); if (!p) return;
    p.classList.remove("retry"); p.classList.add("done");
    ZG.$$(".s-optw").forEach((w) => w.classList.toggle("isr", !!w.querySelector(".s-opt.right")));
    kidFit();
  }
  /** Варіант для малечі: картинка велика, слово (якщо є) — дрібно під нею. */
  function kidOpt(o, i) {
    /* картинка Зграї без слів → підпис її назвою (рішення власника 05.12: «у грі теж підписи картинок») */
    if (ZG.emojiOnly(o) && ZG.hasPic(o)) {
      const name = ZG.plain(o).replace(/\p{Extended_Pictographic}/gu, "").replace(/[\u200d\ufe0f]/g, "").replace(/\s+/g, " ").trim();
      if (name) return `<button class="s-opt s-kopt s-kopt2" data-i="${i}"><span class="s-ko-emo">${ZG.fmt(o)}</span><span class="s-ko-txt">${E(name)}</span></button>`;
    }
    if (ZG.emojiOnly(o)) return `<button class="s-opt s-opt-emo s-kopt" data-i="${i}"><span class="s-ko-emo">${ZG.fmt(o)}</span></button>`;
    const x = ZG.splitEmo(o);
    if (!x.emo) {
      /* слова: переносимо лише між словами; довге слово — дрібніший шрифт (не рвемо «Рукави|чка») */
      const lw = Math.max(...ZG.plain(o).split(/[\s-]+/).map((w) => w.length), 0);
      return `<button class="s-opt s-kopt s-ktxt${lw > 13 ? " s-kw3" : lw > 10 ? " s-kw2" : ""}" data-i="${i}"><span class="s-kt">${ZG.fmt(o)}</span></button>`;
    }
    return `<button class="s-opt s-kopt s-kopt2" data-i="${i}"><span class="s-ko-emo">${ZG.fmt(x.emo)}</span><span class="s-ko-txt">${E(x.text)}</span></button>`;
  }
  function renderQ(S) {
    onEnter = null;
    if (ZG.hush) ZG.hush(); /* озвучка попередньої картки не тягнеться на наступну */
    if (S.dead || S.i >= S.queue.length || (S.cfg.boss && (S.hp <= 0 || S.lives <= 0))) return finish(S);
    const it = S.queue[S.i];
    let choice = useChoice(it, S.cfg);
    if (it.dir == null) {
      const p = BY[it.k];
      const canRev = lvl(it.k) >= 1 && String(p[0]).length <= (choice ? 60 : 24) && !/[?]/.test(p[0]) && splitAlts(p[1]).length === 1;
      it.dir = canRev && Math.random() < 0.4 ? 1 : 0;
    }
    let v = itemView(it);
    /* відповідь-емодзі (🎸) надрукувати не можна: перевертаємо картку назад або даємо вибір */
    const emoAns = (x) => x.alts.length > 0 && x.alts.every((a) => ZG.emojiOnly(a));
    if (!choice && emoAns(v) && it.dir === 1 && !ZG.emojiOnly(BY[it.k][1])) { it.dir = 0; v = itemView(it); }
    const forced = !choice && emoAns(v); /* відповідь-емодзі не надрукуєш — вибір тут не підказка і рівень не обмежує */
    if (forced) choice = true;
    let opts = choice ? options(it, v) : null;
    if (opts && G.ag === "k" && opts.length > 2 && diffOn(S.mode) && diff() === "e") opts = ZG.shuf([v.alts[0], opts.find((o) => o !== v.alts[0])]); /* легша гра для малечі — дві картинки */
    if (choice && opts.length < 2 && G.ag !== "k") { choice = false; opts = null; }
    S.cur = { it, v, choice, opts, forced, done: false };
    { const p = BY[it.k]; ZG.fbCtx = { mode: S.mode, gid: G.id, title: G.t, ag: G.ag, card: { q: p[0], a: p[1], e: p[2] || "", dir: it.dir, prompt: v.prompt, alts: v.alts, choice, opts, lvl: lvl(it.k) } }; }
    const kid = G.ag === "k";
    const l = lvl(it.k), L = LV();
    const fl = S.flash; S.flash = null;
    if (kid) {
      const sp = ZG.splitEmo(v.prompt), only = ZG.emojiOnly(v.prompt), N = S.queue.length, tier = S.streak >= 10 ? 3 : S.streak >= 5 ? 2 : S.streak >= 3 ? 1 : 0;
      const emo = sp.emo ? ZG.fmt(sp.emo) + (only && /\?/.test(sp.text) ? `<span class="emo">?</span>` : "") : "";
      const own = S.cfg.boss || S.cfg.speed; /* режими зі своїм табло */
      app().innerHTML = `<div class="s-play s-kidplay s-m-${S.mode}">
      <div class="s-topbar"><button class="btn ghost sm" id="s-exit" aria-label="${E(ZG.t("До меню гри"))}">←</button>${own ? "" : `<div class="bar s-prog"><i style="width:${Math.round((S.i / N) * 100)}%"></i></div><span class="s-count">${Math.min(S.i + 1, N)}/${N}</span>${S.cfg.timer ? `<span class="s-timer sm" id="s-timer">0.0</span>` : ""}${tier ? `<span class="s-combo t${tier}"><i class="s-flame"></i>x${S.streak}</span>` : ""}`}${gearHtml()}</div>
      ${hudHtml(S)}
      <div class="panel s-card" id="s-card">
        ${qTimed(S) ? `<div class="s-qt" id="s-qt" aria-hidden="true"><span class="s-qti">⏱</span><span class="s-qtbar"><i></i><span class="s-qte"></span></span><b></b><span class="s-qtm" aria-live="polite"></span></div>` : ""}
        <div class="s-prompt s-kq">${emo ? `<div class="s-kq-emo">${emo}</div>` : ""}
          <div class="s-kq-row"><div class="s-kq-txt">${only ? E(kidTask()) : sp.emo ? E(sp.text) : ZG.fmt(v.prompt)}</div>${ZG.canSpeak() || ZG.API ? `<button class="btn ghost s-say" id="s-say" aria-label="${E(ZG.t("Послухати"))}">🔊</button>` : ""}</div></div>
        <div class="s-opts s-kid n${opts.length}">${opts.map((o, i) => `<div class="s-optw">${kidOpt(o, i)}${(ZG.canSpeak() || ZG.API) && (!ZG.emojiOnly(o) || ZG.hasPic(o)) ? `<button class="s-hear" data-h="${i}" aria-label="${E(ZG.t("Послухати"))}"></button>` : ""}</div>`).join("")}</div>
        <div class="s-fb" id="s-fb" aria-live="polite"></div>
        <div class="s-actions" id="s-act"><button class="btn ghost" id="s-idk">${E(S.cfg.sim ? ZG.t("Пропустити") : ZG.t("Не знаю"))}</button></div>
      </div></div>`;
      kidWatch();
    } else app().innerHTML = `<div class="s-play s-shell s-m-${S.mode}">
      ${shellTop(S)}
      ${hudHtml(S)}
      <div class="panel s-card" id="s-card">
        <div class="s-flashbox" role="status" aria-live="polite">${fl && (S.cfg.sim || S.cfg.speed) ? `<div class="s-flash ${fl.cls}">${E(fl.text)}${fl.plus ? ` <b>${E(fl.plus)}</b>` : ""}</div>` : ""}</div>
        ${qTimed(S) ? `<div class="s-qt" id="s-qt" aria-hidden="true"><span class="s-qti">⏱</span><span class="s-qtbar"><i></i><span class="s-qte"></span></span><b></b><span class="s-qtm" aria-live="polite"></span></div>` : ""}
        <div class="s-scroll">
        <div class="s-from"><span>${E(v.from)}</span>${S.cfg.sim ? "" : `<span class="s-lvl l${l}">${E(L[l])}</span>`}</div>
        <div class="s-prompt${ZG.emojiOnly(v.prompt) ? " emo-only" : lenCls(v.prompt)}">${ZG.fmt(v.prompt)}</div>
        ${ZG.canSpeak() || ZG.API ? `<button class="btn ghost sm s-say" id="s-say" aria-label="${E(ZG.t("Послухати"))}">🔊 ${E(ZG.t("Послухати"))}</button>` : ""}
        ${choice ? `<div class="s-ask">${E(ZG.t("Обери: {0}", v.label))}</div>` : `<label class="s-ask" for="s-in">${E(ZG.t("Напиши: {0}", v.label))}</label>`}
        ${choice ? `<div class="s-opts">${opts.map((o, i) => `<div class="s-optw"><button class="s-opt${ZG.emojiOnly(o) ? " s-opt-emo" : lenCls(o)}" data-i="${i}">${ZG.fmt(o)}</button></div>`).join("")}</div>`
          : `<input id="s-in" class="s-in" type="text"${numericAns(v.alts) ? ' inputmode="numeric"' : ""} autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="${E(ZG.t("Натисни тут і введи відповідь"))}" aria-label="${E(v.label)}">`}
        ${choice || S.cfg.sim || numericAns(v.alts) ? "" : `<div class="s-sug" id="s-sug" role="listbox" aria-label="${E(ZG.t("Підказки"))}"></div>`}
        <div class="s-fb" id="s-fb" aria-live="polite"></div>
        </div>${S_DOWN}
        <div class="s-actions" id="s-act">
          ${choice ? "" : `<button class="btn" id="s-check">${E(ZG.t("Перевірити"))}</button>`}
          <button class="btn ghost" id="s-idk">${E(S.cfg.sim ? ZG.t("Пропустити") : ZG.t("Не знаю"))}</button>
        </div>
      </div>
    </div>`;
    onSubExit = () => exitRound(S); ZG.$("#s-exit").onclick = () => onSubExit(); enterSub();
    if (pausable(S) && S.total) saveRun(S);
    if (choice) {
      ZG.$$(".s-opt").forEach((b) => (b.onclick = () => submit(S, opts[+b.dataset.i], true, b)));
    } else {
      const inp = ZG.$("#s-in");
      ZG.$("#s-check").onclick = () => submit(S, inp.value, false);
      keepFocusOn(ZG.$("#s-check"));
      onEnter = () => submit(S, inp.value, false);
      /* дотик будь-де по картці (крім кнопок) ставить курсор у поле */
      ZG.$("#s-card").addEventListener("click", (e) => { if (!e.target.closest("button,a,input") && !inp.readOnly) inp.focus(); });
      if (ZG.touched) { try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); } }
      /* підказки під час набору: після 2 літер — до 4 слів гри, що так починаються (правильне серед схожих) */
      const sug = ZG.$("#s-sug");
      if (sug) {
        const pool = ZG.shuf(uniq(G.p.map((q) => (it.dir === 1 ? q[0] : splitAlts(q[1])[0] || q[1])).concat(v.alts)));
        const fits = (a, q) => {
          const n = ZG.norm(a);
          if (n.startsWith(q) || n.split(/[\s\-]+/).some((w) => w.startsWith(q))) return true;
          return q.length >= 4 && ZG.isTypo(q, n.slice(0, q.length));
        };
        inp.addEventListener("input", () => {
          const q = ZG.norm(inp.value);
          const list = q.length < 2 || inp.readOnly ? [] : pool.filter((a) => ZG.norm(a) !== q && fits(a, q)).slice(0, 4);
          sug.innerHTML = list.map((a, i) => `<button type="button" class="s-sugb" role="option" data-i="${i}">${E(a)}</button>`).join("");
          sug.querySelectorAll(".s-sugb").forEach((b) => {
            b.onmousedown = (e) => e.preventDefault(); /* не ховати клавіатуру до тапу */
            b.onclick = () => { inp.value = list[+b.dataset.i]; sug.innerHTML = ""; submit(S, inp.value, false); };
          });
          if (list.length) keepVisible();
        });
      }
    }
    ZG.$("#s-idk").onclick = () => submit(S, null, choice);
    {
      /* картинку без слів не прочитати — тоді гра читає саме завдання */
      const say = () => (bil() ? sayQ(v) : ZG.speak(sayText(v), { cc: G.cc, sb: gsb() }));
      const sb = ZG.$("#s-say"); if (sb) sb.onclick = say;
      if (kid) {
        ZG.$$(".s-hear").forEach((h) => (h.onclick = () => ZG.speak(ZG.splitEmo(opts[+h.dataset.h]).text || opts[+h.dataset.h], { cc: G.cc, sb: gsb() })));
        if (ZG.touched && voiceOn()) setTimeout(say, 0);
        /* наступне питання — озвучити заздалегідь */
        const nx = S.queue && S.queue[S.i + 1];
        if (nx && ZG.speakPrefetch) { const nv = itemView(nx); ZG.speakPrefetch(sayText(nv), G.cc, { sb: gsb() }); }
      }
      aheadCard(S, S.cur);
    }
    bilDecorate(S);
    if (!kid) shellWatch();
    typeQ();
    S.qStart = mono(); S.qReady = S.qStart + 350; S.paused = false; /* 350 мс після нового питання відповіді не приймаємо: подвійний тап по «Далі» */
    startTick(S);
    startQ(S);
    bindGear(S);
  }

  /** Усі варіанти відповіді — цілі числа (роки, номери): показуємо цифрову клавіатуру. */
  function numericAns(alts) { const a = (alts || []).map((x) => String(x).trim()); return a.length > 0 && a.every((x) => /^\d{1,6}$/.test(x)); }

  function modeTitle(m) {
    return { train: ZG.t("Тренування"), runaways: ZG.t("Втікачі"), boss: ZG.t("Бос теми"), speed: ZG.t("Спідран"), iron: ZG.t("Залізний режим"),
      sim: ZG.t("Симулятор контрольної"), revenge: ZG.t("Реванш"), challenge: ZG.t("Виклик"), eq: ZG.t("Рівняння") }[m] || "";
  }

  function submit(S, given, viaChoice, btn) {
    const c = S.cur;
    if (!c || c.done) return;
    if (S.qReady && mono() < S.qReady) return;
    /* малеча: друга спроба після помилки — без балів, лише показати й пояснити */
    if (pre() && c.choice && c.retry) {
      c.done = true;
      if (given != null && judge(given, c.v.alts, c.v.prompt) === "ok") { snd("answer_correct", { streak: 0 }); return kidOk(S, c, btn); }
      return kidReveal(S, c, btn);
    }
    const idk = given == null;
    const res = idk ? "no" : judge(given, c.v.alts, c.v.prompt);
    if (ZG.fbCtx && ZG.fbCtx.card && res !== "empty") Object.assign(ZG.fbCtx.card, { given: idk ? null : String(given).slice(0, 300), res });
    if (res === "empty") {
      snd("ui_click");
      const inp = ZG.$("#s-in");
      if (inp) { inp.classList.remove("shake"); void inp.offsetWidth; inp.classList.add("shake"); }
      return;
    }
    c.done = true; stopQ();
    { const sg = ZG.$("#s-sug"); if (sg) sg.innerHTML = ""; }
    S.activeMs += mono() - S.qStart; S.paused = true;
    const ok = res === "ok" || res === "typo";
    const typo = res === "typo";
    const k = c.it.k;
    const card = ZG.progress.card(P, k);
    const lvBefore = card.lvl;
    ZG.mastery.answer(card, ok, !!viaChoice && !idk && G.ag !== "k" && !(S.cur && S.cur.forced), S.t0); /* малеча завжди обирає з варіантів — їй вибір не обмежує рівень */
    const d = ZG.elo.update(P, k, ok);
    S.dRating += d; S.total++;
    S.lastOk[k] = ok;
    S.log.push({ k, ok, given: idk ? "" : String(given), dir: c.it.dir });
    if (ok) { S.right++; S.streak++; S.best = Math.max(S.best, S.streak); }
    else {
      S.streak = 0; S.wrong.push(k);
      if (!idk) noteConfusion(k, String(given), c.it.dir);
    }
    save();

    /* наслідки режиму */
    let requeued = false, phase = false;
    if (S.cfg.boss) {
      if (ok) { const q = (h) => Math.ceil((h / S.hpMax) * 4); S.hp--; phase = S.hp > 0 && q(S.hp) < q(S.hp + 1); }
      else { S.lives--; S.queue.splice(Math.min(S.queue.length, S.i + 3), 0, { k, dir: null }); requeued = true; }
    } else if (S.cfg.iron) {
      if (!ok) S.dead = true;
    } else if (S.cfg.speed) {
      if (!ok) S.penalty += 5000;
    } else if (!S.cfg.sim && !ok && S.cfg.retry) {
      S.retries[k] = (S.retries[k] || 0) + 1;
      if (S.retries[k] <= S.cfg.retry) { S.queue.splice(Math.min(S.queue.length, S.i + 4), 0, { k, dir: null }); requeued = true; }
    }

    saveRun(S); /* одразу, а не на наступному питанні: інакше після F5 та сама картка приносила рейтинг ще раз */

    if (pre() && c.choice && !S.cfg.sim) {
      if (ok) { ZG.haptic("success"); snd("answer_correct", { streak: S.streak }); if (S.streak >= 3) S.flash = null; return kidOk(S, c, btn); }
      if (!idk) {
        /* м'яко: «Спробуй ще раз» — неправильна картинка гасне, решта лишаються */
        ZG.haptic("error"); snd("answer_wrong", {});
        if (btn) { btn.disabled = true; btn.classList.add("bad", "gone"); }
        c.retry = true; c.done = false;
        { const kp = ZG.$(".s-kidplay"); if (kp) kp.classList.add("retry"); }
        ZG.$("#s-fb").innerHTML = `<div class="s-kidtry">${E(ZG.t("Ні, спробуй ще раз"))}</div>`;
        if (voiceOn()) sayParts([ZG.t("Ні, спробуй ще раз."), sayText(c.v)]);
        return;
      }
      return kidReveal(S, c, null);
    }
    if (S.cfg.sim) {
      snd("ui_click");
      S.flash = { cls: "neutral", text: ZG.t("Записано") };
      S.i++; renderQ(S); return;
    }
    if (ok) {
      ZG.haptic("success");
      let text = praise();
      const mile = S.streak === 3 || S.streak === 5 || S.streak === 10 || (S.streak > 10 && S.streak % 5 === 0);
      if (mile) text = ZG.t("Вогонь! {0} поспіль", S.streak);
      if (S.cfg.boss && S.hp <= 0) { /* перемога — фанфара на підсумку */ }
      else if (phase) snd("boss_phase_clear", { hp: S.hp, hpMax: S.hpMax });
      else if (mile) snd("streak_milestone", { streak: S.streak });
      else snd("answer_correct", { streak: S.streak });
      if (card.lvl === 4 && lvBefore < 4) setTimeout(() => snd("srs_mastered"), 260);
      const fast = c.lim && (mono() - c.t0) / 1000 <= c.lim * 0.4;
      S.flash = { cls: "ok", text: fast ? "⚡ " + text : text, plus: d > 0 && G.ag !== "k" ? "+" + d : "", hit: S.cfg.boss };
      if (typo && !S.cfg.speed) {
        /* описка (сусідня клавіша, пропущена/зайва/переставлена літера) — зараховуємо, але показуємо, як правильно */
        const inp = ZG.$("#s-in"); if (inp) { inp.readOnly = true; inp.classList.add("typo"); }
        ZG.$("#s-fb").innerHTML = `<div class="s-typobox">
          <div class="s-fbt ok">${E(ZG.t("Зараховано! Але є описка"))}</div>
          <div class="s-ans"><small>${E(ZG.t("Правильно:"))}</small> <b class="${lenCls(c.v.alts[0]).trim()}">${ZG.fmt(c.v.alts[0])}</b></div>
          <div class="s-your">${E(ZG.gt("Ти написав", "Ти написала", "Твоя відповідь"))}: <s>${E(given)}</s></div>
          ${explHtml(c.v.expl)}
        </div>`;
        ZG.$("#s-act").innerHTML = `<button class="btn wide" id="s-next">${E(ZG.t("Далі"))}</button>`;
        const nx = guard(() => { snd("ui_click"); S.i++; renderQ(S); });
        ZG.$("#s-next").onclick = nx; onEnter = nx;
        return;
      }
      if (S.cfg.speed) { S.i++; renderQ(S); return; } /* спідран — на час, там без зупинки */
      /* правильно: лишаємо відповідь і пояснення на екрані, далі — лише кнопкою «Далі» (12.12, рішення власника: треба час побачити правильну відповідь) */
      if (c.choice) ZG.$$(".s-opt").forEach((b) => { b.disabled = true; if (judge(c.opts[+b.dataset.i], c.v.alts) === "ok") b.classList.add("right"); });
      else { const inp = ZG.$("#s-in"); if (inp) { inp.readOnly = true; inp.classList.add("ok"); } }
      ZG.$("#s-fb").innerHTML = `<div class="s-okbox">
        <div class="s-fbt ok">${E(S.flash ? S.flash.text : ZG.t("Правильно"))}${S.flash && S.flash.plus ? ` <b>${E(S.flash.plus)}</b>` : ""}</div>
        <div class="s-ans"><small>${E(ZG.t("Правильно:"))}</small> <b class="${lenCls(c.v.alts.join(" ")).trim()}">${fmtAlts(c.v.alts)}</b></div>
        ${explHtml(c.v.expl)}
      </div>`;
      if (bil() && blv() !== "e") { const tv = trView(c.v), box = ZG.$("#s-fb .s-okbox"); if (tv && box) { const an = box.querySelector(".s-ans"), ex = box.querySelector(".s-expl");
        if (an && tv.alts[0]) an.insertAdjacentHTML("afterend", trLine(tv.alts.join(" / "), "s-tra")); if (ex && tv.expl) ex.insertAdjacentHTML("afterend", trLine(tv.expl, "s-tre")); } }
      const last0 = S.cfg.iron || (S.cfg.boss && S.hp <= 0);
      ZG.$("#s-act").innerHTML = `<button class="btn wide" id="s-next">${E(last0 ? ZG.t("Підсумок") : ZG.t("Далі"))}</button>`;
      const nx0 = guard(() => { snd("ui_click"); S.i++; renderQ(S); });
      ZG.$("#s-next").onclick = nx0; onEnter = nx0;
      try { ZG.$("#s-next").focus({ preventScroll: true }); } catch (e) {}
      return;
    }
    /* помилка: показати правильну відповідь і пояснення */
    ZG.haptic("error");
    snd(S.cfg.boss ? "life_lost" : "answer_wrong", { lives: S.lives });
    const card$ = ZG.$("#s-card");
    card$.classList.add("shake", "wrong");
    if (c.choice) {
      ZG.$$(".s-opt").forEach((b) => {
        const o = c.opts[+b.dataset.i];
        b.disabled = true;
        if (judge(o, c.v.alts) === "ok") b.classList.add("right");
        else if (b === btn) b.classList.add("bad");
      });
    } else {
      const inp = ZG.$("#s-in");
      if (inp) inp.readOnly = true;
    }
    const last = S.cfg.iron || (S.cfg.boss && S.lives <= 0);
    const dup = c.choice && c.v.alts.length === 1 && !bil(); /* правильний варіант уже підсвічено серед відповідей */
    ZG.$("#s-fb").innerHTML = `<div class="s-wrongbox${dup ? " dup" : ""}">
      <div class="s-fbt">${E(res === "case" ? ZG.t("Майже! Перевір великі й малі літери") : idk ? ZG.t("Нічого страшного — запам'ятай") : ZG.t("Не зовсім"))}</div>
      <div class="s-ans"><small>${E(ZG.t("Правильно:"))}</small> <b class="${lenCls(c.v.alts.join(" ")).trim()}">${fmtAlts(c.v.alts)}</b><button type="button" class="s-sayans" id="s-sayans" aria-label="${E(ZG.t("Послухати правильну відповідь"))}">🔊</button></div>
      ${!idk && !c.choice ? `<div class="s-your">${E(ZG.gt("Ти написав", "Ти написала", "Твоя відповідь"))}: <s>${E(given)}</s></div>` : ""}
      ${explHtml(c.v.expl)}
      ${S.cfg.speed ? `<div class="bad s-pen">${E(ZG.t("Штраф +5 с"))}</div>` : ""}
      ${S.cfg.boss ? `<div class="bad">${E(S.lives > 0 ? ZG.t("Бос влучив. Життів: {0}", S.lives) : ZG.t("Життя скінчились"))}</div>` : ""}
      ${requeued && !S.cfg.boss ? `<div class="mute s-back">${E(ZG.t("Ця картка повернеться пізніше"))}</div>` : ""}
    </div>`;
    if (bil() && blv() !== "e") { const tv = trView(c.v), box = ZG.$("#s-fb .s-wrongbox"); if (tv && box) { const an = box.querySelector(".s-ans"), ex = box.querySelector(".s-expl");
      if (an && tv.alts[0]) an.insertAdjacentHTML("afterend", trLine(tv.alts.join(" / "), "s-tra")); if (ex && tv.expl) ex.insertAdjacentHTML("afterend", trLine(tv.expl, "s-tre")); } }
    ZG.$("#s-act").innerHTML = `<button class="btn wide" id="s-next">${E(last ? ZG.t("Підсумок") : ZG.t("Далі"))}</button>`;
    { const sa = ZG.$("#s-sayans"); if (sa) sa.onclick = () => sayRight(c, false); }
    if (voiceOn()) sayRight(c, true); /* одразу, без паузи після звуку помилки (25.12) */
    const nx = guard(() => { snd("ui_click"); S.i++; renderQ(S); });
    ZG.$("#s-next").onclick = nx;
    onEnter = nx;
    /* на телефоні ховаємо клавіатуру, щоб було де прочитати пояснення; на наступному питанні вона повернеться */
    if (c.choice || !ZG.$("#s-in") || ZG.coarse) { try { ZG.$("#s-next").focus({ preventScroll: true }); } catch (e) {} }
  }

  /** Малеча відповіла правильно: картинка світиться, гра хвалить і читає пояснення, далі — сама. */
  function kidOk(S, c, btn) {
    ZG.$$(".s-opt").forEach((b) => { b.disabled = true; if (judge(c.opts[+b.dataset.i], c.v.alts) === "ok") b.classList.add("right"); });
    const p = kidPraise();
    const w = p[Math.floor(Math.random() * p.length)];
    ZG.$("#s-fb").innerHTML = `<div class="s-kidok">⭐ ${E(w)}</div>${c.v.expl ? `<div class="s-kidexpl">${E(ZG.plain(c.v.expl))}</div>` : ""}`;
    ZG.$("#s-act").innerHTML = `<button class="btn wide s-big" id="s-next">▶ ${E(ZG.t("Далі"))}</button>`;
    kidDone();
    let gone = false;
    const bt = ZG.$("#s-next"), t0 = mono(), read = c.v.expl ? 1500 + Math.min(6000, 60 * ZG.plain(c.v.expl).length) : 1100; /* без голосу пояснення треба встигнути прочитати (26.12) */
    /* вийшли з раунду, поки гра хвалила (кнопки «Далі» вже немає), — назад у раунд не тягнемо (26.12) */
    const nx = () => { if (gone) return; if (!bt.isConnected) { gone = true; clearTimeout(tm); return; } if (GS) { GS.after = nx; return; } gone = true; clearTimeout(tm); snd("ui_click"); S.i++; renderQ(S); };
    bt.onclick = nx; onEnter = nx;
    const tm = setTimeout(nx, 9000);
    if (voiceOn()) sayParts([w, c.v.expl], () => setTimeout(nx, Math.max(350, read - (mono() - t0)))); else setTimeout(nx, read);
  }
  /** Малеча не вгадала (або «Не знаю»): показуємо правильну картинку і читаємо пояснення; «Далі» — дитина сама. */
  function kidReveal(S, c, btn) {
    c.done = true;
    ZG.$$(".s-opt").forEach((b) => { b.disabled = true; if (judge(c.opts[+b.dataset.i], c.v.alts) === "ok") b.classList.add("right"); else if (b === btn) b.classList.add("bad"); });
    ZG.$("#s-fb").innerHTML = `<div class="s-kidtry">👆 ${E(ZG.t("Ось правильна картинка"))}</div>${c.v.expl ? `<div class="s-kidexpl">${E(ZG.plain(c.v.expl))}</div>` : ""}`;
    ZG.$("#s-act").innerHTML = `<button class="btn wide s-big" id="s-next">▶ ${E(ZG.t("Далі"))}</button>`;
    kidDone();
    const nx = guard(() => { snd("ui_click"); S.i++; renderQ(S); });
    ZG.$("#s-next").onclick = nx; onEnter = nx;
    if (voiceOn()) sayParts([sayText(c.v), kidShow(c), c.v.expl]);
  }

  /* ---------- ПІДСУМОК ---------- */
  function finish(S, aborted) {
    clearTick(); onEnter = null; dropRun();
    const ms = S.cfg.speed ? S.activeMs + S.penalty : wallMs(S);
    /* пробна контрольна не має «карати»: втрата рейтингу за неї — не більше 25 */
    if (S.cfg.sim && rating() - S.r0 < -25) P.theta = (S.r0 - 25 - 1000) / 200;
    const r1 = rating();
    const nb = [];
    const award = (id) => { if (ZG.progress.award(P, id)) nb.push(id); };
    if (S.right) award("first");
    if (S.best >= 10) award("streak10");
    const sm = ZG.progress.summary(G, P);
    if (sm.master >= 10) award("master10");
    if (sm.total && sm.master === sm.total) award("masterAll");
    const seen = uniq(S.log.map((x) => x.k));
    const up = seen.filter((k) => lvl(k) > (S.lv0[k] || 0) && S.log.some((x) => x.k === k && x.ok));
    let kicker = modeTitle(S.mode), title = ZG.t("Раунд завершено"), sub = "", extra = "", kind = "session", bestMs;
    let fixKeys = [];
    /* повтори помилок у раунді не рахуємо як окремі питання: рахунок, заголовок, виклик і картка батькам — за першою спробою на кожну картку */
    const firstSeen = {}; S.log.forEach((x) => { if (!(x.k in firstSeen)) firstSeen[x.k] = x.ok; });
    const ft = Object.keys(firstSeen).length, fr = Object.values(firstSeen).filter(Boolean).length;
    const useFirst = !S.cfg.sim && ft && ft < S.total;
    const acc = useFirst ? fr / ft : S.total ? S.right / S.total : 0;
    const fixedN = useFirst ? Object.keys(firstSeen).filter((k) => !firstSeen[k] && S.lastOk[k]).length : 0; /* помилка, яку в тому ж раунді виправили (рішення власника 28.12) */
    let endSnd = S.total ? (acc >= 0.75 ? "test_complete_high" : "test_complete_retry") : "";

    if (S.cfg.boss) {
      const win = S.hp <= 0;
      title = win ? ZG.gt("Ти переміг боса!", "Ти перемогла боса!", "Боса переможено!") : aborted ? ZG.t("Бій перервано") : ZG.t("Бос вистояв");
      sub = win ? ZG.t("Найважчі картки теми здались. Життів лишилось: {0}", S.lives) : ZG.t("Повтори втікачів і повертайся: боса перемагає той, хто знає.");
      if (win) { award("boss"); kind = "boss"; endSnd = "boss_defeated"; }
    } else if (S.cfg.iron) {
      const clean = !S.dead && !aborted && S.right === S.queue.length;
      title = clean ? ZG.gt("Залізо! Ти не помилився жодного разу", "Залізо! Ти не помилилась жодного разу", "Залізо! Жодної помилки") : ZG.t("Залізний режим перервано");
      sub = clean ? ZG.t("Уся колода чисто. Це рідкісне досягнення.") : ZG.t("Пройдено {0} з {1} без помилок.", S.right, S.queue.length);
      if (clean) { award("iron"); P.best.iron = 1; }
    } else if (S.cfg.speed) {
      const fin = !aborted && S.i >= S.queue.length;
      const valid = fin && acc >= 0.8;
      const prev = P.best.speed;
      title = fin ? (S.right ? (valid ? ZG.t("Фініш: {0}", fmtMs(ms)) : ZG.t("Фініш є, рекорд — ні")) : ZG.t("Забіг не зараховано")) : ZG.t("Забіг перервано");
      if (valid && (!prev || ms < prev)) { P.best.speed = ms; bestMs = ms; endSnd = "speedrun_pb"; sub = prev ? ZG.t("Новий рекорд! Привид був {0}", fmtMs(prev)) : ZG.t("Перший рекорд. Тепер це твій привид."); }
      else if (fin && !valid) sub = ZG.t("Рекорд рахується, якщо правильно хоча б 80%. Зараз {0}%.", Math.round(acc * 100));
      else if (fin) sub = ZG.t("Привид: {0}. Різниця {1}", fmtMs(prev), "+" + fmtMs(ms - prev));
      if (valid) award("speed");
      bestMs = bestMs || P.best.speed;
      extra = `<div class="s-bigtime">${E(fmtMs(ms))}</div>${S.penalty ? `<div class="bad">${E(ZG.t("Штрафи: +{0} с", S.penalty / 1000))}</div>` : ""}`;
    } else if (S.mode === "runaways") {
      const caught = seen.filter((k) => S.lastOk[k]).length;
      title = caught === seen.length && seen.length ? ZG.gt("Ти спіймав усіх утікачів!", "Ти спіймала усіх утікачів!", "Усіх утікачів спіймано!") : ZG.gt("Спіймав {0} з {1}", "Спіймала {0} з {1}", "Спіймано {0} з {1}", caught, seen.length);
      const left = KEYS.filter((k) => ZG.mastery.isRunaway(st(k))).length; /* у меню вони ще «втікачі», доки не дійдуть до «Знаю» — кажемо це прямо (26.12) */
      sub = left ? ZG.t("Ще раунд без помилок — і картка вийде зі списку втікачів. У списку: {0}.", left) : ZG.t("Повтори спійманих через день-два — тоді вони точно твої.");
      if (caught === seen.length && seen.length && !aborted) award("runaways");
    } else if (S.mode === "challenge" && S.cfg.chal) {
      const c = S.cfg.chal, mine = S.total ? S.right / S.total : 0, theirs = c.total ? c.right / c.total : 0;
      const win = !aborted && (mine > theirs || (mine === theirs && ms < c.ms)); /* вийшли після однієї правильної — це не перемога */
      title = aborted ? ZG.t("Виклик перервано") : win ? ZG.gt("Ти виграв виклик!", "Ти виграла виклик!", "Виклик виграно!") : ZG.t("Цього разу виграє {0}", c.n);
      if (win) endSnd = "challenge_won";
      sub = (aborted ? ZG.t("Щоб виграти, пройди всі картки виклику.") + " " : "") + ZG.t("Ти: {0}/{1} за {2} · {3}: {4}/{5} за {6}", S.right, S.total, fmtMs(ms), c.n, c.right, c.total, fmtMs(c.ms));
      bestMs = ms;
    } else if (S.mode === "revenge") {
      title = ZG.t("Реванш: раунд завершено");
      sub = ZG.t("Картка зараховується, коли дійде до «Знаю». Зіграй ще раунд реваншу.");
    } else if (S.mode === "train") {
      const nWrong = uniq(S.wrong).length;
      if (!S.right && S.total) { title = kidAge() ? ZG.t("Перше знайомство з картками") : ZG.t("Раунд не вдався — буває"); sub = ZG.gt("Тепер ти бачив правильні відповіді. Ще раунд — і буде краще.", "Тепер ти бачила правильні відповіді. Ще раунд — і буде краще.", "Тепер правильні відповіді відомі. Ще раунд — і буде краще."); }
      else title = acc >= 1 ? ZG.gt("Ідеально! Ти добре підготувався", "Ідеально! Ти добре підготувалася", "Ідеально — жодної помилки") : acc >= 0.9 ? ZG.t("Майже ідеально") : acc >= 0.6 ? ZG.t("Непогано! Ще трохи") : ZG.t("Важкий раунд — так і росте навичка");
      if (S.right && nWrong && fixedN >= nWrong) sub = nWrong === 1 ? ZG.t("Помилку вже виправлено. Ще одна правильна відповідь у новому раунді — і картка стане «Знаю».") : ZG.t("Помилки вже виправлено. Ще по одній правильній відповіді в новому раунді — і картки стануть «Знаю».");
      else if (S.right && acc < 1 && nWrong) sub = ZG.t("Потренуй помилки ({0}) — це найшвидший шлях.", nWrong);
      else if (acc >= 1) sub = ZG.t("Повтори через 3 дні, щоб не забулося.");
    }
    let revDone = false;
    if (P.revenge && !P.revenge.done && P.revenge.keys && P.revenge.keys.length) {
      const ks = P.revenge.keys.filter((k) => BY[k]);
      if (ks.length && ks.every((k) => lvl(k) >= 3)) { P.revenge.done = ZG.now(); award("revenge"); revDone = true; kind = "revenge"; title = ZG.t("Реванш закрито"); sub = ZG.t("Повтори через день-два — тоді знання закріпиться надовго."); }
    }

    let simCtx = null, simHtml = "", simPass = true;
    if (S.cfg.sim) {
      const pct = acc, pred = ZG.pctToGrade(pct, G.cc);
      const rec = { ts: ZG.now(), ex: S.cfg.ex, pred, predPct: Math.round(pct * 1000) / 1000, total: S.total, right: S.right, wrong: uniq(S.wrong) };
      P.sims.push(rec);
      if (ZG.track) ZG.track("sim_done", { gid: G.id });
      if (P.sims.length > 50) P.sims.splice(0, P.sims.length - 50);
      simCtx = { pred, real: null, ex: S.cfg.ex };
      kind = "sim";
      kicker = ZG.t("Симулятор контрольної") + " · " + examName(S.cfg.ex);
      const V = ZG.simVerdict(S.right, S.total, G.cc, ageOf());
      const sv = simText(V, S);
      title = sv.title;
      sub = sv.sub + (V.tooFew && S.right ? " " + ZG.t("Замало питань для прогнозу — візьми хоча б 5.") : V.few && S.right && !V.kid && V.tier !== "perfect" ? " " + ZG.t("Питань мало — прогноз приблизний.") : "");
      fixKeys = uniq(S.wrong).filter((k) => BY[k]);
      simPass = V.pass;
      if (!V.pass) endSnd = "test_complete_retry";
      const gTxt = V.show === "range" ? gl(V.range[0]) + "–" + gl(V.range[1]) : V.show === "pm" ? gl(pred) + " ±1" : gl(pred);
      simHtml = V.kid
        ? `<div class="s-grade kid t-${V.tier}"><small>${E(ZG.t("Результат"))}</small><b class="s-stars" aria-label="${E(ZG.t("Зірок: {0} з 3", V.stars))}">${V.stars ? "⭐".repeat(V.stars) + "☆".repeat(3 - V.stars) : "🌱"}</b><span>${E(sv.label)}</span>${V.schoolHint ? `<span class="mute">${E(ZG.t("У школі це приблизно {0}", gTxt))}</span>` : ""}</div>`
        : V.show === "none" ? ""
        : `<div class="s-grade t-${V.tier}"><small>${E(ZG.t("Прогноз оцінки"))}</small><b>${E(gTxt)}</b><span class="mute">${E(ZG.t("шкала {0}", country().scale))}</span></div>
        <p class="s-micro">${E(ZG.t("Після справжньої контрольної введи оцінку в меню гри — порівняємо прогноз і реальність."))}</p>`;
    } else if (nb.length && kind === "session") {
      const notFirst = nb.filter((x) => x !== "first");
      if (notFirst.length) kind = "badge";
    }

    const showR = useFirst ? fr : S.right, showT = useFirst ? ft : S.total;
    /* у сесію (звідси — звіт репетитору й картка батькам) — те саме число, що бачить учень */
    P.sessions.push({ ts: ZG.now(), mode: S.mode, right: showR, total: showT, ms: Math.round(ms), dRating: r1 - S.r0 });
    if (ZG.track) ZG.track("round_end", { gid: G.id, n: S.total });
    liveS = null;
    { /* курс: n — відсоток правильних у раунді; first — перший завершений раунд цього етапу/теми на пристрої;
         round — у грі курсу, round_t — в окремій темі курсу; етап пройдено (раз назавжди) — stage_done (n — номер етапу) */
      const c = ccNow();
      if (c) {
        const ti = c.game ? S.stage : c.i, firstR = ZG.course.once("rd:" + (c.game ? "g" : "t") + ":" + c.d.id + "." + ti);
        courseEv(c.game ? "round" : "round_t", S.total ? (100 * S.right) / S.total : 0, firstR, ti);
        const st0 = c.game && S.cfg.stageJ != null ? stages()[S.cfg.stageJ] : null;
        if (st0 && stagePct(st0) >= STAGE_OK && ZG.course.markDone(c.d, st0.ti)) { courseEv("stage_done", st0.j + 1, true, st0.ti); S.stageUp = true; }
      }
    }
    if (P.sessions.length > 200) P.sessions.splice(0, P.sessions.length - 200);
    save();
    /* «Потренувати помилки» — після будь-якого раунду з помилками, не лише після контрольної */
    if (!fixKeys.length && !S.cfg.sim && S.mode !== "challenge" && S.right) fixKeys = uniq(S.wrong).filter((k) => BY[k]);

    const wrongList = S.cfg.sim ? S.log.filter((x) => !x.ok) : uniq(S.wrong).map((k) => ({ k, given: "", dir: 0 }));
    const wrongHtml = wrongList.length ? `<div class="panel s-review"><div class="s-kicker">${E(ZG.t("Розбір помилок"))}</div>
      ${wrongList.map((x) => {
        const p = BY[x.k];
        return `<div class="s-rv"><div class="s-rvq">${ZG.fmt(p[0])}</div><div class="s-rva"><b>${fmtAlts(splitAlts(p[1]))}</b>${x.given ? ` <span class="mute">· ${E(ZG.t("твоя"))}: <s>${ZG.chemHtml(x.given)}</s></span>` : ""}</div>${explHtml(p[2])}</div>`;
      }).join("")}</div>` : "";

    renderEnd({ first: !!useFirst, fixedN, allFixed: fixedN > 0 && fixedN >= uniq(S.wrong).length, stageUp: !!S.stageUp, stage: S.stage,
      mode: S.mode, kicker, title, sub, right: showR, total: showT, r0: S.r0, r1, up, nb, wrongHtml, ms: Math.round(ms), nWrong: uniq(S.wrong).length, sim: !!S.cfg.sim,
      extra: extra + simHtml, snd: aborted ? "" : endSnd,
      fixN: fixKeys.length, fix: fixKeys.length ? () => session({ mode: "train", keys: ZG.shuf(fixKeys), retry: 2 }) : null,
      again: () => (S.mode === "sim" ? simSetup() : startMode(S.mode === "revenge" && P.revenge && P.revenge.done ? "train" : S.mode)),
      ctx: { kind, weak: S.total > 0 && (!S.right || acc < 0.6 || (S.cfg.sim && !simPass)), right: showR, total: showT, dRating: r1 - S.r0, sim: simCtx, badge: kind === "badge" || kind === "boss" || kind === "revenge" ? nb.filter((x) => x !== "first")[0] : undefined, bestMs },
      revDone,
    });
  }

  /** Тексти вердикту симулятора: для 4–11 років — тепло й без цифр, для старших — чесно, але завжди з наступним кроком. */
  function simText(V, S0) {
    const T = ZG.t;
    if (V.kid) {
      const low = [T("Ще трохи тренування"), T("Ти вже знаєш {0} з {1}! Потренуй решту — і буде зірочка.", S0.right, S0.total), T("Ще вчимося")];
      const m = {
        zero: [T("Поки не вийшло — це нормально"), T("Тест ще не пройдено. Пограй з цими картками — і спробуй знову!"), T("Ще вчимося")],
        low, fail: low,
        pass: [T("Добрий початок!"), T("Ти знаєш {0} з {1}. Ще трохи — і буде друга зірочка.", S0.right, S0.total), T("Добре")],
        good: [T("Добре вийшло!"), T("Ще трохи — і буде три зірочки."), T("Дуже добре")],
        great: [T("Чудово!"), T("Майже без помилок. Так тримати!"), T("Чудово")],
        perfect: [T("Бездоганно!"), T("Жодної помилки! Пограй ще завтра — щоб не забулося."), T("Бездоганно")],
      }[V.tier];
      return { title: m[0], sub: m[1], label: m[2] };
    }
    const nx = V.next && V.show !== "none" && V.show !== "range" ? " " + (() => { const n = V.next.more, m10 = n % 10, m100 = n % 100, g = ZG.gradeLabel(V.next.grade, G.cc);
      return m10 === 1 && m100 !== 11 ? T("Ще {0} правильна відповідь — і прогноз {1}.", n, g) : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? T("Ще {0} правильні відповіді — і прогноз {1}.", n, g) : T("Ще {0} правильних — і прогноз {1}.", n, g); })() : "";
    const pc = T("{0}% правильних.", Math.round(V.pct * 100));
    const m = {
      zero: [T("Тест не пройдено"), T("0 з {0}. Це пробна спроба — почни з «Потренувати помилки».", S0.total)],
      low: [T("Початковий рівень"), T("{0} з {1} правильних. До середнього рівня ще {2} — потренуй помилки й спробуй знову.", S0.right, S0.total, V.passMore)],
      fail: [T("Поки нижче заліку"), T("{0} з {1} правильних. До заліку ще {2} — потренуй помилки й перескладай.", S0.right, S0.total, V.passMore)],
      pass: [G.cc === "UA" ? T("Середній рівень") : T("Тест пройдено"), pc + nx],
      good: [G.cc === "UA" ? T("Достатній рівень") : T("Добре написано"), pc + nx],
      great: [G.cc === "UA" ? T("Високий рівень") : T("Відмінний результат"), pc + nx],
      perfect: [T("Без жодної помилки"), T("Закріпи: повтори через день-два, щоб на справжній контрольній було так само.")],
    }[V.tier];
    if (V.edge) return { title: T("На межі заліку"), sub: pc + " " + T("Ще кілька правильних відповідей — і залік буде впевнений. Потренуй помилки й спробуй знову."), label: "" };
    return { title: m[0], sub: m[1], label: "" };
  }

  /* малеча 4–6: зірки замість цифр */
  const kStars = (R) => { const a = R.total ? R.right / R.total : 0; return !R.right ? 0 : a >= 0.9 ? 3 : a >= 0.6 ? 2 : 1; };
  function renderEnd(R) {
    onEnter = null; clearTick();
    const lg0 = ZG.league(R.r0), lg1 = ZG.league(R.r1), d = R.r1 - R.r0, L = LV();
    const leagueUp = lg1.min > lg0.min;
    window.scrollTo(0, 0); /* підсумок — від рахунку, а не з місця, де була кнопка «Далі» */
    app().innerHTML = `<div class="s-end">
      <div class="panel s-endhead">
        <div class="s-kicker">${E(R.kicker)}</div>
        <h1>${E(R.title)}</h1>
        ${R.sub ? `<p class="mute">${E(R.sub)}</p>` : ""}
        ${G.ag === "k" ? `<div class="s-score s-kstars" aria-label="${E(ZG.t("Зірок: {0} з 3", kStars(R)))}">${kStars(R) ? "⭐".repeat(kStars(R)) + "☆".repeat(3 - kStars(R)) : "🌱"}</div>` : `<div class="s-score"><b>${R.right}</b><span>/${R.total}</span></div>${R.first ? `<p class="s-first">${E(ZG.t("з першої спроби"))}</p>` : ""}`}
        ${R.fixedN ? `<p class="s-fixed ok">✓ ${E(R.fixedN === 1 ? ZG.t("Помилку виправлено: 1") : ZG.t("Виправлено помилок: {0}", R.fixedN))}</p>` : ""}
        ${R.extra || ""}
        ${G.ag === "k" || (kidAge() && d < 0) ? "" : `<div class="s-rd">
          <span class="s-rdl">${E(ZG.t("Рейтинг"))}</span>
          <span class="s-r0">${R.r0}</span><i class="s-arrow" aria-hidden="true"></i><span class="s-r1">${R.r1}</span>
          <span class="s-dd ${d >= 0 ? "ok" : "neg"}">${d >= 0 ? "+" : ""}${d}</span>
          ${leagueChip(lg1)}
        </div>${leagueUp ? `<p class="s-micro ok">${E(ZG.t("Нова ліга!") + " " + leagueName(lg1.name))}</p>` : ""}${d < 0 ? `<p class="s-micro">${E(ZG.t("Рейтинг повернеться, коли потренуєш помилки."))}</p>` : ""}`}
        ${R.mode !== "sim" && R.mode !== "eq" ? "" : ""}
      </div>
      ${G.ag === "k" ? "" : `<div class="panel s-nextp"><div class="s-kicker">${E(ZG.t("Що далі"))}</div>
        <p class="mute">${E(ZG.t("Повтори через кілька днів — тоді знання закріпиться надовго."))}</p><div id="s-crsend"></div>
        <div class="row">${G.pv ? "" : `<button type="button" class="btn ghost" id="s-dare">⚔ ${E(ZG.t("Кинути виклик другу"))}</button>`}<a class="btn ghost" id="s-addmat" href="${E(ZG.base + "#create")}">＋ ${E(ZG.t("Додати матеріал"))}</a>${G.r === "parent" && R.total ? `<button type="button" class="btn ghost" id="s-toparents">✉ ${E(ZG.t("Надіслати результат батькам"))}</button>` : ""}</div></div>`}
      ${R.nb.length ? `<div class="panel s-newb"><div class="s-kicker">${E(ZG.t("Нові бейджі"))}</div><div class="s-bgrid">${R.nb.map((id) => { const b = badgeInfo(id); return `<div class="s-badge got new"><span class="s-medal"></span><b>${E(b.name)}</b><small>${E(b.desc)}${b.rare ? " · " + E(b.rare) : ""}</small></div>`; }).join("")}</div></div>` : ""}
      ${R.up.length ? `<div class="panel s-ups"><div class="s-kicker">${E(ZG.t("Картки піднялися: {0}", R.up.length))}</div><details class="s-lvlpath"><summary>${E(ZG.t("Правильно з першої спроби — картка стає «Знаю»."))}</summary><p class="s-micro">${E(ZG.t("Шлях картки: {0}", L.join(" → ")))}<br>${E(ZG.t("Ще одна правильна відповідь в іншому раунді — «Майстер». Помилка опускає на крок нижче."))}${G.ag !== "k" ? " " + E(ZG.t("Щоб дійти до «Майстра», введи відповідь без варіантів.")) : ""}</p></details>${R.up.map((k) => `<div class="s-up"><span>${ZG.fmt(BY[k][0])}</span><span class="s-lvl l${lvl(k)}">${E(L[lvl(k)])}</span></div>`).join("")}</div>` : ""}
      ${R.wrongHtml || ""}
      <div class="row s-endbtns">${R.fix ? `<button class="btn s-big" id="s-fix">${E(R.allFixed ? ZG.t("Закріпити помилки ({0})", R.fixN) : ZG.t("Потренувати помилки ({0})", R.fixN))}</button><button class="btn ghost" id="s-again">${E(ZG.t("Ще раз"))}</button>` : `<button class="btn s-big" id="s-again">${E(ZG.t("Ще раунд"))}</button>`}<button class="btn ghost" id="s-hub">${E(ZG.t("До меню гри"))}</button></div>
      <div id="s-cards"></div>
    </div>`;
    ZG.$("#s-again").onclick = R.again;
    { const tp = ZG.$("#s-toparents"); if (tp) tp.onclick = () => {
      const pct = R.total ? Math.round((100 * R.right) / R.total) : 0, sec = Math.max(1, Math.round((R.ms || 0) / 1000)), tm = sec >= 60 ? ZG.t("{0} хв {1} с", Math.floor(sec / 60), sec % 60) : ZG.t("{0} с", sec);
      let cl = ""; try { cl = ZG.link({ card: ZG.enc(ZG.cards.buildCard(G, P, R.ctx)) }); } catch (e) {} /* батькам — картка результату, а не головна (26.12) */
      ZG.share(ZG.t("Тренування «{0}»: правильних {1}% ({2} з {3}), помилок: {4}, час: {5}.", G.t, pct, R.right, R.total, R.nWrong != null ? R.nWrong : R.total - R.right, tm), cl || ZG.base);
    }; }
    { const d = ZG.$("#s-dare"); if (d) d.onclick = () => ZG.share(ZG.t("Кидаю виклик: гра «{0}». Мій рейтинг {1} — побий!", G.t, R.r1), ZG.cards && ZG.cards.dareLink && R.total ? ZG.cards.dareLink(G, P, R.ctx) : ZG.gameLink(G)); }
    if (R.fix) ZG.$("#s-fix").onclick = R.fix;
    ZG.$("#s-hub").onclick = hub; onSubExit = hub; enterSub();
    onEnter = R.fix || R.again;
    courseStrip("#s-crsend", true, R);
    /* банери: ліга, потім бейдж — після того, як дитина прочитала вердикт */
    const queue = [];
    if (leagueUp && G.ag !== "k") queue.push([ZG.t("Нова ліга!"), leagueName(lg1.name), "league_up"]);
    R.nb.forEach((id) => queue.push([ZG.t("Новий бейдж"), badgeInfo(id).name, "level_up"]));
    bannerT.forEach(clearTimeout);
    if (R.snd) snd(R.snd);
    /* на екрані результату великі банери закривали вердикт і рахунок: бейджі вже є в блоці «Нові бейджі»,
       а «Нова ліга!» — під рейтингом, тож лише звук: тост накривав «Ще раз» і «До меню гри» (26.12) */
    bannerT = queue.slice(0, 3).map((b, i) => setTimeout(() => { if (b[2]) snd(b[2]); }, 900 + i * 1200));
    if (R.total && R.right / R.total >= 0.6) ZG.haptic("success");
    /* блок «поділитися» */
    const el = ZG.$("#s-cards");
    el.addEventListener("click", (e) => { if (e.target.closest && e.target.closest('[data-k="dare"],[data-k="cp"]')) snd("challenge_sent"); });
    let mounted = false;
    if (ZG.cards && typeof ZG.cards.mount === "function") {
      try { ZG.cards.mount(el, G, P, R.ctx); mounted = true; } catch (e) { if (window.console) console.error(e); }
    }
    if (!mounted) shareFallback(el, R);
  }

  function shareFallback(el, R) {
    const text = ZG.t("«{0}»: {1}/{2}, рейтинг {3} ({4}).", G.t, R.right, R.total, R.r1, leagueName(ZG.league(R.r1).name));
    el.innerHTML = `<div class="panel s-sharefb"><div class="s-kicker">${E(ZG.t("Поділитися"))}</div>
      <p class="mute">${E(ZG.t("Надішли результат батькам або репетитору — посилання на звіт уже всередині."))}</p>
      <button class="btn alt wide" id="s-share">${E(ZG.t("Поділитися результатом"))}</button></div>`;
    ZG.$("#s-share").onclick = () => ZG.share(text + "\n" + ZG.t("Відкрити звіт у кабінеті репетитора:"), ZG.report.link(ZG.report.make(G, P)));
  }

  /* ---------- РІВНЯННЯ ---------- */
  function eqStart() {
    clearBanners();
    const Q = { order: ZG.shuf(G.e.map((e, i) => i)), i: 0, right: 0, t0: mono(), r0: rating(), peeked: false, solved: false, tries: 0 };
    renderEq(Q);
  }
  const eqKey = (eq) => ZG.hash(eq[0].join("+") + "=" + eq[1].join("+"));
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);

  function renderEq(Q) {
    onEnter = null; clearTick();
    if (Q.i >= Q.order.length) return eqEnd(Q);
    const eq = G.e[Q.order[Q.i]], Lh = eq[0], Rh = eq[1], sp = Lh.concat(Rh);
    Q.peeked = false; Q.solved = false; Q.tries = 0;
    const field = (f, i) => `<span class="s-sp"><input class="s-co" data-i="${i}" inputmode="numeric" pattern="[0-9]*" maxlength="2" placeholder="1" autocomplete="off" aria-label="${E(ZG.t("Коефіцієнт для {0}", f))}"><b>${ZG.fmt(f)}</b></span>`;
    const side = (arr, off) => arr.map((f, j) => field(f, off + j)).join('<span class="s-plus">+</span>');
    app().innerHTML = `<div class="s-play s-shell s-m-eq">
      <div class="s-topbar"><button class="btn ghost sm" id="s-exit" aria-label="${E(ZG.t("До меню гри"))}">←</button>
        <div class="s-tmid"><span class="s-modename">${E(ZG.t("Рівняння"))}</span><div class="bar s-prog"><i style="width:${Math.round((Q.i / Q.order.length) * 100)}%"></i></div></div><span class="s-count">${Q.i + 1}/${Q.order.length}</span>${gearHtml()}</div>
      <div class="panel s-card s-eqcard" id="s-card">
        <div class="s-scroll">
        <div class="s-from"><span>${E(ZG.t("Розстав коефіцієнти"))}</span></div>
        <div class="s-eq">${side(Lh, 0)}<span class="s-to" aria-label="→"></span>${side(Rh, Lh.length)}</div>
        <div class="s-atoms" id="s-atoms"></div>
        <div class="s-fb" id="s-fb" aria-live="polite"></div>
        <p class="s-micro">${E(ZG.t("Порожнє поле = 1. Атомів кожного елемента зліва і справа має бути порівну."))}</p>
        </div>${S_DOWN}
        <div class="s-actions" id="s-act"><button class="btn" id="s-check">${E(ZG.t("Перевірити"))}</button><button class="btn ghost" id="s-peek">${E(ZG.t("Відповідь"))}</button></div>
      </div>
    </div>`;
    shellWatch(); bindGear(null);
    const ins = ZG.$$(".s-co");
    const coef = () => ins.map((x) => { const v = x.value.trim(); return v === "" ? 1 : parseInt(v, 10); });
    const count = () => {
      const c = coef(), els = {}, order = [];
      sp.forEach((f, i) => {
        const a = ZG.atoms(f);
        Object.keys(a).forEach((e) => { if (!els[e]) { els[e] = [0, 0]; order.push(e); } els[e][i < Lh.length ? 0 : 1] += a[e] * (isNaN(c[i]) ? 0 : c[i]); });
      });
      return { c, els, order };
    };
    const draw = () => {
      const { els, order } = count();
      ZG.$("#s-atoms").innerHTML = order.map((e) => `<span class="s-atom ${els[e][0] === els[e][1] ? "ok" : "no"}"><b>${E(e)}</b><span>${els[e][0]}</span><i>|</i><span>${els[e][1]}</span></span>`).join("");
    };
    ins.forEach((x) => (x.oninput = () => { x.value = x.value.replace(/\D/g, "").slice(0, 2); draw(); }));
    draw();
    if (ZG.touched) { try { ins[0].focus({ preventScroll: true }); } catch (e) {} }
    const next = () => { Q.i++; renderEq(Q); };
    const doneUi = (msg, cls) => {
      ZG.$("#s-fb").innerHTML = `<div class="s-fbt ${cls}">${E(msg)}</div>`;
      ins.forEach((x) => (x.readOnly = true));
      ZG.$("#s-act").innerHTML = `<button class="btn wide" id="s-next">${E(Q.i + 1 >= Q.order.length ? ZG.t("Підсумок") : ZG.t("Далі"))}</button>`;
      { const nx = guard(() => { snd("ui_click"); next(); }); ZG.$("#s-next").onclick = nx; onEnter = nx; }
    };
    const check = () => {
      if (Q.solved) return;
      const { c, els, order } = count();
      if (c.some((x) => isNaN(x) || x < 1)) { snd("ui_click"); ZG.$("#s-fb").innerHTML = `<div class="s-fbt bad">${E(ZG.t("Коефіцієнти — цілі числа від 1"))}</div>`; return; }
      const bad = order.filter((e) => els[e][0] !== els[e][1]);
      Q.tries++;
      if (bad.length) {
        const card = ZG.$("#s-card"); card.classList.remove("shake"); void card.offsetWidth; card.classList.add("shake");
        ZG.haptic("error"); snd("answer_wrong");
        ZG.$("#s-fb").innerHTML = `<div class="s-fbt bad">${E(ZG.t("Ще не зрівняно: {0}", bad.join(", ")))}</div>`;
        return;
      }
      const g = c.reduce((a, b) => gcd(a, b));
      if (g > 1) { snd("ui_click"); ZG.$("#s-fb").innerHTML = `<div class="s-fbt">${E(ZG.t("Зрівняно! Але всі числа можна поділити на {0} — зроби їх меншими", g))}</div>`; return; }
      Q.solved = true;
      if (!Q.peeked) {
        Q.right++;
        const key = eqKey(eq);
        if (!P.eq.solved.includes(key)) P.eq.solved.push(key);
        save();
        ZG.haptic("success"); snd("equation_balanced");
        doneUi(Q.tries === 1 ? ZG.t("З першої спроби!") : praise(), "ok");
      } else doneUi(ZG.t("Зрівняно з підказкою — без нагороди"), "");
    };
    ZG.$("#s-check").onclick = check;
    onEnter = check;
    ZG.$("#s-peek").onclick = () => {
      const sol = ZG.solveEq(Lh, Rh);
      if (!sol) return;
      Q.peeked = true;
      ins.forEach((x, i) => (x.value = String(sol[i])));
      draw();
      Q.solved = true;
      doneUi(ZG.t("Підглянуто — без нагороди. Розбери, чому саме так."), "");
    };
    onSubExit = () => (Q.i || Q.solved ? eqEnd(Q, true) : hub()); ZG.$("#s-exit").onclick = () => onSubExit(); enterSub();
  }
  function eqEnd(Q, aborted) {
    const total = aborted ? Q.i + (Q.solved ? 1 : 0) : Q.order.length; /* вийшли до «Далі»: щойно зрівняне теж рахуємо, інакше «2 з 1» */
    const nb = [];
    if (total && ZG.progress.award(P, "first")) nb.push("first");
    const ms = mono() - Q.t0;
    P.sessions.push({ ts: ZG.now(), mode: "eq", right: Q.right, total, ms, dRating: 0 });
    if (ZG.track) ZG.track("round_end", { gid: G.id, n: total });
    save();
    renderEnd({
      mode: "eq", kicker: ZG.t("Рівняння"), title: Q.right === total && total === Q.order.length ? ZG.t("Усі рівняння зрівняно!") : !Q.right ? ZG.t("Рівняння ще не вийшли") : ZG.t("Рівняння пройдено"),
      sub: ZG.t("Розв'язано без підказки: {0} з {1}. Усього в колекції: {2}", Q.right, total, P.eq.solved.length),
      right: Q.right, total, r0: Q.r0, r1: rating(), up: [], nb, wrongHtml: "", again: eqStart,
      snd: aborted || !total ? "" : Q.right / total >= 0.75 ? "test_complete_high" : "test_complete_retry",
      ctx: { kind: "session", right: Q.right, total, dRating: 0 },
    });
  }
})();
