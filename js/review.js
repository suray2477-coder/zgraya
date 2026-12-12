/* Зграя 2 — екран «Перевірка карток» для дорослого (реліз А, 12.12.2026).
   Показує ВСІ картки з тексту матеріалу, дає виправити питання/відповідь/пояснення/хибні, видалити картку, підтвердити сумнівну
   й поставити позначку «Перевірено дорослим». Працює з рядками тексту: результат — новий текст матеріалу (рядки карток переписані,
   рядки «? причина» прибрані для підтверджених і видалених). Двомовні картки (є переклад) правити тут не можна — лише видалити/підтвердити. */
(function () {
  "use strict";
  const ZG = window.ZG;
  if (!ZG) return;
  const E = ZG.esc, T = (k, ...a) => ZG.t(k, ...a);
  const clean = (s) => String(s == null ? "" : s).replace(/[\r\n\t;]+/g, (m) => (m.indexOf(";") >= 0 ? "," : " ")).replace(/\s+/g, " ").trim();

  /** Збирає один рядок картки у форматі «питання ; відповідь ; пояснення ; хибна1 | хибна2». */
  function compose(c) {
    const q = clean(c.q), a = clean(c.a), e = clean(c.e);
    let w = clean(c.w).split("|").map((x) => x.trim()).filter(Boolean).join(" | ");
    if (w && w.indexOf("|") < 0) w += " |"; /* одна хибна без «|» парсер прийняв би за пояснення */
    if (w) return `${q} ; ${a} ; ${e} ; ${w}`;
    return e ? `${q} ; ${a} ; ${e}` : `${q} ; ${a}`;
  }

  /** open({text, verified, onApply(newText, verified)}) */
  function open(o) {
    const parsed = ZG.parseMaterial(o.text);
    const cards = parsed.pairs.map((p, i) => ({
      i, q: p[0], a: p[1], e: p[2] || "", w: p[3] || "", bil: Array.isArray(p[4]),
      doubt: parsed.doubts[i] || "", del: false, ok: false, dirty: false,
    }));
    if (!cards.length) { ZG.toast(T("Немає карток для перевірки")); return; }
    const prev = document.activeElement;
    const wrap = document.createElement("div");
    wrap.className = "rv-wrap"; wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-modal", "true"); wrap.setAttribute("aria-label", T("Перевірка карток"));
    document.body.appendChild(wrap); document.body.classList.add("rv-open");
    let only = cards.some((c) => c.doubt); /* є сумніви — спершу лише вони */
    let verified = !!o.verified;

    const close = () => { document.removeEventListener("keydown", onKey, true); wrap.remove(); document.body.classList.remove("rv-open"); try { prev && prev.focus && prev.focus(); } catch (e) {} };
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    document.addEventListener("keydown", onKey, true);

    const cardHTML = (c) => {
      const flag = c.doubt && !c.ok && !c.dirty;
      const dis = c.bil ? " disabled" : "";
      if (c.del) return `<div class="rv-card del" data-i="${c.i}"><span class="mute small">${E(T("Картку видалено"))}</span> <button type="button" class="linkbtn" data-act="undo">${E(T("Повернути"))}</button></div>`;
      return `<div class="rv-card${flag ? " doubt" : ""}" data-i="${c.i}">
        ${flag ? `<div class="rv-why">⚠ ${E(T("Сумнів: {0}", c.doubt))}</div>` : ""}
        <label class="f">${E(T("Питання"))}<textarea rows="2" data-f="q"${dis}>${E(c.q)}</textarea></label>
        <label class="f">${E(T("Відповідь"))}<textarea rows="1" data-f="a"${dis}>${E(c.a)}</textarea></label>
        <label class="f">${E(T("Пояснення"))}<textarea rows="2" data-f="e"${dis}>${E(c.e)}</textarea></label>
        <label class="f">${E(T("Хибні варіанти (через |)"))}<textarea rows="1" data-f="w"${dis}>${E(c.w)}</textarea></label>
        ${c.bil ? `<p class="mute small">${E(T("Двомовну картку правте в тексті; тут її можна лише видалити."))}</p>` : ""}
        <div class="rv-act">${flag ? `<button type="button" class="btn sm" data-act="ok">✓ ${E(T("Підтвердити картку"))}</button>` : ""}<button type="button" class="btn ghost sm" data-act="del">${E(T("Видалити"))}</button></div>
      </div>`;
    };
    const live = () => cards.filter((c) => !c.del);
    const nDoubt = () => live().filter((c) => c.doubt && !c.ok && !c.dirty).length;
    const draw = (keepScroll) => {
      const list = wrap.querySelector(".rv-list"), sc = list ? list.scrollTop : 0;
      const shown = cards.filter((c) => !only || c.del || (c.doubt && !c.ok && !c.dirty));
      wrap.innerHTML = `<div class="rv-box">
        <div class="rv-head"><h2>${E(T("Перевірка карток"))}</h2><button type="button" class="btn ghost sm" data-act="cancel" aria-label="${E(T("Закрити"))}">✕</button></div>
        <p class="mute small rv-sum">${E(T("Карток: {0}", live().length))}${nDoubt() ? ` · <b class="rv-warn">${E(T("зі сумнівом: {0}", nDoubt()))}</b>` : ""}
          ${cards.some((c) => c.doubt) ? ` <button type="button" class="linkbtn" data-act="only">${E(only ? T("Показати всі") : T("Лише зі сумнівом"))}</button>` : ""}</p>
        <div class="rv-list">${shown.map(cardHTML).join("") || `<p class="mute">${E(T("Усі сумніви розв'язано."))}</p>`}</div>
        <div class="rv-foot">
          <label class="rv-vf"><input type="checkbox" id="rv-vf"${verified ? " checked" : ""}> ${E(T("Картки перевірено дорослим"))}</label>
          <div class="rv-btns"><button type="button" class="btn ghost" data-act="cancel">${E(T("Скасувати"))}</button><button type="button" class="btn" data-act="apply">${E(T("Готово"))}</button></div>
        </div></div>`;
      const nl = wrap.querySelector(".rv-list"); if (nl && keepScroll) nl.scrollTop = sc;
    };
    draw();
    try { wrap.querySelector("[data-act=apply]").focus({ preventScroll: true }); } catch (e) {}

    wrap.addEventListener("input", (e) => {
      const t = e.target, box = t.closest && t.closest(".rv-card"); if (!box || !t.dataset.f) return;
      const c = cards[+box.dataset.i]; c[t.dataset.f] = t.value; c.dirty = true; box.classList.remove("doubt"); const w = box.querySelector(".rv-why"); if (w) w.remove();
    });
    wrap.addEventListener("change", (e) => { if (e.target.id === "rv-vf") verified = e.target.checked; });
    wrap.addEventListener("click", (e) => {
      const b = e.target.closest && e.target.closest("[data-act]"); if (!b) { if (e.target === wrap) close(); return; }
      const box = b.closest(".rv-card"), c = box ? cards[+box.dataset.i] : null, act = b.dataset.act;
      if (act === "cancel") return close();
      if (act === "only") { only = !only; return draw(); }
      if (act === "ok" && c) { c.ok = true; return draw(true); }
      if (act === "del" && c) { c.del = true; return draw(true); }
      if (act === "undo" && c) { c.del = false; return draw(true); }
      if (act === "apply") {
        const bad = live().filter((x) => !x.bil && (!clean(x.q) || !clean(x.a)));
        if (bad.length) { ZG.toast(T("Заповни питання й відповідь у всіх картках"), true); return; }
        const lines = parsed.src.slice(), drop = new Set();
        cards.forEach((x) => {
          const li = parsed.pl[x.i], di = parsed.dl[x.i];
          if (x.del) { drop.add(li); if (di != null) drop.add(di); return; }
          if (x.doubt && (x.ok || x.dirty) && di != null) drop.add(di);
          if (x.dirty && !x.bil) lines[li] = compose(x);
        });
        const out = lines.filter((_, k) => !drop.has(k)).join("\n");
        close();
        if (o.onApply) o.onApply(out, verified);
      }
    });
  }
  ZG.review = { open, compose };
})();
