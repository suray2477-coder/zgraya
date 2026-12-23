/* Зграя 2 — базова юридична основа: Умови користування, Політика конфіденційності,
   згода «Ознайомлений(-а) і погоджуюсь» при першому вході. Тексти: uk / en / ru (custom → en).
   Реквізити власника заповнено 05.12.2026; перед платним запуском перевірити тексти з юристом. */
(function () {
  "use strict";
  const ZG = window.ZG;
  const VERSION = ZG && ZG.API ? "2026-12-06" : "2026-11-25";
  /* власник (05.12.2026): фізична особа; після реєстрації ФОП/компанії — оновити назву й підняти VERSION */
  const OWNER = {
    name: "Сураєв Володимир Вячеславович", country: "Україна", email: "zgraya.org@gmail.com",
    en: { name: "Volodymyr Suraiev", country: "Ukraine" }, ru: { name: "Сураев Владимир Вячеславович", country: "Украина" },
  };
  ZG.LEGAL = { VERSION, OWNER };
  ZG.consent = {
    get: () => ZG.store.get("zg2:consent", null),
    ok() { const c = ZG.consent.get(); return !!(c && c.v === VERSION); },
    set(age16) { ZG.store.set("zg2:consent", { v: VERSION, ts: ZG.now(), age16: !!age16, lang: ZG.lang }); },
  };
  const O = OWNER;
  const L = {
    uk: {
      termsH: "Умови користування", privH: "Політика конфіденційності", ver: "Версія від",
      terms: [
        ["Що це", `«Зграя» — інструмент, який перетворює навчальний матеріал на гру-тренажер. Сервіс надає ${O.name} (${O.country}). Звернення: ${O.email}.`],
        ["Хто може користуватися", "Дорослі — самостійно. Діти й підлітки молодші 16 років — зі згоди батьків або інших законних представників; батьки відповідають за користування дитиною. Для дітей молодших 13 років гру створює й надсилає дорослий."],
        ["Ваш матеріал", "Додавайте лише матеріал, на який маєте право (власні нотатки, аркуші вчителя для навчання). Не додавайте персональні дані інших людей. Ви відповідаєте за зміст створених ігор."],
        ["Без гарантій результату", "Прогноз оцінки в симуляторі — орієнтир, а не обіцянка. Відповіді в іграх створюють користувачі або AI-сервіси й можуть містити помилки — перевіряйте важливе з підручником."],
        ["Поведінка", "Заборонено використовувати сервіс для образ, переслідування, реклами, збору чужих даних чи шкідливого вмісту."],
        ["Платні функції", "Базові функції безкоштовні. Підписка Pro оплачується через платіжного провайдера на умовах, показаних перед оплатою; пробний період — 14 днів без оплати. Скасувати можна будь-коли — доступ діє до кінця оплаченого періоду. Права споживача за законом вашої країни (зокрема право на відмову від договору в ЄС) зберігаються."],
        ["Без реклами й лутбоксів", "У сервісі немає реклами, випадкових платних нагород і віртуальної валюти за гроші."],
        ["Зміни", "Умови можуть оновлюватися; про суттєві зміни ми попросимо погодитися знову."],
      ],
      priv: [
        ["Ваші дані залишаються на пристрої", "Зміст гри зберігається в самому посиланні. Прогрес, нік, рейтинг і введені оцінки зберігаються лише в браузері на вашому пристрої. Ми їх не отримуємо й не бачимо."],
        ["Короткі посилання", "Коли ви ділитеся грою або карткою результату, ми зберігаємо на сервері вміст цього посилання (той самий, що й так пішов би в месенджер: матеріал гри, нік і результат на картці), щоб надіслати коротку адресу на кшталт zgraya.org/?s=…. Більше нічого з пристрою не передається. Якщо сервер недоступний, надсилається звичайне довге посилання.", "srv"],
        ["Анонімна статистика", "Щоб покращувати сервіс, ми рахуємо анонімні події: створено гру (назва, кількість карток, вік гравців, країна школи, тип роботи — без питань і відповідей), відкрито гру, завершено раунд, натиснуто «Поділитися» (що саме і через який месенджер), відкрито картку результату. Для офлайн-додатка так само рахуємо: почато й завершено збирання додатка (для учня чи для репетитора), встановлення (Android, iPhone чи комп'ютер), відкриття без інтернету і перенесення на інший пристрій (QR, код чи посилання). У курсах «Підготовки до конкурсів» додатково рахуємо, яку тему відкрили, завершили чи покинули посеред раунду, чи обрали «Далі» або «Не зараз», відповідь на «Тема була цікава?» і частку правильних відповідей у раунді — без самих відповідей, щоб бачити, які теми цікаві, а які варто покращити. Назва й іконка додатка, ігри та прогрес при цьому на сервер не надсилаються; події без інтернету чекають на пристрої й ідуть, коли з'явиться мережа. У статистиці ми не збираємо ніки, оцінки, відповіді, IP-адреси чи ідентифікатори пристрою; країну визначаємо за запитом і зберігаємо лише її код. Статистику можна вимкнути перемикачем нижче; ми також не надсилаємо її, якщо браузер передає сигнал «Не відстежувати» (DNT або GPC).", "srv"],
        ["Що ви передаєте самі", "Коли ви натискаєте «Поділитися», «Звіт репетитору» чи «Показати батькам», дані йдуть через обраний вами месенджер лише тим, кому ви їх надіслали. Перенесення ігор і прогресу на інший пристрій відбувається без нашого сервера — через QR-код, код чи посилання, які ви передаєте самі; ім'я з пристрою не переноситься. На месенджери поширюються їхні власні правила."],
        ["Фото аркуша (за бажанням)", "Якщо ви натискаєте «Сфотографувати аркуш», фото (до 4, стиснені на пристрої, без геоданих) разом із текстом запиту передаються через наш сервер до Google Gemini API, щоб скласти картки. Ми фото не зберігаємо ні на сервері, ні в журналах; за умовами платного Gemini API Google не використовує ці дані для навчання своїх моделей. Фотографуйте лише навчальний аркуш — без облич, прізвищ та інших персональних даних. Щоб рахувати денний ліміт, ми зберігаємо випадковий ідентифікатор, створений на пристрої, і зашифрований відбиток IP-адреси на одну добу; з Pro рахуємо лише кількість ігор з фото родини за поточний місяць.", "srv"],
        ["Звірка з Вікіпедією й наголоси (за бажанням)", "Кнопка «Звірити з Вікіпедією» (і сама звірка після фото) надсилає текст карток (питання й відповіді, без імен) через наш сервер до Вікіпедії та Google Gemini, щоб позначити сумнівні картки; ми текст не зберігаємо. Для правильних наголосів в озвучці сервер запитує у Вікіпедії статті за словами-відповідями гри. Текст Вікіпедії — ліцензія CC BY-SA, ми показуємо назву й посилання на статтю."],
        ["Озвучка", "Щоб прочитати питання вголос, текст фрази (без ніка й відповідей гравця) надсилається на наш сервер і до Google Cloud Text-to-Speech; готовий звук кешується, щоб ту саму фразу не озвучувати вдруге.", "srv"],
        ["Вхід дорослих і Pro (за бажанням)", "Входять лише дорослі (18+): батьки, репетитори, повнолітні учні — через Google або Telegram, без пароля. Ми зберігаємо тільки незворотний хеш ідентифікатора облікового запису (без пошти, імені, номера телефону чи фото), дату пробного періоду, строк Pro і випадкові ідентифікатори під'єднаних пристроїв із підписом, який дає дорослий (наприклад, ім'я дитини — можна не вказувати). Дитина не входить і нічого про себе не передає: її пристрій під'єднує дорослий кодом. Коли на будь-якому пристрої, зокрема дитячому, вводять код родини або Pro, ми зберігаємо хеш IP-адреси (для IPv6 — її мережі) і лічильник спроб, щоб захистити коди від підбору; це наш законний інтерес. Саму IP-адресу в базу не записуємо. Лічильник діє 15 хвилин, а прострочений запис видаляється, коли хтось наступного разу вводить код. Пристрій можна від'єднати будь-коли; щоб видалити обліковий запис, напишіть нам.", "srv"],
        ["Зв'язані пристрої (Pro, за бажанням)", "Якщо ви вмикаєте «Зв'язати пристрої», ігри, прогрес і профіль гравця шифруються на вашому пристрої «ключем родини» і зберігаються на нашому сервері лише в зашифрованому вигляді. Ключ знають тільки ваші пристрої — ми не можемо прочитати ці дані й не можемо відновити їх без ключа. Пристрій можна від'єднати будь-коли; щоб видалити копію на сервері, напишіть нам.", "srv"],
        ["Звернення й назви картинок", "Коли ви натискаєте «Повідомити про помилку», ми зберігаємо ваш текст і дані поточної картки, щоб виправити помилку. Якщо в створеній грі є назва картинки, якої немає в нашому наборі, ми зберігаємо лише цю назву, мову й вік гравців — щоб домалювати картинку.", "srv"],
        ["Мінімум даних", "Імені, прізвища, школи чи телефону ми не просимо; фото — лише аркуша і лише якщо ви самі його надсилаєте. Використовуйте нік і не вписуйте персональні дані в ігри та звіти."],
        ["Без рекламного відстеження", "Рекламних трекерів і сторонньої аналітики немає, дані не продаються. Сторінка може завантажувати шрифти Google Fonts і скрипт Telegram — ці сервіси бачать технічні дані запиту (IP-адресу)."],
        ["Діти", "Для молодших 16 років потрібна згода батьків. Профілі дітей приватні; публічних рейтингів з іменами немає."],
        ["Оплата", "Платіжні дані обробляє платіжний провайдер; ми їх не зберігаємо."],
        ["Ваші права", `Ви можете будь-коли видалити всі дані з цього пристрою кнопкою нижче. З питань щодо даних: ${O.email}.`],
      ],
      wipe: "Видалити всі дані з цього пристрою", wipeQ: "Усі ігри, прогрес і налаштування на цьому пристрої буде видалено. Продовжити?", yes: "Так, видалити", no: "Скасувати", wiped: "Дані видалено", agreed: "Ви погодилися", home: "На головну", statsOpt: "Надсилати анонімну статистику використання", statsDnt: "Ваш браузер передає сигнал «Не відстежувати», тому статистика не надсилається.",
      welcome: "Ласкаво просимо до «Зграї»!", intro: "Це гра-тренажер, що доповнює навчальну програму, а не замінює її.",
      pts: ["Створюй ігри з навчального матеріалу — фото, скриншота, файлу чи тексту. Проходь рівні й отримуй прогрес!", "Аркуш із підручника, параграф чи частина тексту за хвилину стають грою, яка допомагає запам’ятати.", "Прогрес зберігається лише на цьому або прив’язаному пристрої. Реклами немає, телефону чи пошти ми не просимо, ім’я — за бажанням."], introSrv: " Ми рахуємо лише анонімну статистику використання — її можна вимкнути.",
      ck1a: "Я ознайомлений(-а) з", ck1b: "Умовами користування", ck1c: "та", ck1d: "Політикою конфіденційності", ck1e: "і погоджуюсь",
      ck2: "Мені виповнилося 16 років <b>або</b> мої батьки знають і погоджуються", go: "Погоджуюсь і продовжую", back: "Повернутися до згоди", foot: "Умови та конфіденційність", pricing: "Тарифи",
    },
    en: {
      termsH: "Terms of Use", privH: "Privacy Policy", ver: "Version of",
      terms: [
        ["What this is", `Zgraya turns study material into a practice game. The service is provided by ${O.en.name} (${O.en.country}). Contact: ${O.email}.`],
        ["Who may use it", "Adults on their own. Children and teens under 16 only with the consent of a parent or legal guardian, who is responsible for the child's use. For children under 13, an adult creates and sends the game."],
        ["Your material", "Only add material you have the right to use (your own notes, a teacher's worksheet for learning). Do not add other people's personal data. You are responsible for the content of games you create."],
        ["No guaranteed results", "The simulator's grade forecast is a guide, not a promise. Answers in games are created by users or AI services and may contain mistakes — check important facts with your textbook."],
        ["Conduct", "Do not use the service for insults, harassment, advertising, collecting others' data or harmful content."],
        ["Paid features", "Basic features are free. Pro is paid through a payment provider on the terms shown before payment; the 14-day trial is free. You can cancel anytime — access lasts until the end of the paid period. Your statutory consumer rights (including the EU right of withdrawal) remain unaffected."],
        ["No ads or loot boxes", "There are no ads, no random paid rewards and no virtual currency sold for money."],
        ["Changes", "These terms may be updated; for material changes we will ask you to agree again."],
      ],
      priv: [
        ["Your data stays on your device", "Game content lives in the link itself. Progress, nickname, rating and entered grades are stored only in the browser on your device. We do not receive or see them."],
        ["Short links", "When you share a game or a result card, we store the contents of that link on our server (the same thing that would otherwise go into the messenger: the game material, the nickname and the result on the card) so that a short address like zgraya.org/?s=… can be sent instead. Nothing else from the device is sent. If the server is unavailable, the regular long link is shared.", "srv"],
        ["Anonymous statistics", "To improve the service we count anonymous events: a game was created (title, number of cards, players' age group, school country, type of test — without questions or answers), a game was opened, a round was finished, Share was tapped (what was shared and through which messenger), a result card was opened. For the offline app we count in the same way: app building started and finished (for a student or a tutor), installation (Android, iPhone or computer), opening without internet and transfer to another device (QR, code or link). In the contest-prep courses we also count which topic was opened, finished or left mid-round, whether “Next” or “Not now” was chosen, the answer to “Was the topic interesting?” and the share of correct answers in a round — without the answers themselves — to see which topics are interesting and which need improving. The app's name and icon, games and progress are not sent to the server; events made offline wait on the device and are sent once there is a connection. In these statistics we do not collect nicknames, grades, answers, IP addresses or device identifiers; the country is derived from the request and only its code is stored. You can turn statistics off with the switch below; we also send nothing if your browser sends a Do Not Track or GPC signal.", "srv"],
        ["What you share yourself", "When you tap Share, Report to tutor or Show parents, data travels through the messenger you choose, only to the people you send it to. Moving games and progress to another device happens without our server — through a QR code, code or link that you pass on yourself; the name saved on the device is not transferred. Those messengers apply their own rules."],
        ["Worksheet photos (optional)", "If you tap Photograph the worksheet, the photos (up to 4, compressed on the device, without location data) and the request text go through our server to the Google Gemini API to build the cards. We do not store the photos on the server or in logs; under the paid Gemini API terms Google does not use this data to train its models. Photograph only the study sheet — no faces, names or other personal data. To count the daily limit we keep a random identifier created on the device and a hashed fingerprint of the IP address for one day; with Pro we only count the family's photo games in the current month.", "srv"],
        ["Wikipedia check and stress marks (optional)", "The Check against Wikipedia button (and the automatic check after a photo) sends the card text (questions and answers, no names) through our server to Wikipedia and the Google Gemini API to flag doubtful cards; we do not store it. For correct stress in the voice-over, the server looks up Wikipedia articles for the game's answer words. Wikipedia text is CC BY-SA; we show the article title and a link."],
        ["Voice", "To read a question aloud, the phrase text (without the nickname or the player's answers) is sent to our server and to Google Cloud Text-to-Speech; the audio is cached so the same phrase is not voiced twice.", "srv"],
        ["Adult sign-in and Pro (optional)", "Only adults (18+) sign in: parents, tutors, adult learners — with Google or Telegram, no password. We store only an irreversible hash of the account identifier (no email, name, phone number or photo), the trial date, the Pro end date and random identifiers of connected devices with a label the adult gives (for example the child's first name — optional). Children do not sign in and share nothing about themselves: an adult connects their device with a code. When a family or Pro code is entered on any device, including a child's, we store a hash of the IP address (for IPv6, of its network) and a count of attempts to protect codes from guessing; this is our legitimate interest. We do not write the IP address itself to the database. The count applies for 15 minutes, and an expired record is deleted the next time anyone enters a code. A device can be disconnected at any time; to delete the account, write to us.", "srv"],
        ["Linked devices (Pro, optional)", "If you turn on “Link devices”, games, progress and the player profile are encrypted on your device with a “family key” and stored on our server only in encrypted form. Only your devices know the key — we cannot read this data and cannot restore it without the key. You can unlink a device at any time; to delete the copy on the server, write to us.", "srv"],
        ["Reports and picture names", "When you tap Report a mistake, we store your text and the current card so we can fix the mistake. If a created game uses a picture name that is not in our set, we store only that name, the language and the players' age group so we can draw it.", "srv"],
        ["Minimal data", "We never ask for your name, school or phone; photos are only of a worksheet and only if you send one. Use a nickname and keep personal data out of games and reports."],
        ["No advertising tracking", "No advertising trackers or third-party analytics, no selling of data. The page may load Google Fonts and the Telegram script; these services see technical request data (IP address)."],
        ["Children", "Users under 16 need parental consent. Children's profiles are private; there are no public rankings with names."],
        ["Payments", "Payment data is processed by the payment provider; we do not store it."],
        ["Your rights", `You can delete all data from this device at any time with the button below. Data questions: ${O.email}.`],
      ],
      wipe: "Delete all data from this device", wipeQ: "All games, progress and settings on this device will be deleted. Continue?", yes: "Yes, delete", no: "Cancel", wiped: "Data deleted", agreed: "You agreed on", home: "Home", statsOpt: "Send anonymous usage statistics", statsDnt: "Your browser sends a Do Not Track signal, so no statistics are sent.",
      welcome: "Welcome to Zgraya!", intro: "A training game that supports the school curriculum rather than replacing it.",
      pts: ["Make games from study material — a photo, a screenshot, a file or text. Clear levels and watch your progress grow!", "A textbook page, a paragraph or a piece of text becomes a game in a minute, and the game helps you remember.", "Progress stays only on this device or a linked one. No ads, we never ask for a phone number or email, and your name is optional."], introSrv: " We only count anonymous usage statistics, and you can turn them off.",
      ck1a: "I have read the", ck1b: "Terms of Use", ck1c: "and the", ck1d: "Privacy Policy", ck1e: "and I agree",
      ck2: "I am 16 or older <b>or</b> my parents know and agree", go: "Agree and continue", back: "Back to consent", foot: "Terms & privacy", pricing: "Pricing",
    },
    ru: {
      termsH: "Условия использования", privH: "Политика конфиденциальности", ver: "Версия от",
      terms: [
        ["Что это", `«Зграя» превращает учебный материал в игру-тренажёр. Сервис предоставляет ${O.ru.name} (${O.ru.country}). Обращения: ${O.email}.`],
        ["Кто может пользоваться", "Взрослые — самостоятельно. Дети и подростки младше 16 лет — с согласия родителей или законных представителей, которые отвечают за использование ребёнком. Для детей младше 13 лет игру создаёт и отправляет взрослый."],
        ["Ваш материал", "Добавляйте только материал, на который у вас есть право (свои заметки, листы учителя для учёбы). Не добавляйте персональные данные других людей. Вы отвечаете за содержание созданных игр."],
        ["Без гарантии результата", "Прогноз оценки в симуляторе — ориентир, а не обещание. Ответы в играх создают пользователи или AI-сервисы, они могут содержать ошибки — проверяйте важное по учебнику."],
        ["Поведение", "Запрещено использовать сервис для оскорблений, преследования, рекламы, сбора чужих данных или вредного контента."],
        ["Платные функции", "Базовые функции бесплатны. Подписка Pro оплачивается через платёжного провайдера на условиях, показанных перед оплатой; пробный период 14 дней бесплатно. Отменить можно в любой момент — доступ действует до конца оплаченного периода. Права потребителя по закону вашей страны (в т. ч. право отказа от договора в ЕС) сохраняются."],
        ["Без рекламы и лутбоксов", "В сервисе нет рекламы, случайных платных наград и виртуальной валюты за деньги."],
        ["Изменения", "Условия могут обновляться; о существенных изменениях мы попросим согласиться снова."],
      ],
      priv: [
        ["Ваши данные остаются на устройстве", "Содержимое игры хранится в самой ссылке. Прогресс, ник, рейтинг и введённые оценки хранятся только в браузере на вашем устройстве. Мы их не получаем и не видим."],
        ["Короткие ссылки", "Когда вы делитесь игрой или карточкой результата, мы сохраняем на сервере содержимое этой ссылки (то же, что и так ушло бы в мессенджер: материал игры, ник и результат на карточке), чтобы отправить короткий адрес вида zgraya.org/?s=…. Больше ничего с устройства не передаётся. Если сервер недоступен, отправляется обычная длинная ссылка.", "srv"],
        ["Анонимная статистика", "Чтобы улучшать сервис, мы считаем анонимные события: создана игра (название, количество карточек, возраст игроков, страна школы, тип работы — без вопросов и ответов), открыта игра, завершён раунд, нажато «Поделиться» (что именно и через какой мессенджер), открыта карточка результата. Для офлайн-приложения так же считаем: начата и завершена сборка приложения (для ученика или для репетитора), установка (Android, iPhone или компьютер), открытие без интернета и перенос на другое устройство (QR, код или ссылка). В курсах «Подготовки к конкурсам» дополнительно считаем, какую тему открыли, завершили или бросили посреди раунда, выбрали ли «Дальше» или «Не сейчас», ответ на «Тема была интересной?» и долю правильных ответов в раунде — без самих ответов, чтобы видеть, какие темы интересны, а какие стоит улучшить. Название и иконка приложения, игры и прогресс на сервер не отправляются; события без интернета ждут на устройстве и уходят, когда появится сеть. В статистике мы не собираем ники, оценки, ответы, IP-адреса или идентификаторы устройства; страну определяем по запросу и храним только её код. Статистику можно отключить переключателем ниже; мы также не отправляем её, если браузер передаёт сигнал «Не отслеживать» (DNT или GPC).", "srv"],
        ["Что вы передаёте сами", "Когда вы нажимаете «Поделиться», «Отчёт репетитору» или «Показать родителям», данные идут через выбранный вами мессенджер только тем, кому вы их отправили. Перенос игр и прогресса на другое устройство происходит без нашего сервера — через QR-код, код или ссылку, которые вы передаёте сами; имя с устройства не переносится. На мессенджеры распространяются их собственные правила."],
        ["Фото листа (по желанию)", "Если вы нажимаете «Сфотографировать лист», фото (до 4, сжатые на устройстве, без геоданных) вместе с текстом запроса передаются через наш сервер в Google Gemini API, чтобы составить карточки. Мы не храним фото ни на сервере, ни в журналах; по условиям платного Gemini API Google не использует эти данные для обучения своих моделей. Фотографируйте только учебный лист — без лиц, фамилий и других персональных данных. Чтобы считать дневной лимит, мы храним случайный идентификатор, созданный на устройстве, и зашифрованный отпечаток IP-адреса в течение суток; с Pro считаем только количество игр с фото семьи за текущий месяц.", "srv"],
        ["Сверка с Википедией и ударения (по желанию)", "Кнопка «Сверить с Википедией» (и сверка после фото) отправляет текст карточек (вопросы и ответы, без имён) через наш сервер в Википедию и Google Gemini, чтобы отметить сомнительные карточки; мы текст не храним. Для правильных ударений в озвучке сервер запрашивает в Википедии статьи по словам-ответам игры. Текст Википедии — лицензия CC BY-SA, мы показываем название и ссылку на статью."],
        ["Озвучка", "Чтобы прочитать вопрос вслух, текст фразы (без ника и ответов игрока) отправляется на наш сервер и в Google Cloud Text-to-Speech; готовый звук кэшируется, чтобы одну и ту же фразу не озвучивать повторно.", "srv"],
        ["Вход взрослых и Pro (по желанию)", "Входят только взрослые (18+): родители, репетиторы, совершеннолетние ученики — через Google или Telegram, без пароля. Мы храним только необратимый хеш идентификатора учётной записи (без почты, имени, номера телефона и фото), дату пробного периода, срок Pro и случайные идентификаторы подключённых устройств с подписью от взрослого (например, имя ребёнка — необязательно). Ребёнок не входит и ничего о себе не передаёт: его устройство подключает взрослый кодом. Когда на любом устройстве, в том числе детском, вводят код семьи или Pro, мы храним хеш IP-адреса (для IPv6 — её сети) и счётчик попыток, чтобы защитить коды от подбора; это наш законный интерес. Сам IP-адрес в базу не записываем. Счётчик действует 15 минут, а просроченная запись удаляется, когда кто-то в следующий раз вводит код. Устройство можно отключить в любой момент; чтобы удалить учётную запись, напишите нам.", "srv"],
        ["Связанные устройства (Pro, по желанию)", "Если вы включаете «Связать устройства», игры, прогресс и профиль игрока шифруются на вашем устройстве «ключом семьи» и хранятся на нашем сервере только в зашифрованном виде. Ключ знают только ваши устройства — мы не можем прочитать эти данные и не можем восстановить их без ключа. Устройство можно отвязать в любой момент; чтобы удалить копию на сервере, напишите нам.", "srv"],
        ["Обращения и названия картинок", "Когда вы нажимаете «Сообщить об ошибке», мы сохраняем ваш текст и данные текущей карточки, чтобы исправить ошибку. Если в созданной игре есть название картинки, которой нет в нашем наборе, мы сохраняем только это название, язык и возраст игроков — чтобы дорисовать картинку.", "srv"],
        ["Минимум данных", "Мы не просим имя, школу или телефон; фото — только листа и только если вы сами его отправляете. Используйте ник и не вписывайте персональные данные в игры и отчёты."],
        ["Без рекламного отслеживания", "Рекламных трекеров и сторонней аналитики нет, данные не продаются. Страница может загружать шрифты Google Fonts и скрипт Telegram — эти сервисы видят технические данные запроса (IP-адрес)."],
        ["Дети", "Для младше 16 лет нужно согласие родителей. Профили детей приватны; публичных рейтингов с именами нет."],
        ["Оплата", "Платёжные данные обрабатывает платёжный провайдер; мы их не храним."],
        ["Ваши права", `Вы можете в любой момент удалить все данные с этого устройства кнопкой ниже. Вопросы о данных: ${O.email}.`],
      ],
      wipe: "Удалить все данные с этого устройства", wipeQ: "Все игры, прогресс и настройки на этом устройстве будут удалены. Продолжить?", yes: "Да, удалить", no: "Отмена", wiped: "Данные удалены", agreed: "Вы согласились", home: "На главную", statsOpt: "Отправлять анонимную статистику использования", statsDnt: "Ваш браузер передаёт сигнал «Не отслеживать», поэтому статистика не отправляется.",
      welcome: "Добро пожаловать в «Зграю»!", intro: "Это игра-тренажёр, которая дополняет учебную программу, а не заменяет её.",
      pts: ["Создавай игры из учебного материала — фото, скриншота, файла или текста. Проходи уровни и получай прогресс!", "Лист из учебника, параграф или часть текста за минуту становятся игрой, которая помогает запомнить.", "Прогресс хранится только на этом или привязанном устройстве. Рекламы нет, телефон и почту мы не просим, имя — по желанию."], introSrv: " Мы считаем только анонимную статистику использования — её можно отключить.",
      ck1a: "Я ознакомлен(-а) с", ck1b: "Условиями использования", ck1c: "и", ck1d: "Политикой конфиденциальности", ck1e: "и соглашаюсь",
      ck2: "Мне исполнилось 16 лет <b>или</b> мои родители знают и согласны", go: "Соглашаюсь и продолжаю", back: "Вернуться к согласию", foot: "Условия и конфиденциальность", pricing: "Тарифы",
    },
  };
  /* Текст вітального екрана додатковими мовами (лише вхідна інформація; решта інтерфейсу — через «Інша мова») */
  const GATE_X = {"Español": {"welcome": "¡Bienvenido a Zgraya!", "intro": "Un juego de entrenamiento que complementa el programa escolar, no lo sustituye.", "pts": ["Crea juegos a partir de material de estudio: una foto, una captura, un archivo o un texto. ¡Supera niveles y mira cómo crece tu progreso!", "Una página del libro, un párrafo o un trozo de texto se convierte en juego en un minuto, y el juego te ayuda a recordar.", "El progreso se guarda solo en este dispositivo o en uno vinculado. Sin anuncios, nunca pedimos teléfono ni correo y el nombre es opcional."], "introSrv": " Solo contamos estadísticas de uso anónimas y puedes desactivarlas.", "ck1a": "He leído los", "ck1b": "Términos de uso", "ck1c": "y la", "ck1d": "Política de privacidad", "ck1e": "y acepto", "ck2": "Tengo 16 años o más <b>o</b> mis padres lo saben y están de acuerdo", "go": "Aceptar y continuar", "note": "Los Términos y la Política se muestran en inglés."}, "Italiano": {"welcome": "Benvenuto in Zgraya!", "intro": "Un gioco di allenamento che integra il programma scolastico, non lo sostituisce.", "pts": ["Crea giochi dal materiale di studio: una foto, uno screenshot, un file o un testo. Supera i livelli e guarda crescere i tuoi progressi!", "Una pagina del libro, un paragrafo o un pezzo di testo diventa un gioco in un minuto, e il gioco ti aiuta a ricordare.", "I progressi restano solo su questo dispositivo o su uno collegato. Niente pubblicità, non chiediamo mai telefono o e-mail e il nome è facoltativo."], "introSrv": " Contiamo solo statistiche d'uso anonime e puoi disattivarle.", "ck1a": "Ho letto i", "ck1b": "Termini d'uso", "ck1c": "e l'", "ck1d": "Informativa sulla privacy", "ck1e": "e accetto", "ck2": "Ho 16 anni o più <b>oppure</b> i miei genitori lo sanno e sono d'accordo", "go": "Accetta e continua", "note": "I Termini e l'Informativa sono mostrati in inglese."}, "Nederlands": {"welcome": "Welkom bij Zgraya!", "intro": "Een oefenspel dat het schoolprogramma aanvult en niet vervangt.", "pts": ["Maak spellen van studiemateriaal: een foto, screenshot, bestand of tekst. Haal levels en zie je voortgang groeien!", "Een bladzijde uit je boek, een paragraaf of een stuk tekst wordt in een minuut een spel, en het spel helpt je onthouden.", "Voortgang blijft alleen op dit of een gekoppeld apparaat. Geen reclame, we vragen nooit om telefoonnummer of e-mail en je naam is optioneel."], "introSrv": " We tellen alleen anonieme gebruiksstatistieken en je kunt die uitzetten.", "ck1a": "Ik heb de", "ck1b": "Gebruiksvoorwaarden", "ck1c": "en het", "ck1d": "Privacybeleid", "ck1e": "gelezen en ga akkoord", "ck2": "Ik ben 16 of ouder <b>of</b> mijn ouders weten het en gaan akkoord", "go": "Akkoord en doorgaan", "note": "De voorwaarden en het beleid staan in het Engels."}, "Português": {"welcome": "Bem-vindo ao Zgraya!", "intro": "Um jogo de treino que complementa o programa escolar, sem o substituir.", "pts": ["Cria jogos a partir de material de estudo: uma foto, uma captura de ecrã, um ficheiro ou um texto. Passa de nível e vê o teu progresso crescer!", "Uma página do manual, um parágrafo ou um pedaço de texto vira jogo em um minuto, e o jogo ajuda-te a memorizar.", "O progresso fica só neste dispositivo ou num dispositivo associado. Sem anúncios, nunca pedimos telefone nem e-mail e o nome é opcional."], "introSrv": " Contamos apenas estatísticas de utilização anónimas e podes desativá-las.", "ck1a": "Li os", "ck1b": "Termos de Utilização", "ck1c": "e a", "ck1d": "Política de Privacidade", "ck1e": "e concordo", "ck2": "Tenho 16 anos ou mais <b>ou</b> os meus pais sabem e concordam", "go": "Concordar e continuar", "note": "Os Termos e a Política são apresentados em inglês."}, "Deutsch": {"welcome": "Willkommen bei Zgraya!", "intro": "Ein Trainingsspiel, das den Lehrplan ergänzt und nicht ersetzt.", "pts": ["Erstelle Spiele aus Lernmaterial – Foto, Screenshot, Datei oder Text. Meistere Level und sieh deinen Fortschritt wachsen!", "Eine Buchseite, ein Absatz oder ein Textstück wird in einer Minute zum Spiel, und das Spiel hilft beim Merken.", "Der Fortschritt bleibt nur auf diesem oder einem verknüpften Gerät. Keine Werbung, wir fragen nie nach Telefonnummer oder E-Mail, der Name ist freiwillig."], "introSrv": " Wir zählen nur anonyme Nutzungsstatistiken, du kannst sie abschalten.", "ck1a": "Ich habe die", "ck1b": "Nutzungsbedingungen", "ck1c": "und die", "ck1d": "Datenschutzerklärung", "ck1e": "gelesen und stimme zu", "ck2": "Ich bin 16 oder älter <b>oder</b> meine Eltern wissen davon und sind einverstanden", "go": "Zustimmen und weiter", "note": "Bedingungen und Datenschutzerklärung sind auf Englisch."}, "Polski": {"welcome": "Witaj w Zgraya!", "intro": "Gra treningowa, która uzupełnia program szkolny, a nie go zastępuje.", "pts": ["Twórz gry z materiału do nauki — zdjęcia, zrzutu ekranu, pliku lub tekstu. Zdobywaj poziomy i patrz, jak rośnie twój postęp!", "Strona z podręcznika, akapit lub fragment tekstu zamienia się w grę w minutę, a gra pomaga zapamiętać.", "Postępy zostają tylko na tym lub powiązanym urządzeniu. Bez reklam, nigdy nie prosimy o telefon ani e-mail, a imię jest opcjonalne."], "introSrv": " Liczymy tylko anonimowe statystyki użycia i możesz je wyłączyć.", "ck1a": "Przeczytałem/-am", "ck1b": "Regulamin", "ck1c": "i", "ck1d": "Politykę prywatności", "ck1e": "i zgadzam się", "ck2": "Mam 16 lat lub więcej <b>albo</b> moi rodzice wiedzą i się zgadzają", "go": "Zgadzam się i kontynuuję", "note": "Regulamin i Polityka prywatności są po angielsku."}, "Français": {"welcome": "Bienvenue sur Zgraya !", "intro": "Un jeu d'entraînement qui complète le programme scolaire sans le remplacer.", "pts": ["Crée des jeux à partir de matériel d'étude : une photo, une capture d'écran, un fichier ou un texte. Franchis les niveaux et vois ta progression grandir !", "Une page de manuel, un paragraphe ou un extrait de texte devient un jeu en une minute, et le jeu aide à mémoriser.", "La progression reste uniquement sur cet appareil ou un appareil lié. Pas de publicité, nous ne demandons jamais téléphone ni e-mail, et le prénom est facultatif."], "introSrv": " Nous ne comptons que des statistiques d'utilisation anonymes, que tu peux désactiver.", "ck1a": "J'ai lu les", "ck1b": "Conditions d'utilisation", "ck1c": "et la", "ck1d": "Politique de confidentialité", "ck1e": "et j'accepte", "ck2": "J'ai 16 ans ou plus <b>ou</b> mes parents sont au courant et d'accord", "go": "Accepter et continuer", "note": "Les Conditions et la Politique sont en anglais."}, "Русский": {"welcome": "Добро пожаловать в «Зграю»!", "intro": "Это игра-тренажёр, которая дополняет учебную программу, а не заменяет её.", "pts": ["Создавай игры из учебного материала — фото, скриншота, файла или текста. Проходи уровни и получай прогресс!", "Лист из учебника, параграф или часть текста за минуту становятся игрой, которая помогает запомнить.", "Прогресс хранится только на этом или привязанном устройстве. Рекламы нет, телефон и почту мы не просим, имя — по желанию."], "introSrv": " Мы считаем только анонимную статистику использования, её можно отключить.", "ck1a": "Я ознакомлен(-а) с", "ck1b": "Условиями использования", "ck1c": "и", "ck1d": "Политикой конфиденциальности", "ck1e": "и соглашаюсь", "ck2": "Мне исполнилось 16 лет <b>или</b> мои родители знают и согласны", "go": "Соглашаюсь и продолжаю", "note": "Условия и политика показаны на английском."}};
  const T = () => L[ZG.lang] || L.en;
  const list = (items) => "<ol>" + items.filter((x) => x[2] !== "srv" || ZG.API).map(([h, b]) => `<li><b>${ZG.esc(h)}.</b> ${ZG.esc(b)}</li>`).join("") + "</ol>";

  ZG.route("legal", () => {
    ZG.setTheme(ZG.myTheme());
    const t = T(), c = ZG.consent.get();
    ZG.$("#app").innerHTML = `<div class="cr-top"><button class="btn ghost sm" id="lg-back">← ${ZG.esc(ZG.t("Назад"))}</button></div><div class="panel legal"><h2>${t.termsH}</h2><p class="mute">${t.ver} ${VERSION.split("-").reverse().join(".")}</p>${list(t.terms)}</div>
      <div class="panel legal"><h2>${t.privH}</h2><p class="mute">${t.ver} ${VERSION.split("-").reverse().join(".")}</p>${list(t.priv)}
      ${ZG.stats && ZG.API ? `<label class="ck" style="margin-top:12px"><input type="checkbox" id="lg-stats"${ZG.stats.enabled() ? " checked" : ""}${ZG.stats.browserOptOut() ? " disabled" : ""}> <span>${t.statsOpt}</span></label>${ZG.stats.browserOptOut() ? `<p class="mute small">${t.statsDnt}</p>` : ""}` : ""}
      <div class="row" style="margin-top:12px"><button class="btn ghost" id="lg-wipe">${t.wipe}</button></div><div id="lg-wipe-c"></div></div>
      <p class="mute">${c ? t.agreed + " " + new Date(c.ts).toLocaleDateString() + "." : ""}</p>`;
    ZG.$("#lg-back").onclick = () => ZG.leaveSection();
    const st = ZG.$("#lg-stats");
    if (st) st.onchange = () => ZG.stats.setEnabled(st.checked);
    ZG.$("#lg-wipe").onclick = () => {
      ZG.$("#lg-wipe-c").innerHTML = `<p>${t.wipeQ}</p><div class="row"><button class="btn alt" id="lg-y">${t.yes}</button><button class="btn ghost" id="lg-n">${t.no}</button></div>`;
      ZG.$("#lg-y").onclick = () => { try { Object.keys(localStorage).filter((k) => k.startsWith("zg2:") && k !== "zg2:nostats").forEach((k) => localStorage.removeItem(k)); } catch (e) {} ZG.sound && ZG.sound.play("data_wiped"); ZG.toast(t.wiped); setTimeout(() => (location.href = ZG.base), 800); };
      ZG.$("#lg-n").onclick = () => (ZG.$("#lg-wipe-c").innerHTML = "");
    };
  });

  /** Прийшли за посиланням «Поділитися курсом» (?ct=…): одразу кажемо, куди запросили (15.12.2026). */
  function invite() {
    try {
      const d = ZG.course && ZG.course.dir(String(ZG.params.get("ct") || "")); if (!d) return "";
      return `<p class="cs-invite">📚 ${ZG.esc(ZG.t("Тебе запросили на курс «{0}»: {1}.", ZG.t(d.name), ZG.t(d.sub)))} ${ZG.esc(ZG.t("Погодься з умовами нижче — і курс відкриється."))}</p>`;
    } catch (e) { return ""; }
  }
  /* 20.12: мова за країною IP (Cloudflare /cdn-cgi/trace на домені нашого сервера; нічого не зберігаємо).
     Лише для нового користувача, лише раз і лише поки він сам не обрав мову. */
  let geoAsked = false, langTouched = false;
  function geoLang(next) {
    if (geoAsked || !ZG.API) return; geoAsked = true;
    const P = new URLSearchParams(location.search);
    if (P.get("lang") || P.get("g") || ZG.store.get("zg2:langwant", "")) return;
    try { if (JSON.parse(localStorage.getItem("zg2:profile") || "{}").lang) return; } catch (e) { return; }
    const ac = typeof AbortController === "function" ? new AbortController() : null;
    const tm = setTimeout(() => { if (ac) ac.abort(); }, 2500);
    fetch(ZG.API + "/cdn-cgi/trace", { cache: "no-store", signal: ac ? ac.signal : undefined }).then((r) => r.text()).then((txt) => {
      clearTimeout(tm);
      const m = /(?:^|\n)loc=([A-Z]{2})/.exec(txt || ""); if (!m) return;
      const want = m[1] === "UA" ? "uk" : "en";
      const c1 = ZG.$("#cs-1"), c2 = ZG.$("#cs-2");
      if (langTouched || ZG.consent.ok() || want === ZG.lang || !ZG.$("#cs-lang") || (c1 && c1.checked) || (c2 && c2.checked)) return;
      ZG.setLang(want); renderFoot(); gate(next);
    }).catch(() => clearTimeout(tm));
  }
  function gate(next) {
    ZG.setTheme(ZG.myTheme());
    document.body.classList.add("zg-gate"); /* до згоди меню розділів сховане — у гру не можна потрапити в обхід згоди (20.12) */
    geoLang(next);
    const want = ZG.store.get("zg2:langwant", ""), gx = GATE_X[want] || null, t = gx ? Object.assign({}, T(), gx) : T();
    ZG.$("#app").innerHTML = `<div class="panel consent">
      <div class="seg" id="cs-lang" style="margin-bottom:8px">${["uk", "en"].map((l) => `<button data-l="${l}" aria-pressed="${ZG.lang === l && !gx}">${ZG.LANGS[l]}</button>`).join("")}</div>
      <label class="f" for="cs-more" style="display:block;margin-bottom:4px">${ZG.lang === "uk" ? "Інша мова (додаткова)" : "Other language (extra)"}</label>
      <select id="cs-more" style="width:100%;margin-bottom:6px"><option value="">${ZG.lang === "uk" ? "— оберіть —" : "— choose —"}</option>${["Español", "Italiano", "Nederlands", "Português", "Deutsch", "Polski", "Français", "Русский"].map((n) => `<option value="${n}"${(ZG.store.get("zg2:langwant", "") === n) ? " selected" : ""}>${n}</option>`).join("")}</select>
      <p class="mute small" id="cs-more-n" style="margin:0 0 12px">${gx ? gx.note : ""}</p>
      <div class="cs-hero"><h2>${t.welcome}</h2><p class="cs-sub">${t.intro}</p></div>
      ${invite()}
      <ul class="cs-pts">${t.pts.map((x, i) => `<li><span aria-hidden="true">${["📸", "⚡", "🔒"][i]}</span><p>${x}</p></li>`).join("")}</ul>
      <label class="ck"><input type="checkbox" id="cs-1"> <span>${t.ck1a} <a href="#legal" class="cs-l">${t.ck1b}</a> ${t.ck1c} <a href="#legal" class="cs-l">${t.ck1d}</a> ${t.ck1e}</span></label>
      <label class="ck"><input type="checkbox" id="cs-2"> <span>${t.ck2}</span></label>
      <button class="btn wide" id="cs-go" disabled>${t.go}</button></div>`;
    ZG.$$("#cs-lang [data-l]").forEach((b) => (b.onclick = () => { langTouched = true; ZG.store.set("zg2:langwant", ""); ZG.setLang(b.dataset.l); renderFoot(); gate(next); }));
    ZG.$("#cs-more").onchange = (e) => {
      langTouched = true; const v = e.target.value; ZG.store.set("zg2:langwant", v); if (v && ZG.lang === "ru") ZG.setLang("en"); renderFoot(); gate(next);
      /* мову є в автоматичному перекладі → тихо завантажуємо словник і вмикаємо його (12.12.2026) */
      const code = v && ZG.autoLangByName ? ZG.autoLangByName(v) : "";
      if (code) ZG.i18nFetch(code).then(() => { if (ZG.store.get("zg2:langwant", "") !== v) return; ZG.setLang("custom"); renderFoot(); gate(next); }).catch(() => { if (ZG.store.get("zg2:langwant", "") !== v) return; ZG.i18nFallback(code); ZG.setLang("custom"); renderFoot(); gate(next); });
    };
    const a = ZG.$("#cs-1"), b = ZG.$("#cs-2"), go = ZG.$("#cs-go");
    const upd = () => (go.disabled = !(a.checked && b.checked));
    a.onchange = upd; b.onchange = upd;
    ZG.$$(".cs-l").forEach((el) => (el.onclick = (e) => { e.preventDefault(); ZG.go("legal"); const back = document.createElement("div"); back.className = "panel"; back.innerHTML = `<button class="btn wide" id="cs-back">${t.back}</button>`; /* 20.12: з екрана згоди — без «Назад» угорі (він вів одразу в гру), повернення до згоди — внизу, після умов */ const top = ZG.$("#app .cr-top"); if (top) top.remove(); ZG.$("#app").append(back); window.scrollTo(0, 0); ZG.$("#cs-back").onclick = () => gate(next); }));
    go.onclick = () => { ZG.setLang(ZG.lang); /* мову з екрана згоди (зокрема визначену за країною) запам'ятовуємо — 20.12 */ document.body.classList.remove("zg-gate"); ZG.consent.set(true); renderFoot(); next(); };
  }
  function renderFoot() {
    let f = ZG.$(".legal-foot");
    if (!f) { f = document.createElement("footer"); f.className = "legal-foot"; document.body.appendChild(f); }
    const t = T();
    /* Умови й Тарифи є в меню; у підвалі лишилось лише звернення про помилку */
    f.innerHTML = ZG.feedback ? `<a href="#" id="lf-fb">⚑ ${ZG.esc(ZG.t("Повідомити про помилку"))}</a>` : "";
    const fb = ZG.$("#lf-fb"); if (fb) fb.onclick = (e) => { e.preventDefault(); ZG.feedback.open(); };
  }
  ZG.renderFoot = renderFoot;
  const start = ZG.start;
  ZG.start = () => {
    renderFoot();
    if (location.hash === "#legal") return ZG.go("legal");
    if (!ZG.consent.ok()) return gate(start);
    start();
  };
  window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if (h === "legal") return ZG.go("legal"); if (["pro", "teacher", "create"].includes(h) && ZG.consent.ok()) ZG.go(h); });
})();
