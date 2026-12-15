// İnceleme kalan maddeleri (Aralık 2026, doğrulanmış bulgular C19, C33, C34, C36, C47, C48, C50, C51).
// C# tarafı aynı kuralları Checks/V2Checks.cs › Remaining ile, arayüz Desktop/SelfTest.cs ile denetler.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  newStudy, newObservation, importPackage, exportPackage, toRecord, fromRecord, outOfScope, stepOutOfScopeSeconds,
  relinkVideoName, cleanOriginalVideoName, videoLabel, INFO_FIELDS
} from "../js/core.js";
import { improvements } from "../js/advanced.js";
import { reportSheets } from "../js/report.js";
import { DICT } from "../js/i18n.js";

const root = new URL("../../", import.meta.url);
const load = (f) => importPackage(new Uint8Array(readFileSync(new URL(`demo/${f}`, root))));
const demo = () => load("sentetik-depo-etudu.vzetud");
const enc = (text) => new TextEncoder().encode(text);
const R = (start, end, Step, Cycle = 1, extra = {}) => newObservation({ StartMs: start, EndMs: end, Step, Cycle, ...extra });

// ---------------------------------------------------------------- C19 kapsam dışı süre

test("C19: kapsam dışı süre, adımları ve ölçülen toplam (demoda Bekleme 2 sn)", () => {
  const o = outOfScope(demo());
  assert.equal(o.Ms, 2000);
  assert.deepEqual(o.Steps, ["Bekleme"]);
  const all = demo().Observations.reduce((s, x) => s + (x.EndMs - x.StartMs), 0);
  assert.equal(o.AllMs, all, "ölçülen toplam kapsam dışını da içerir");
  assert.equal(stepOutOfScopeSeconds(demo(), "Bekleme"), 2);
  assert.equal(stepOutOfScopeSeconds(demo(), "Toplama"), null);
  assert.deepEqual(outOfScope(newStudy()), { Ms: 0, AllMs: 0, Steps: [] });
});

test("C19: kapsam dışı NVA adımının iyileştirme satırı boş kalmaz", () => {
  const bekleme = improvements(demo()).find((x) => x.Step === "Bekleme");
  assert.equal(bekleme.Contribution, null);
  assert.equal(bekleme.Share, null);
  assert.equal(bekleme.OutOfScope, 2);
  const st = newStudy({ Steps: [{ Name: "A", Classification: "NVA" }], Observations: [R(0, 1000, "A")] });
  assert.equal(improvements(st)[0].OutOfScope, null, "kapsam içindeki adımda kapsam dışı süre yok");
});

test("C19: Excel özetinde kapsam dışı süre ayrı satırda, iyileştirme sayfasında sütun", () => {
  const st = demo();
  st.Modules = ["Ideas"];
  const [summary, ...rest] = reportSheets(st, new Date(2026, 11, 14), "tr");
  const sum = new Map(summary.rows.filter((r) => r.length === 2).map((r) => [r[0], r[1]]));
  assert.equal(sum.get(DICT.tr["x.o.outOfScope"]), 2);
  assert.ok(Math.abs(sum.get(DICT.tr["x.o.outOfScopeShare"]) - (2000 / outOfScope(st).AllMs) * 100) < 1e-9);
  const ideas = rest.find((s) => s.name === DICT.tr["x.sheet.ideas"]);
  assert.deepEqual(ideas.rows[0], DICT.tr["x.ideas"].split("|"));
  assert.equal(ideas.rows.find((r) => r[0] === "Bekleme")[6], 2);
  const none = newStudy({ Name: "E", Code: "K", Observations: [R(0, 1000, "A")] });
  assert.ok(!reportSheets(none, new Date(), "tr")[0].rows.some((r) => r[0] === DICT.tr["x.o.outOfScope"]), "kapsam dışı yoksa satır yok");
});

// ---------------------------------------------------------------- C51 ilk video adı

test("C51: farklı adlı video bağlanınca ilk ad saklanır, ikinci değişimde de kalır, ilk ada dönülünce silinir", () => {
  const st = newStudy({ Name: "E", Code: "K", ExpectedVideoName: "test.mp4", Observations: [R(0, 1000, "A")] });
  relinkVideoName(st, "test.webm");
  assert.equal(videoLabel(st), "test.webm");
  assert.equal(st.OriginalVideoName, "test.mp4");
  relinkVideoName(st, "ucuncu.mp4");
  assert.equal(st.OriginalVideoName, "test.mp4");
  relinkVideoName(st, "test.mp4");
  assert.equal(st.OriginalVideoName, "", "ilk ada dönülünce ilk ad tutulmaz");
  const same = newStudy({ ExpectedVideoName: "a.mp4" });
  relinkVideoName(same, "a.mp4");
  assert.equal(same.OriginalVideoName, "", "aynı adla yeniden bağlamak iz bırakmaz");
});

test("C51: ilk ad pakette ve yerel kayıtta taşınır; bozuk değer yok sayılır", () => {
  const st = newStudy({ Name: "E", Code: "K", ExpectedVideoName: "test.mp4", Observations: [R(0, 1000, "A")] });
  relinkVideoName(st, "test.webm");
  const json = exportPackage(st);
  assert.equal(JSON.parse(json).OriginalVideoName, "test.mp4");
  const back = importPackage(enc(json));
  assert.equal(back.ExpectedVideoName, "test.webm");
  assert.equal(back.OriginalVideoName, "test.mp4");
  assert.equal(fromRecord(toRecord(back)).OriginalVideoName, "test.mp4");
  for (const bad of ['5', '"   "', '"test.webm"', '["x"]'])
    assert.equal(importPackage(enc(json.replace('"OriginalVideoName":"test.mp4"', `"OriginalVideoName":${bad}`))).OriginalVideoName, "", bad);
  assert.equal(JSON.parse(exportPackage(newStudy({ Name: "E", Code: "K", ExpectedVideoName: "a.mp4" }))).OriginalVideoName, undefined, "yoksa yazılmaz");
  assert.equal(cleanOriginalVideoName("C:\\v\\x.mp4", "y.mp4"), "x.mp4", "yalnız dosya adı");
});

test("C51: Excel Ayarlar sayfasında ilk video dosyası", () => {
  const st = newStudy({ Name: "E", Code: "K", ExpectedVideoName: "test.mp4", Observations: [R(0, 1000, "A")] });
  relinkVideoName(st, "test.webm");
  const settings = reportSheets(st, new Date(), "tr").find((s) => s.name === DICT.tr["x.sheet.settings"]);
  assert.deepEqual(settings.rows.find((r) => r[0] === DICT.tr["x.s.originalVideo"]), [DICT.tr["x.s.originalVideo"], "test.mp4"]);
});

// ---------------------------------------------------------------- C47, C48 demo içeriği

test("C47/C48: iki dildeki demoda her adımın bitiş anı ve etüt bilgileri dolu", () => {
  for (const f of ["sentetik-depo-etudu.vzetud", "synthetic-warehouse-study.vzetud"]) {
    const st = load(f);
    assert.equal(st.Steps.length, 6, f);
    for (const s of st.Steps) assert.ok(s.Note && s.Note.length > 5, `${f}: ${s.Name} bitiş anı boş`);
    for (const k of INFO_FIELDS) assert.ok(st.Info[k], `${f}: ${k} boş`);
    assert.match(st.Info.Date, /^\d{4}-\d{2}-\d{2}$/, "tarih alanı date girişine uygun");
  }
});

// ---------------------------------------------------------------- C50 demo videosu

test("C50: demo videosunun başlığı üretici betikteki güncel başlıkla aynı (betik değişince video yeniden üretilir)", () => {
  const script = readFileSync(new URL("Tools/DemoVideo/demo_video.py", root), "utf8");
  const headers = Object.fromEntries([...script.matchAll(/"(tr|en)": \{"header": "([^"]+)"/g)].map((m) => [m[1], m[2]]));
  assert.equal(headers.en, "VIDEO WORK STUDY / SYNTHETIC WAREHOUSE DEMO");
  assert.equal(headers.tr, "VİDEO İŞ ETÜDÜ / SENTETİK DEPO DEMOSU");
  assert.match(headers.tr, new RegExp(DICT.tr["app.title"].toLocaleUpperCase("tr")), "videodaki ad uygulamanın adıyla aynı");
  for (const [lang, f] of [["tr", "sentetik-depo-etudu.mp4"], ["en", "synthetic-warehouse-study.mp4"]]) {
    const bytes = readFileSync(new URL(`demo/${f}`, root));
    assert.ok(bytes.includes(Buffer.from(headers[lang], "utf8")), `${f}: başlık betikteki başlık değil; python Tools/DemoVideo/demo_video.py ile yeniden üretin`);
  }
});

// ---------------------------------------------------------------- C33, C34, C36 Türkçe metinler

const trValues = () => Object.entries(DICT.tr);

test("C33: Türkçe arayüzde etüt için tek terim (\"çalışma\" yok)", () => {
  const bad = trValues().filter(([, v]) => /(?<!\p{L})çalışma(lar|lar[ıi]|y[ıi]|n[ıi]n)?(?!\p{L})/iu.test(v.replace(/çalışma kitabı|çalışma zamanı/giu, "")));
  assert.deepEqual(bad.map(([k]) => k), []);
  assert.equal(DICT.tr["tab.0"], "1 Etütler");
});

test("C34: Türkçe arayüz tek hitap biçimi kullanır (siz)", () => {
  // \b Türkçe harfleri tanımaz; kelime sınırı harf olmayan karakterle aranır.
  const informal = /(?<!\p{L})(Kendin|Videonu|bilgisayarından|etüdün ya da|yedeğin mi|Kaldığın|seçebilirsin|yapabilirsin|istersen)(?!\p{L})|(?<!\p{L})(gör|seç|yaz|bas|gir|indir|onayla|ölç|aç)\.(\s|$)/u;
  const bad = trValues().filter(([, v]) => informal.test(v.replace(/<[^>]+>/g, "")));
  assert.deepEqual(bad.map(([k, v]) => `${k}: ${v}`), []);
  const html = readFileSync(new URL("Web/index.html", root), "utf8");
  assert.doesNotMatch(html, /Kendin ölç|Videonu seç|Kaldığın etüde/);
});

test("C36: sekme adı hiçbir demo adımının adıyla aynı değil", () => {
  const tabs = [0, 1, 2, 3, 4].map((i) => DICT.tr[`tab.${i}`].replace(/^\d+\s+/, ""));
  for (const f of ["sentetik-depo-etudu.vzetud", "synthetic-warehouse-study.vzetud"])
    for (const s of load(f).Steps) assert.ok(!tabs.includes(s.Name), `${s.Name} hem sekme hem adım adı`);
  assert.equal(DICT.tr["tab.1"], "2 Tanım");
  assert.ok(!trValues().some(([, v]) => /Hazırlık sekme|Hazırlık’ta|Hazırlıkta/.test(v)), "eski sekme adı metinlerde kaldı");
});
