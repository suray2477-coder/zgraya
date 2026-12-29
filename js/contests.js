/* Зграя — «Підготовка до конкурсів» (12.12.2026): інструкція + готові набори карток. */
(function () {
  "use strict";
  const E = ZG.esc;
  /* Готові набори. Картки перевірені на помилки; сумнівні місця позначені рядками «? …» — дорослий дивиться їх у «Перевірити всі картки». */
  const SETS = [{
    id: "yatsyk3", t: "Картки для Марійки", sb: "ukrainian", ag: "p",
    text: `Назва: Картки для Марійки
Предмет: Українська мова
## Звуки, букви, склади
Скільки звуків у слові «щільний»? ; 7 ; Буква «щ» завжди позначає два звуки [шч], а «ь» звука не позначає: [ш ч і лʹ н и й] — 7 букв і 7 звуків. ; 5 | 6 | 8
У якому слові букв більше, ніж звуків: «яблуко», «джміль» чи «їжак»? ; джміль ; Буквосполучення «дж» позначає один злитий звук [дж], а «ь» звука не має: 6 букв, 4 звуки. ; яблуко | їжак
Який звук у слові «бджола» позначається двома буквами? ; дж ; Буквосполучення «дж» позначає один дзвінкий злитий приголосний звук [дж]. ; бд | жо | ла
Скільки складів у слові «Україна»? ; 4 ; У слові 4 голосні звуки (У-кра-ї-на), тому й 4 склади. Буква «ї» утворює окремий склад. ; 3 | 5 | 6
Поділи слово «ходжу» для переносу з рядка в рядок. ; хо-джу ; Буквосполучення «дж» і «дз» при переносі розривати не можна, якщо вони позначають один звук. ; ход-жу | ходж-у | хо-д-жу
Яке слово читається однаково зліва направо і справа наліво: «козак», «око» чи «сонце»? ; око ; Слово «око» є паліндромом — читається однаково в обох напрямках. ; козак | сонце
## Правопис і мовні помилки
Чи потрібен апостроф у слові «морквяний»? ; ні ; Перед «в» стоїть приголосний «к», а не голосний, тому апостроф не ставимо. ; так | лише в деяких словах
? Перевір у орфографічному словнику, чи не пишеться це слово з апострофом.
Виправ помилку в реченні: «Ми приймали участь у змаганнях». ; брали ; Українською правильно казати «брати участь», а не «приймати участь». ; тримали | давали | мали
Виправ помилку в реченні: «Учителька задала нам складне запитання». ; поставила ; Запитання в українській мові ставлять, а задають лише задачу чи домашнє завдання. ; поклала | дала | зробила
Виправ суржик у фразі: «Я рахую, що це правильна відповідь». ; вважаю ; Рахувати можна гроші чи яблука, а власну думку висловлюють словом «вважаю» або «гадаю». ; кажу | порахую | рахуюся
Виправ лексичну помилку: «Наступна зупинка — кінцева». ; остання ; Кінцевою може бути мета або станція, а зупинка транспорту — лише «остання». ; крайня | завершальна | заключна
Виправ лексичну помилку: «Відкрий, будь ласка, книгу». ; розгорни ; Книгу, зошит чи газету ми розгортаємо, а відкривають двері або вікно. ; закрий | відчини | розстели
? Вираз «відкрити книгу» теж трапляється в літературній мові — перевір за матеріалами конкурсу.
Виправ помилку в реченні: «Сьогодні на вулиці дуже сильний голольод». ; ожеледиця ; Крижана кірка на дорогах і тротуарах українською називається «ожеледиця» (на деревах і дротах — «ожеледь»). ; льодохід | сніговиця | заметіль
Виправ помилку в словосполученні: «самий кращий друг». ; найкращий ; Найвищий ступінь порівняння прикметників творимо префіксом «най-» (найкращий), без слова «самий». ; кращий | більш кращий | найбільш кращий
Виправ помилку в реченні: «Ми зустрінемося біля двох годин дня». ; близько ; Коли йдеться про приблизний час, замість кальки «біля» вживаємо «близько». ; поруч | поряд | навколо
Як правильно: «будь ласка» чи «будьласка»? ; будь ласка ; Слово «будь» і слово «ласка» пишемо окремо. ; будьласка | будь-ласка
Як правильно: «на протязі тижня» чи «протягом тижня»? ; протягом тижня ; Коли йдеться про час, уживаємо «протягом» або «упродовж». «На протязі» — це лише протяг у кімнаті. ; на протязі тижня | на протязі тиждня | у протяг тижня
## Слова і значення
Яке слово зайве: «ліс», «лісник», «лісовий», «лис»? ; лис ; Слово «лис» має інше значення (тварина) і не є спільнокореневим до слова «ліс». ; ліс | лісник | лісовий
Постав слово «кінь» у форму орудного відмінка (ким? чим?). ; конем ; При зміні слова голосний [і] чергується з [о], а [нʹ] твердіє: конем. ; конєм | коньом | кінем
Який іменник ховається в слові «жайворонок», якщо прибрати «жай» на початку і «ок» у кінці? ; ворон ; Якщо у слові «жайворонок» відкинути «жай-» і «-ок», залишиться слово «ворон». ; жай | воронок | ворона
## Складні слова
Яке слово утвориться, якщо скласти разом «листя» і «падає»? ; листопад ; Це складне слово з двома коренями, з'єднаними сполучним голосним «о». ; листяпад | листопадок | падалистя
Яке складне слово називає прилад, що сам варить каву? ; кавоварка ; Слово утворене з двох основ «кав-» і «вар-» за допомогою сполучного голосного «о». ; кававар | кававарка | кавоваритель
Як одним словом назвати людину, яка любить і знає книжки («книга» + «любити»)? ; книголюб ; Складне слово утворене поєднанням коренів «книг-» і «люб-» через сполучний голосний «о». ; книгалюб | книжколюб | любокнига
Утвори складне слово від слів «крига» і «ламати» (так називають корабель). ; криголам ; Корені «криг-» і «лам-» з'єднані сполучним голосним «о». ; кригоруб | кригоплав | крижоломка
## Фразеологізми
Заміни фразеологізм «накивати п'ятами» одним словом. ; утекти ; «Накивати п'ятами» означає швидко побігти, утекти звідкись. ; стояти | заснути | здатися
Добери антонім до фразеологізму «бити байдики». ; працювати ; «Бити байдики» — ледарювати, а протилежне за значенням — старанно працювати. ; ледарювати | відпочивати | гуляти
Заміни фразеологізм «тримати язик за зубами» одним словом. ; мовчати ; Цей фразеологізм означає уміти берегти таємницю, не розбовкати зайвого. ; кричати | розповідати | брехати
Як одним словом сказати про людину, про яку кажуть «у неї золоті руки»? ; майстер ; «Золоті руки» кажуть про людину, яка вміє все робити вправно, красиво та якісно. ; ювелір | золотар | багач
Добери антонім до фразеологізму «хоч голки збирай» (дуже світло). ; темно | темрява ; «Хоч голки збирай» — так світло, що видно найменшу голку, а протилежне — «хоч в око стрель» (темно). ; світло | ясно | сонячно
Що означає фразеологізм «кури не клюють»? ; багато ; Вираз «грошей кури не клюють» вживають, коли чогось є надзвичайно багато. ; мало | нічого | зерно
Заміни фразеологізм «зарубати на носі» одним дієсловом. ; запам'ятати | запам’ятати ; «Зарубати на носі» означає міцно, назавжди запам'ятати важливе правило чи пораду. ; забути | загубити | зламати
Добери синонім до фразеологізму «як кіт наплакав». ; мало ; Коли чогось зовсім мало або ледь вистачає, українці кажуть «як кіт наплакав». ; багато | сльози | дуже
Що означає вислів «ловити ґав»? ; неуважність ; «Ловити ґав» — бути розсіяним, неуважним, проґавити щось важливе. ; полювання | уважність | птахи
Заміни фразеологізм «пасти задніх» одним дієсловом. ; відставати ; «Пасти задніх» означає відставати в навчанні, роботі або змаганнях. ; випереджати | пастися | поспішати
## Загадки на кмітливість
Відгадай загадку: у якому слові сорок голосних звуків? ; сорока ; Слово «сорока» складається з назви числа «сорок» і однієї голосної букви «а» (сорок-а). ; сорок | сорочка | ворона
Що буде з вороною, коли їй мине сім років? ; піде восьмий ; Це загадка на уважність і логіку: після сьомого року життя настає восьмий. ; помре | стане сорокою | піде шостий`
  }];

  function gameOf(s) {
    const pr = ZG.parseMaterial(s.text);
    const g = { v: 2, t: ZG.cleanTitle(pr.title || s.t), au: "", r: "student", ag: s.ag, cc: "UA", ex: "", q: ZG.t("Питання"), a: ZG.t("Відповідь"), cs: 0, sb: s.sb, p: pr.pairs, e: pr.eqs };
    if (pr.heads && pr.heads.length) g.h = pr.heads;
    return g;
  }

  /* Напрями: як у «Шкільній програмі» — спершу обираєш напрям, потім бачиш лише його набори. */
  const DIRS = [
    { id: "yatsyk", cc: "UA", ico: "🇺🇦", name: "Конкурс Яцика", sub: "Українська мова, 3 клас", sets: () => SETS,
      note: "Готові картки з поясненнями: {0}. Перевірте їх разом із дитиною.",
      info: "Зграя не пов'язана з організаторами. Дати, класи й правила завжди перевіряйте в них.",
      links: [["Умови II та III етапів", "https://docs.google.com/document/d/1s-tLbKtdtwAOGc-WL4KGjHTGVsFjpa4P/edit"]] },
    /* 15.12.2026: курси «Антична історія» і «Антична культура» (рішення власника). Матеріал — за модельною програмою МОН «Історія України. Всесвітня історія. 6 клас»
       та енциклопедичними джерелами; перелік — у шапці js/contests-antiq.js. Обидва курси в одному файлі, він вантажиться лише при виборі напряму. */
    { id: "antiqh", cc: "UA", ico: "🏛️", name: "Антична історія", sub: "Давня Греція, Рим і Північне Причорномор'я · 6 клас і старші", src: "js/contests-antiq.js", sets: () => (window.ZG_CT_ANTIQ ? window.ZG_CT_ANTIQ.hist : null),
      note: "Карток: {0}",
      info: "Картки складено за модельною програмою МОН «Історія України. Всесвітня історія. 6 клас» і енциклопедичними джерелами. Місця, де джерела розходяться, позначено для дорослого в «Перевірити всі картки».",
      links: [["Модельна програма, 6 клас (Піскарьова, Щупак та ін.)", "https://osvita.ua/school/program/program-5-9/83127/"], ["Модельна програма, 6 клас (Гісем, Мартинюк та ін.)", "https://osvita.ua/school/program/program-5-9/90130/"]] },
    { id: "antiqc", cc: "UA", ico: "🎭", name: "Антична культура", sub: "Міфи, Олімпійські ігри, мистецтво, театр і філософія · 6 клас і старші", src: "js/contests-antiq.js", sets: () => (window.ZG_CT_ANTIQ ? window.ZG_CT_ANTIQ.cult : null),
      note: "Карток: {0}",
      info: "Картки складено за модельною програмою МОН «Історія України. Всесвітня історія. 6 клас» (розділи про культуру Греції й Рима) і енциклопедичними джерелами. Місця, де джерела розходяться, позначено для дорослого в «Перевірити всі картки».",
      links: [["Модельна програма, 6 клас (Піскарьова, Щупак та ін.)", "https://osvita.ua/school/program/program-5-9/83127/"]] },
    { id: "bank", cc: "UA", ico: "🏦", name: "Банк: РКО МСБ", sub: "Для працівників банку: 4 модулі й атестація", src: "js/contests-bank.js", sets: () => window.ZG_CT_BANK || null,
      note: "Карток: {0}",
      info: "Картки складено за публічними матеріалами банку. Сумнівні місця позначено. Тарифи й правила змінюються: перед атестацією звірте з чинною редакцією.",
      links: [] },
    /* 12.12.2026: Нідерланди — перша країна після України (рішення власника). Набори карток ще готуємо: поки опис, офіційний сайт і «Зробити свою гру». */
    { id: "kangoeroe", cc: "NL", ico: "🇳🇱", name: "Kangoeroe (Нідерланди)", sub: "Математика: groep 3–8 і середня школа, березень", sets: () => [],
      note: "Карток: {0}",
      info: "Готові набори для Kangoeroe ще готуємо. Поки що зробіть гру із завдань минулих років: на сайті конкурсу є архів. Зграя не пов'язана з організаторами.",
      links: [["Офіційний сайт Kangoeroe", "https://www.w4kangoeroe.nl"]] },
    /* 14.12.2026: Канада (рішення власника). Gauss — CEMC, University of Waterloo: Grades 7–8, 25 тестових завдань за 60 хв, 10–21.05.2027, участь через школу.
       Набори ще не готові: опис, офіційний сайт з архівом минулих завдань і «Зробити свою гру». */
    { id: "gauss", cc: "CA", ico: "🇨🇦", name: "Gauss (Канада)", sub: "Математика: Grades 7–8, травень", sets: () => [],
      note: "Карток: {0}",
      info: "25 тестових завдань за 60 хвилин, конкурс пишуть у школі 10–21 травня 2027 року (англійською або французькою). Готові набори ще готуємо. Поки що зробіть гру із завдань минулих років: на сайті конкурсу є архів із розв'язаннями. Зграя не пов'язана з організаторами.",
      links: [["Офіційний сайт Gauss", "https://cemc.uwaterloo.ca/contests/gauss"], ["Минулі завдання й розв'язання", "https://cemc.uwaterloo.ca/resources/past-contests"]] },
  ];
  /* Показуємо напрями країни навчання (+ українські, якщо дитина навчається і в українській школі). */
  const dirsFor = () => { const cs = ZG.studyCountries ? ZG.studyCountries() : ["UA"]; return DIRS.filter((d) => !d.cc || cs.indexOf(d.cc) >= 0); };
  const KEY = "zg2:ct";
  const ui = { adv: false, games: false };
  function loadSrc(d, done) {
    if (!d.src || d.sets()) { done(); return; }
    const sc = document.createElement("script"); sc.src = d.src + "?v=20261230a";
    sc.onload = done; sc.onerror = () => ZG.toast(ZG.t("Не вдалося завантажити набори. Перевір інтернет."), true); document.head.appendChild(sc);
  }

  /* ---------- Курс (15.12.2026, рішення власника): набори одного напряму = курс ----------
     Мета — щоб учень лишався в Зграї: «Вчитися і грати» для всього курсу, прогрес по курсу, «Поділитися курсом»,
     «Далі в курсі» після теми й при виході з неї, налаштування курсу (рівень, карток за раунд; без змін — середній рівень).
     Гра теми лишається звичайною грою (id = hash(g), прогрес не губиться); належність до курсу — параметр &ks=<напрям>.<номер теми>
     у посиланні та пам'ять пристрою zg2:crs {id гри: "напрям.номер"}. Параметр ks приймаємо, лише якщо id гри збігається з темою курсу. */
  const CRS = "zg2:crs", SNZ = "zg2:crs:snz", SET = "zg2:crs:set", SEL = "zg2:crs:sel", GAMES = "zg2:crs:games", DONE = "zg2:crs:done", ONCE = "zg2:crs:once", KS_RE = /^([a-z0-9]{1,20})\.(\d{1,2})$/;
  const itemsCache = {};
  let opening = false;
  ZG.course = {
    dir: (id) => DIRS.find((d) => d.id === id) || null,
    isCourse: (d) => !!d && (!!d.src || (d.sets() || []).length > 1),
    /** Кандидат курсу для гри: { d, i } або null (ще не звірено з наборами — див. check). */
    of(gid) {
      const m = ZG.store.get(CRS, {}) || {}, q = String(ZG.params.get("ks") || "");
      const r = KS_RE.exec(KS_RE.test(q) ? q : m[gid] || ""); if (!r) return null;
      const d = ZG.course.dir(r[1]); return ZG.course.isCourse(d) ? { d, i: +r[2] } : null;
    },
    /** Звірити кандидата з наборами (вони мають бути завантажені): тема i справді ця гра? Тоді запам'ятати. */
    check(gid, c) {
      const x = c && c.d.sets() && ZG.course.items(c.d)[c.i];
      if (!x || x.id !== gid || ZG.course.items(c.d).length < 2) return false;
      const m = ZG.store.get(CRS, {}) || {}; if (m[gid] !== c.d.id + "." + c.i) { m[gid] = c.d.id + "." + c.i; ZG.store.set(CRS, m); }
      return true;
    },
    /** Курс гри, лише вже звірений (набори завантажені). */
    sure(gid) { const c = ZG.course.of(gid); return c && c.d.sets() && ZG.course.check(gid, c) ? c : null; },
    /** Набори напряму завантажені? Якщо ні — вантажимо (файл курсу) і кличемо cb. */
    load(d, cb) { const l = d.sets(); if (l) return cb(); loadSrc(d, () => cb()); },
    /** Теми курсу як ігри: [{ i, t, raw, id, n, g }] (id той самий, що в «Моїх іграх»). Запам'ятовує належність ігор до курсу. */
    items(d) {
      const list = d.sets() || [];
      if (itemsCache[d.id] && itemsCache[d.id].length === list.length) return itemsCache[d.id];
      const m = ZG.store.get(CRS, {}) || {}; let ch = false;
      const out = list.map((s, i) => { const g = gameOf(s), raw = ZG.enc(g), id = ZG.hash(raw); if (m[id] !== d.id + "." + i) { m[id] = d.id + "." + i; ch = true; } return { i, t: g.t, raw, id, n: g.p.length, g }; });
      if (ch) ZG.store.set(CRS, m);
      return (itemsCache[d.id] = out);
    },
    /** Прогрес по курсу — за тим самим правилом, що й етапи гри курсу: тема (етап) пройдена, коли щонайменше 80% її карток
        на рівні «Майже знаю» і вище (найкращий стан картки з усіх ігор курсу на пристрої) або коли етап уже зараховано раніше.
        ki — теми, які рахуємо (за замовчуванням — обрані для гри курсу). */
    OK: 0.8,
    stat(d, ki) {
      const its = ZG.course.items(d), best = ZG.course.bestCards(d), sel = ki || ZG.course.sel(d), dn = ZG.course.doneList(d);
      let passed = 0, started = 0, cards = 0;
      const per = its.map((x) => {
        const ks = Array.from(new Set(x.g.p.map(ZG.cardKey))), good = ks.filter((k) => best[k] && best[k].lvl >= 2).length;
        const on = ks.some((k) => best[k]), share = ks.length ? good / ks.length : 0, ok = share >= ZG.course.OK || dn.indexOf(x.i) >= 0;
        const inSel = sel.indexOf(x.i) >= 0;
        if (inSel) { if (on) started++; if (ok) passed++; cards += x.n; }
        return { i: x.i, t: x.t, n: x.n, id: x.id, raw: x.raw, on, ok, inSel, pct: Math.round(share * 100) };
      });
      return { per, started, passed, total: sel.length, cards, pct: sel.length ? Math.round((100 * passed) / sel.length) : 0 };
    },
    /** Етапи (теми), уже зараховані на цьому пристрої: повтор старих карток не «відкочує» учня назад. */
    doneList: (d) => { const l = (ZG.store.get(DONE, {}) || {})[d.id]; return Array.isArray(l) ? l.filter(Number.isInteger) : []; },
    markDone(d, i) { const all = ZG.store.get(DONE, {}) || {}, l = ZG.course.doneList(d); if (l.indexOf(i) >= 0) return false; all[d.id] = l.concat(i); ZG.store.set(DONE, all); return true; },
    /** Позначка «вперше на цьому пристрої» для подій (ключ — довільний рядок). */
    once(key) { const m = ZG.store.get(ONCE, {}) || {}; if (m[key]) return false; m[key] = 1; ZG.store.set(ONCE, m); return true; },
    /** Розширені налаштування курсу. lv: e — легкий (завжди варіанти відповіді), m — середній (як у темі: нові картки з варіантами,
        далі ввести відповідь), h — складний (одразу ввести відповідь); n — карток за раунд. Не задано — середній рівень, 10 карток. */
    LV: ["e", "m", "h"], NS: [5, 10, 15],
    settings(d) { const s = (ZG.store.get(SET, {}) || {})[d.id] || {}; return { lv: ZG.course.LV.indexOf(s.lv) >= 0 ? s.lv : "m", n: ZG.course.NS.indexOf(+s.n) >= 0 ? +s.n : 10, set: !!(s.lv || s.n) }; },
    setSettings(d, v) { const all = ZG.store.get(SET, {}) || {}; all[d.id] = Object.assign({}, all[d.id] || {}, v); ZG.store.set(SET, all); },
    /** Посилання на весь курс: відкриває «Підготовку до конкурсів» з обраним напрямом. */
    link: (d) => ZG.link({ ct: d.id }) + "#contests",
    /** Анонімна подія курсу для аналізу «що цікаво, а що ні» (15.12.2026, рішення власника).
        Іде через ZG.track: лише після згоди на старті й якщо статистику не вимкнено (Політика, DNT/GPC).
        Без ніків, відповідей і id пристрою: вид події, route = курс[.тема, звідки], n — одне число (для переходів — номер теми, куди),
        first — уперше на цьому пристрої (щоб рахувати учнів, а не натискання). */
    ev(kind, d, i, n, first) {
      try { if (ZG.track) ZG.track("course", { kind, route: "crs:" + d.id + (i != null ? "." + i : ""), n: n == null ? undefined : Math.max(0, Math.round(n)), first: first ? true : undefined }); } catch (e) {}
    },
    share(d) {
      const st = ZG.course.stat(d);
      ZG.share(ZG.t("Курс «{0}» у Зграї ({1}): {2}, {3} з поясненнями. Відкрий посилання й натисни «Вчитися і грати». Без реєстрації.", ZG.t(d.name), ZG.t(d.sub),
        ZG.plural(st.total, ZG.t("тема"), ZG.t("теми"), ZG.t("тем")), ZG.plural(st.cards, ZG.t("картка"), ZG.t("картки"), ZG.t("карток"))), ZG.course.link(d));
    },
    /** Відкрити тему курсу як гру. how — звідки (для статистики), from — номер теми, з якої перейшли; go — одразу почати раунд. */
    open(d, i, how, from, go) {
      if (opening) return;
      const x = ZG.course.items(d)[i]; if (!x) return;
      opening = true; setTimeout(() => { opening = false; }, 3000);
      const fresh = ZG.course.once("open:" + d.id + "." + i);
      if (from != null) ZG.course.ev(how, d, from, i, fresh); else ZG.course.ev(how || "open", d, i, null, fresh);
      ZG.library.add(Object.assign({}, x.g, { id: x.id, raw: x.raw }));
      location.href = ZG.localUrl(ZG.link({ g: x.raw, ks: d.id + "." + i, go: go ? 1 : null }));
    },
    /* ---------- гра курсу (уточнення власника 15.12.2026): курс головний — одна гра з обраних тем курсу ----------
       Теми — етапи гри (розділи «## …»). Які теми включити — прапорці в розкривному списку «Ігри курсу» (за замовчуванням усі).
       Гра курсу описує сама себе: kc — напрям, ki — номери тем; її id = hash(g), як у будь-якої гри. */
    sel(d) {
      const n = ZG.course.items(d).length, s = (ZG.store.get(SEL, {}) || {})[d.id];
      const out = Array.isArray(s) ? s.filter((i) => Number.isInteger(i) && i >= 0 && i < n) : [];
      return out.length ? Array.from(new Set(out)).sort((a, b) => a - b) : ZG.course.items(d).map((x) => x.i);
    },
    setSel(d, list) { const all = ZG.store.get(SEL, {}) || {}; all[d.id] = list; ZG.store.set(SEL, all); },
    game(d, sel) {
      const its = ZG.course.items(d), ki = (sel || ZG.course.sel(d)).filter((i) => its[i]);
      const p = [], h = [];
      ki.forEach((i) => { h.push([p.length, its[i].t]); its[i].g.p.forEach((c) => p.push(c)); });
      const f = its[ki[0]].g;
      const g = { v: 2, t: ZG.cleanTitle(ZG.t("Курс «{0}»", ZG.t(d.name))), au: "", r: "student", ag: f.ag, cc: f.cc, ex: "", q: f.q, a: f.a, cs: 0, sb: f.sb, p, e: [], h, kc: d.id, ki };
      const raw = ZG.enc(g); return { g, raw, id: ZG.hash(raw), ki };
    },
    /** Чи гра справді гра курсу (зібрана з тем цього курсу) — захист статистики від підроблених посилань. */
    isGame(gm) {
      if (!gm || typeof gm.kc !== "string" || !Array.isArray(gm.ki)) return null;
      const d = ZG.course.dir(gm.kc); if (!d || !d.sets()) return null;
      const n = ZG.course.items(d).length, ki = gm.ki.filter((i) => Number.isInteger(i) && i >= 0 && i < n);
      if (!ki.length || ki.length !== gm.ki.length) return null;
      return ZG.course.game(d, ki).id === gm.id ? d : null;
    },
    /** Відкрити гру курсу з обраних тем; go — одразу раунд «Тренування». */
    play(d, how, from) {
      if (opening) return;
      const cg = ZG.course.game(d); if (!cg.g.p.length) return;
      opening = true; setTimeout(() => { opening = false; }, 3000);
      const ids = ZG.store.get(GAMES, {}) || {}; ids[d.id] = Array.from(new Set([cg.id].concat(ids[d.id] || []))).slice(0, 12); ZG.store.set(GAMES, ids);
      ZG.course.ev(how || "play", d, from != null ? from : null, cg.ki.length, ZG.course.once("play:" + d.id));
      ZG.library.add(Object.assign({}, cg.g, { id: cg.id, raw: cg.raw }));
      location.href = ZG.localUrl(ZG.link({ g: cg.raw, go: 1 }));
    },
    /** Найкращий стан кожної картки курсу з усіх його ігор на пристрої (теми окремо + ігри курсу): прогрес не губиться, хоч де грали. */
    bestCards(d) {
      const ids = ZG.course.items(d).map((x) => x.id).concat((ZG.store.get(GAMES, {}) || {})[d.id] || []), best = {};
      ids.forEach((id) => {
        const raw = ZG.store.get("zg2:p:" + id, null); if (!raw || !raw.cards) return;
        const p = ZG.progress.sanitize(raw); if (!p) return;
        Object.keys(p.cards).forEach((k) => { const c = p.cards[k], b = best[k]; if (!b || c.lvl > b.lvl || (c.lvl === b.lvl && (c.last || 0) > (b.last || 0))) best[k] = c; });
      });
      return best;
    },
    /** «Далі може бути цікаво»: не частіше разу на добу для курсу. */
    snoozed: (d) => ZG.now() - ((ZG.store.get(SNZ, {}) || {})[d.id] || 0) < ZG.DAY,
    snooze(d) { const s = ZG.store.get(SNZ, {}) || {}; s[d.id] = ZG.now(); ZG.store.set(SNZ, s); },
    /** Рядок прогресу курсу (HTML) для сторінки курсу, меню гри й екрана результату. cur — номер поточної теми. */
    barHTML(st) {
      return `<div class="crs-bar" role="img" aria-label="${E(ZG.t("Пройдено етапів: {0} з {1}", st.passed, st.total))}"><i style="width:${Math.max(0, Math.min(100, st.pct))}%"></i></div>
        <p class="mute small crs-sum">${E(ZG.t("Пройдено етапів: {0} з {1}", st.passed, st.total))}${st.started > st.passed ? " · " + E(ZG.t("розпочато: {0}", st.started)) : ""}</p>`;
    },
  };

  function page() {
    ZG.setTheme(ZG.myTheme());
    const steps = [
      ["Дізнайтеся формат", "На сайті організатора перевірте класи, етапи, дати й тип завдань: тест чи відкриті відповіді, на швидкість чи без обмеження часу. Зграя вчить знань, а формат треба знати наперед."],
      ["Зберіть матеріал", "Найкраща основа — завдання минулих років цього конкурсу. Сфотографуйте сторінки (розділ «Фото» розпізнає текст) або вставте текст. Додайте розділи підручника з теми конкурсу."],
      ["Зробіть ігри за темами", "Одна гра — одна тема, по 10–15 карток. Рядок картки: «питання ; відповідь ; пояснення». Заголовок розділу — «## Назва». Пояснення пишіть завжди: після помилки дитина бачить, чому саме так."],
      ["Перевірте картки", "Натисніть «Перевірити всі картки»: виправте або видаліть сумнівне. Це обов'язково для карток від ШІ, особливо з мов: наголоси й правопис ШІ плутає. Сумнівне місце можна позначити рядком «? причина» під карткою."],
      ["Тренуйтеся щодня по 10–15 хвилин", "Зграя сама повертає картки, на яких дитина помиляється. Коротко щодня краще, ніж довго раз на тиждень."],
      ["За тиждень — змішана гра", "Об'єднайте всі теми в одну гру й грайте на швидкість. За день до конкурсу повторіть лише помилки (блок «Сьогодні повторити» на головній)."],
      ["Перед конкурсом без нових тем", "Виспіться, повторіть улюблені картки й помилки. Результат тренування можна надіслати батькам кнопкою в кінці гри."]
    ];
    const st = ZG.store.get(KEY, {}), dirs = dirsFor();
    /* посилання «Поділитися курсом» (?ct=напрям): відкриваємо цей напрям, навіть якщо країна навчання інша */
    { const ct = String(ZG.params.get("ct") || ""), cd = ZG.course.dir(ct); if (cd) { if (dirs.indexOf(cd) < 0) dirs.push(cd); st.d = cd.id; ZG.store.set(KEY, st); } }
    if (st.d && !dirs.some((d) => d.id === st.d)) delete st.d;
    if (!st.d && dirs.length === 1) st.d = dirs[0].id; // один напрям для країни → одразу відкритий
    ZG.$("#app").innerHTML = `<div data-route="contests" class="ct-page">
      <div class="cr-top"><button class="btn ghost sm" id="ct-back">← ${E(ZG.t("Назад"))}</button></div>
      <section class="panel"><h2>🏆 ${E(ZG.t("Підготовка до конкурсів"))}</h2>
        ${dirs.length ? "" : `<p>${E(ZG.t("Наборів для конкурсів твоєї країни ще немає. Зроби гру зі свого матеріалу — нижче є поради, як готуватися."))}</p>`}
        <div${dirs.length ? "" : " hidden"}><p class="mute">${E(ZG.t("Обери напрям: покажемо готові набори карток."))}</p>
        <h3>${E(ZG.t("Напрям"))}</h3>
        <div class="chips" id="ct-dirs" role="group" aria-label="${E(ZG.t("Напрям"))}">${dirs.map((d) =>
          `<button type="button" class="chip${st.d === d.id ? " on" : ""}" data-dir="${d.id}" aria-pressed="${st.d === d.id}">${d.ico} ${E(ZG.t(d.name))}</button>`).join("")}</div></div></section>
      <div id="ct-res"></div>
      <details class="panel ct-more"><summary>${E(ZG.t("Як підготуватися: 7 кроків"))}</summary><ol class="ct-steps">${steps.map((s) => `<li><b>${E(ZG.t(s[0]))}.</b> ${E(ZG.t(s[1]))}</li>`).join("")}</ol>
        <div class="row"><button class="btn" id="ct-new">${E(ZG.t("Зробити свою гру"))}</button></div></details>
      <details class="panel ct-more ct-media" id="ct-vdet"><summary>${E(ZG.t("Відеоінструкція"))} <span class="mute">· ${E(ZG.t("1,5 хв"))}</span></summary>
        <div id="ct-vbox"><video controls playsinline preload="none" poster="media/marijka-flow.jpg" src="media/marijka-flow.mp4" data-vid="marijka-flow"></video></div></details>
      <details class="panel ct-more"><summary>${E(ZG.t("Де взяти матеріал"))}</summary>${ZG.sourcesHTML()}</details></div>`;
    ZG.$("#ct-back").onclick = () => ZG.leaveSection();
    /* відео — лише коли розгорнули блок */
    const vd = ZG.$("#ct-vdet");
    vd.addEventListener("toggle", () => {
      const v = vd.querySelector("video");
      if (vd.open) { try { v.play(); } catch (e) {} try { ZG.track && ZG.track("view", { route: "video:marijka-flow" }); } catch (e) {} }
      else { try { v.pause(); } catch (e) {} }
    });
    ZG.$("#ct-new").onclick = () => ZG.creator.nav("create");
    const res = () => {
      const box = ZG.$("#ct-res"), d = dirs.find((x) => x.id === st.d);
      if (!box) return;
      if (!dirs.length) { box.innerHTML = ""; return; } /* для цієї країни напрямів немає: обирати нічого (30.12) */
      if (!d) { box.innerHTML = `<section class="panel"><p class="mute">${E(ZG.t("Обери напрям, щоб побачити набори."))}</p></section>`; return; }
      const list = d.sets();
      if (list && !list.length) {
        box.innerHTML = `<section class="panel"><h2>${d.ico} ${E(ZG.t(d.name))}</h2><p class="mute">${E(ZG.t(d.sub))}</p><p>${E(ZG.t(d.info))}</p>
          ${d.links.map((l) => `<p><a href="${E(l[1])}" target="_blank" rel="noopener">${E(ZG.t(l[0]))}</a></p>`).join("")}
          <div class="row"><button class="btn" id="ct-own">${E(ZG.t("Зробити свою гру"))}</button></div></section>`;
        ZG.$("#ct-own").onclick = () => ZG.creator.nav("create");
        return;
      }
      if (!list) { box.innerHTML = `<section class="panel"><p class="mute">${E(ZG.t("Завантажую набори…"))}</p></section>`; loadSrc(d, res); return; }
      /* курс (уточнення власника 15.12.2026): курс головний — «Вчитися і грати» запускає одну гру з обраних тем курсу (теми — етапи),
         під нею «Розширені налаштування» (без змін — середній рівень), «Поділитися курсом»; ігри курсу — у розкривному списку,
         з прапорцем «включити в гру курсу» і можливістю відкрити кожну окремо. Для одного набору (Яцик) — як було. */
      const isC = ZG.course.isCourse(d) && list.length > 1, cs = isC ? ZG.course.stat(d) : null, cset = isC ? ZG.course.settings(d) : null, csel = isC ? ZG.course.sel(d) : null;
      const LVN = { e: [ZG.t("Легкий"), ZG.t("завжди з варіантами відповіді")], m: [ZG.t("Середній"), ZG.t("нові картки з варіантами, далі вводиш сам")], h: [ZG.t("Складний"), ZG.t("одразу вводиш відповідь сам")] };
      const its = isC ? ZG.course.items(d) : null;
      const nSel = isC ? csel.reduce((a, i) => a + its[i].n, 0) : 0;
      box.innerHTML = isC ? `<section class="panel crs-panel"><h2>${d.ico} ${E(ZG.t(d.name))}</h2><p class="mute">${E(ZG.t(d.sub))}</p>
        <div class="crs-head">${ZG.course.barHTML(cs)}
          <button class="btn s-big crs-go" id="ct-go">▶ ${E(ZG.t("Вчитися і грати"))}</button>
          <p class="mute small crs-here">${E(ZG.t("Тем у грі: {0} з {1} · {2}", csel.length, its.length, ZG.plural(nSel, ZG.t("картка"), ZG.t("картки"), ZG.t("карток"))))} · ${E(LVN[cset.lv][0])}, ${E(ZG.t("{0} карток за раунд", cset.n))}</p>
          <details class="crs-adv" id="ct-adv"${ui.adv ? " open" : ""}><summary>${E(ZG.t("Розширені налаштування"))}</summary>
            <p class="mute small">${E(cset.set ? ZG.t("Діють для гри курсу і для кожної гри курсу окремо.") : ZG.t("Поки нічого не змінено: діє середній рівень."))}</p>
            <div class="sw-row"><span class="sw-l">${E(ZG.t("Рівень"))}</span><div class="seg" role="group" aria-label="${E(ZG.t("Рівень"))}" data-set="lv">${ZG.course.LV.map((v) => `<button type="button" data-v="${v}" aria-pressed="${cset.lv === v}">${E(LVN[v][0])}</button>`).join("")}</div></div>
            <p class="mute small crs-lvnote">${E(LVN[cset.lv][1])}</p>
            <div class="sw-row"><span class="sw-l">${E(ZG.t("Карток за раунд"))}</span><div class="seg" role="group" aria-label="${E(ZG.t("Карток за раунд"))}" data-set="n">${ZG.course.NS.map((v) => `<button type="button" data-v="${v}" aria-pressed="${cset.n === v}">${v}</button>`).join("")}</div></div></details>
          <details class="crs-adv crs-games" id="ct-games"${ui.games ? " open" : ""}><summary>${E(ZG.t("Ігри курсу ({0})", its.length))}</summary>
            <p class="mute small">${E(ZG.t("Познач, які теми включити в гру курсу. Кожну гру можна відкрити й окремо."))}</p>
            ${its.map((x) => { const pp = cs.per[x.i], on = csel.indexOf(x.i) >= 0;
              return `<div class="ct-set crs-item${pp.on ? " on" : ""}"><label class="crs-ck"><input type="checkbox" data-sel="${x.i}"${on ? " checked" : ""}><span><span class="crs-n">${x.i + 1}</span> <b>${E(x.t)}</b><small class="mute"> · ${E(ZG.t(d.note, x.n))}${pp.ok ? " · ✓ " + E(ZG.t("пройдено")) : pp.on ? " · " + E(ZG.t("вивчено {0}%", pp.pct)) : ""}</small></span></label>
                <div class="row"><button class="btn ghost sm" data-play="${x.i}">${E(ZG.t("Грати окремо"))}</button><button class="btn ghost sm" data-edit="${x.i}">${E(ZG.t("У конструкторі"))}</button></div></div>`; }).join("")}
          </details>
          <div class="row"><button class="btn ghost" id="ct-share">↗ ${E(ZG.t("Поділитися курсом"))}</button></div></div>
        <p class="mute small">${E(ZG.t(d.info))}</p>
        ${d.links.map((l) => `<p><a href="${E(l[1])}" target="_blank" rel="noopener">${E(ZG.t(l[0]))}</a></p>`).join("")}</section>`
      : `<section class="panel"><h2>${d.ico} ${E(ZG.t(d.name))}</h2><p class="mute">${E(ZG.t(d.sub))}</p>
        ${list.map((s, i) => { const n = ZG.parseMaterial(s.text).pairs.length;
          return `<div class="ct-set"><h3>${E(s.t)}</h3><p class="mute">${E(ZG.t(d.note, n))}</p>
          <div class="row"><button class="btn" data-play="${i}">${E(ZG.t("Вчити і грати"))}</button><button class="btn alt" data-edit="${i}">${E(ZG.t("Відкрити в конструкторі"))}</button></div></div>`; }).join("")}
        <p class="mute small">${E(ZG.t(d.info))}</p>
        ${d.links.map((l) => `<p><a href="${E(l[1])}" target="_blank" rel="noopener">${E(ZG.t(l[0]))}</a></p>`).join("")}</section>`;
      ZG.$$("[data-play]", box).forEach((b) => b.onclick = () => {
        if (isC) return ZG.course.open(d, +b.dataset.play, "open");
        const s = list[+b.dataset.play], g = gameOf(s), raw = ZG.enc(g), id = ZG.hash(raw);
        ZG.library.add(Object.assign({}, g, { id, raw }));
        location.href = ZG.localUrl(ZG.link({ g: raw }));
      });
      if (isC) {
        if (ZG.params.get("ct") === d.id && !ui.scrolled) { ui.scrolled = true; setTimeout(() => { try { ZG.$(".crs-panel").scrollIntoView({ block: "start" }); } catch (e) {} }, 60); }
        ZG.$("#ct-go").onclick = () => ZG.course.play(d, "play");
        ZG.$("#ct-share").onclick = () => ZG.course.share(d);
        ["adv", "games"].forEach((k) => { const el = ZG.$("#ct-" + k); el.addEventListener("toggle", () => { ui[k] = el.open; }); });
        ZG.$$("[data-set] [data-v]", box).forEach((b) => b.onclick = () => {
          const k = b.parentNode.dataset.set; ZG.course.setSettings(d, { [k]: k === "n" ? +b.dataset.v : b.dataset.v }); ui.adv = true; res();
        });
        ZG.$$("[data-sel]", box).forEach((c) => c.onchange = () => {
          const on = ZG.$$("[data-sel]", box).filter((x) => x.checked).map((x) => +x.dataset.sel);
          if (!on.length) { c.checked = true; ZG.toast(ZG.t("У грі курсу має бути хоча б одна тема.")); return; }
          ZG.course.setSel(d, on); ui.games = true; res();
        });
        /* «сторінку курсу відкрили» — раз на сесію браузера для курсу */
        try { const sk = "zg:crsview:" + d.id; if (!sessionStorage.getItem(sk)) { sessionStorage.setItem(sk, "1"); ZG.course.ev("view", d, null, cs.pct, ZG.course.once("view:" + d.id)); } } catch (e) {}
      }
      ZG.$$("[data-edit]", box).forEach((b) => b.onclick = () => {
        const s = list[+b.dataset.edit], cst = Object.assign({}, ZG.store.get("zg2:creator", {}), { text: s.text, t: ZG.parseMaterial(s.text).title || s.t, sb: s.sb, ag: s.ag });
        delete cst.made; delete cst.vf; ZG.store.set("zg2:creator:v3", 1); ZG.store.set("zg2:creator", cst); ZG.creator.nav("create");
      });
    };
    ZG.$$("[data-dir]").forEach((b) => b.onclick = () => {
      st.d = b.dataset.dir; ZG.store.set(KEY, st);
      ZG.$$("[data-dir]").forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-pressed", String(on)); });
      res(); ZG.$("#ct-res").scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    res();
  }
  ZG.route("contests", page);
  window.addEventListener("hashchange", () => { if (location.hash === "#contests" && (!ZG.consent || ZG.consent.ok())) ZG.go("contests"); });
})();
