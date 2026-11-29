/* «Повідомити про помилку» (29.11.2026).
   Вікно з категорією й описом. Разом з описом іде контекст: сторінка, режим гри, картка й відповідь гравця
   (з ZG.fbCtx, який заповнює student.js), саме посилання на гру (щоб відтворити), версія сайту, розмір екрана.
   Ім'я/нік гравця НЕ надсилаємо. Без інтернету звернення чекає в черзі (zg2:fb:queue) і йде пізніше.
   Сервер: POST ZG.API + "/api/fb" → таблиця feedback у D1. */
(function () {
  const ZG = window.ZG;
  const E = (s) => ZG.esc(s);
  const QK = "zg2:fb:queue";
  const CATS = [
    ["check", "Відповідь перевірено неправильно"],
    ["card", "Помилка в картці"],
    ["bug", "Щось не працює"],
    ["idea", "Ідея"],
    ["other", "Інше"],
  ];
  ZG.fbCtx = null;

  /* поточна сторінка: при переході контекст гри скидається (гра заповнить його знову) */
  const go = ZG.go;
  ZG.go = (name, arg) => { ZG.curRoute = name; ZG.fbCtx = null; return go(name, arg); };

  const ver = () => { const s = document.querySelector('script[src*="js/core.js"]'); const m = s && s.src.match(/[?&]v=(\w+)/); return m ? m[1] : ""; };
  const profile = () => { try { const p = JSON.parse(localStorage.getItem("zg2:profile") || "{}"); return { role: p.role || "", age: p.age || "", lang: p.lang || "" }; } catch (e) { return {}; } };

  function payload(cat, text, withGame) {
    const c = ZG.fbCtx || {};
    const g = withGame && ZG.params ? ZG.params.get("g") || "" : "";
    let pwa = false; try { pwa = matchMedia("(display-mode: standalone)").matches; } catch (e) {}
    return {
      cat, text,
      route: ZG.curRoute || (ZG.params && ZG.params.get("g") ? "play" : "home"),
      mode: c.mode || "", gid: withGame ? c.gid || "" : "", title: withGame ? c.title || "" : "",
      card: withGame && c.card ? c.card : null,
      ctx: Object.assign(profile(), {
        ag: c.ag || "", hash: location.hash || "", w: innerWidth, h: innerHeight, dpr: window.devicePixelRatio || 1,
        tg: !!(window.Telegram && Telegram.WebApp && Telegram.WebApp.initData), pwa, online: navigator.onLine,
        pro: !!(ZG.pro && ZG.pro.isPro && ZG.pro.isPro()), t: new Date().toISOString(),
      }),
      g: g.length <= 30000 ? g : "", ver: ver(), lang: ZG.lang || "",
    };
  }

  function post(body) {
    if (!ZG.API) return Promise.reject(new Error("no api"));
    return fetch(ZG.API + "/api/fb", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then((r) => { if (r.status === 429) return "limit"; if (!r.ok) throw new Error("http " + r.status); return "ok"; });
  }
  const queue = () => { try { return JSON.parse(localStorage.getItem(QK) || "[]"); } catch (e) { return []; } };
  const setQueue = (q) => { try { q.length ? localStorage.setItem(QK, JSON.stringify(q.slice(-5))) : localStorage.removeItem(QK); } catch (e) {} };
  function flush() {
    const q = queue(); if (!q.length || !navigator.onLine) return;
    const item = q.shift();
    post(item).then(() => { setQueue(q); if (q.length) setTimeout(flush, 1500); }).catch(() => {});
  }
  window.addEventListener("online", flush);
  setTimeout(flush, 4000);

  function close() { const ov = document.getElementById("fb-ov"); if (ov) ov.remove(); document.removeEventListener("keydown", onKey); }
  function onKey(e) { if (e.key === "Escape") close(); }

  function open(opt) {
    opt = opt || {};
    close();
    const c = ZG.fbCtx || {};
    const inGame = !!c.gid;
    let cat = opt.cat || (c.card ? "check" : "");
    const card = c.card;
    const cardLine = card ? `${card.dir === 1 ? card.a : card.q} → ${card.dir === 1 ? card.q : card.a}` : "";
    const ov = document.createElement("div");
    ov.id = "fb-ov"; ov.className = "fb-ov";
    ov.innerHTML = `<div class="panel fb-box" role="dialog" aria-modal="true" aria-labelledby="fb-h">
      <h2 id="fb-h">⚑ ${E(ZG.t("Повідомити про помилку"))}</h2>
      ${card ? `<div class="fb-card"><small>${E(ZG.t("Картка"))}</small> <b>${E(cardLine.slice(0, 160))}</b>${card.given != null ? `<br><small>${E(ZG.t("Твоя відповідь"))}:</small> <b>${E(String(card.given).slice(0, 80))}</b>` : ""}</div>` : ""}
      <div class="fb-cats" role="radiogroup">${CATS.map(([k, t]) => `<button type="button" class="fb-cat" data-c="${k}" role="radio" aria-checked="${k === cat}">${E(ZG.t(t))}</button>`).join("")}</div>
      <label class="fb-l" for="fb-t">${E(ZG.t("Що сталося і як мало бути?"))}</label>
      <textarea id="fb-t" rows="3" maxlength="1500" placeholder="${E(ZG.t("Напр.: написав «гітара», а гра просить емодзі"))}"></textarea>
      ${inGame ? `<label class="ck fb-ck"><input type="checkbox" id="fb-g" checked> <span>${E(ZG.t("Додати гру й картку, щоб ми змогли повторити помилку"))}</span></label>` : ""}
      <p class="mute fb-note">${E(ZG.t("Не пиши ім'я, телефон чи адресу. Ми отримаємо лише опис, гру й технічні дані (браузер, розмір екрана)."))}</p>
      <div class="fb-act"><button type="button" class="btn ghost" id="fb-x">${E(ZG.t("Скасувати"))}</button><button type="button" class="btn" id="fb-go" disabled>${E(ZG.t("Надіслати"))}</button></div>
    </div>`;
    document.body.appendChild(ov);
    const go$ = ov.querySelector("#fb-go"), t$ = ov.querySelector("#fb-t");
    const upd = () => { go$.disabled = !cat || (!t$.value.trim() && !(card && (cat === "check" || cat === "card"))); };
    ov.querySelectorAll(".fb-cat").forEach((b) => (b.onclick = () => {
      cat = b.dataset.c;
      ov.querySelectorAll(".fb-cat").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
      upd();
    }));
    t$.oninput = upd; upd();
    ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    ov.querySelector("#fb-x").onclick = close;
    document.addEventListener("keydown", onKey);
    setTimeout(() => { try { t$.focus({ preventScroll: true }); } catch (e) {} }, 60);
    go$.onclick = () => {
      const g$ = ov.querySelector("#fb-g");
      const body = payload(cat, t$.value.trim(), inGame && (!g$ || g$.checked));
      go$.disabled = true; go$.textContent = ZG.t("Надсилаю…");
      post(body).then((r) => {
        close();
        ZG.toast(r === "limit" ? ZG.t("Забагато звернень за годину. Спробуй пізніше.") : ZG.t("Дякуємо! Ми розберемося й виправимо."));
        if (r === "ok") flush();
      }).catch(() => {
        setQueue(queue().concat([body]));
        close();
        ZG.toast(ZG.t("Немає зв'язку. Звернення збережено й надішлеться автоматично."));
      });
    };
  }

  ZG.feedback = { open, flush, _payload: payload };
})();
