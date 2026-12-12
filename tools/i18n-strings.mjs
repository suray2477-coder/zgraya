/* Збирає всі українські рядки інтерфейсу (ключі перекладу) у i18n/strings.json.
   Запуск після зміни js/i18n.js:  node tools/i18n-strings.mjs
   Сервер zgraya-api перекладає лише рядки з цього файлу (захист від стороннього тексту).
   Версія v = ZG.i18nHash(рядки) — той самий FNV-1a, що в js/core.js і на сервері. */
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export function i18nHash(list) {
  let h = 0x811c9dc5;
  const s = list.join("\n");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0") + "-" + list.length;
}
export function collectStrings() {
  const ZG = { I18N: { en: {}, ru: {} }, PLANS: {}, t: (s) => s, setLang() {} };
  const window = { ZG };
  vm.runInNewContext(fs.readFileSync(path.join(root, "js/i18n.js"), "utf8"), { window, JSON, Array, Object });
  const set = new Set();
  (Array.isArray(window.ZG_STRINGS) ? window.ZG_STRINGS : []).forEach((k) => typeof k === "string" && k && set.add(k));
  Object.keys(ZG.I18N.en).forEach((k) => k && set.add(k));
  return Array.from(set).sort();
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const s = collectStrings();
  fs.mkdirSync(path.join(root, "i18n"), { recursive: true });
  fs.writeFileSync(path.join(root, "i18n/strings.json"), JSON.stringify({ v: i18nHash(s), s }) + "\n");
  console.log("i18n/strings.json:", s.length, "рядків,", s.join("").length, "символів, v =", i18nHash(s));
}
