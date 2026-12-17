// v1.14.0 / Windows v2.6.0: ILO pay önerisi (yöntem uygunluğu kararları, 17 Aralık 2026).
// Kaynaklar: Kanawaty (ed.), Introduction to Work Study, ILO 1992; Niebel ve Freivalds (2009) Tabla 11.9 ve s. 375–376;
// Abu Bakar vd., Tablo 2, 3, 4 ve 14 (Freivalds ve Niebel 2009 ile Kanawaty 1992'den, iki sütunlu).
// C# karşılığı: Checks/V2Checks.cs › "v2.6" satırları (Shared/ek-alanlar.json › PayOnerisi, aynı sayılar).
// Yeni dışa aktarımlar core.* üzerinden çağrılır: eski kodda dosya yüklenir, testler tek tek kırmızı olur.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { newStudy, newObservation, newSettings, analyzeSteps, importPackage, exportPackage, toRecord, fromRecord, totalStandard } from "../js/core.js";
import * as core from "../js/core.js";
import { reportSheets } from "../js/report.js";
import { DICT } from "../js/i18n.js";

const enc = (s) => new TextEncoder().encode(s);
const near = (a, b, eps = 1e-9, msg = "") => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≠ ${b}`);
const demo = () => importPackage(new Uint8Array(readFileSync(new URL("../../demo/sentetik-depo-etudu.vzetud", import.meta.url))));
const sum = (s) => ({ Personal: s.Personal, Fatigue: s.Fatigue, Total: s.Total });
/** Tekrarlı depo toplama örneği: ayakta, 8 kg koli, karışık adresli çoklu sipariş (zihinsel yük: karmaşık), çok usandırıcı. */
const DEPO = { Posture: 1, Weight: 8, MentalStrain: 2, Tediousness: 2 };

test("K1: kişisel ihtiyaç %7 seçilince ayakta iş %15 (7 + 4 + 4); önce %11 öneriyordu. Normal 12,1 sn → 13,915 sn (önce 13,431)", () => {
  const s = core.suggestAllowance({ Personal: 7, Posture: 1 });
  assert.deepEqual(sum(s), { Personal: 7, Fatigue: 8, Total: 15 });
  near(12.1 * (1 + s.Total / 100), 13.915, 1e-9);
  // Birinci sütun değişmedi: 5 + 4 + 2 = 11
  assert.equal(core.suggestAllowance({ Personal: 5, Posture: 1 }).Total, 11);
  assert.equal(core.suggestAllowance({ Posture: 1 }).Total, 11, "Personal verilmezse birinci sütun");
});

test("K1: ikinci sütunun duruş satırları: oturarak 0, ayakta 4, eğilerek 4 + 3, çok zorlanarak 4 + 7 (birinci sütun 0, 2, 2 + 2, 2 + 7)", () => {
  assert.deepEqual([0, 1, 2, 3].map((Posture) => core.suggestAllowance({ Personal: 7, Posture }).Fatigue - 4), [0, 4, 7, 11]);
  assert.deepEqual([0, 1, 2, 3].map((Posture) => core.suggestAllowance({ Personal: 5, Posture }).Fatigue - 4), [0, 2, 4, 9]);
});

test("K2: zihinsel yük 0/1/4/8 ve usandırıcılık 0/2/5 (ikinci sütunda 0/1/2); tekdüzelik iki sütunda 0/1/4", () => {
  assert.deepEqual([0, 1, 2, 3].map((MentalStrain) => core.suggestAllowance({ MentalStrain }).Fatigue - 4), [0, 1, 4, 8]);
  assert.deepEqual([0, 1, 2, 3].map((MentalStrain) => core.suggestAllowance({ Personal: 7, MentalStrain }).Fatigue - 4), [0, 1, 4, 8]);
  assert.deepEqual([0, 1, 2].map((Tediousness) => core.suggestAllowance({ Tediousness }).Fatigue - 4), [0, 2, 5]);
  assert.deepEqual([0, 1, 2].map((Tediousness) => core.suggestAllowance({ Personal: 7, Tediousness }).Fatigue - 4), [0, 1, 2]);
  for (const Personal of [5, 7]) assert.deepEqual([0, 1, 2].map((Monotony) => core.suggestAllowance({ Personal, Monotony }).Fatigue - 4), [0, 1, 4]);
});

test("K2: tekrarlı depo işi (ayakta, 8 kg, karışık adres, çok usandırıcı): %23; önce zihinsel yük ve usandırıcılık yoktu, %14", () => {
  const s = core.suggestAllowance(DEPO);
  assert.deepEqual(sum(s), { Personal: 5, Fatigue: 18, Total: 23 }, "5 + 4 + ayakta 2 + 8 kg 3 + zihinsel yük 4 + usandırıcılık 5");
  const before = core.suggestAllowance({ Posture: 1, Weight: 8 });
  assert.equal(before.Total, 14, "eski soruların karşılığı");
  assert.equal(s.Total - before.Total, 9);
  // Normal 12,1 sn: 12,1 × 1,23 = 14,883 sn (önce 12,1 × 1,14 = 13,794)
  near(12.1 * 1.23, 14.883, 1e-9);
  // İkinci sütun: 7 + 4 + 4 + 3 (yük birinci sütundan) + 4 + 2 = 24
  const second = core.suggestAllowance({ ...DEPO, Personal: 7 });
  assert.deepEqual(sum(second), { Personal: 7, Fatigue: 17, Total: 24 });
  assert.equal(second.WeightFirstColumn, true, "yük payı birinci sütundan alındı ve söylenir");
  assert.equal(s.WeightFirstColumn, false);
});

test("K3: sonuç kalem kalem: kişisel, temel yorgunluk, sonra Bedensel / Ortam / Zihinsel sırasıyla; sıfır olan yazılmaz", () => {
  assert.deepEqual(core.suggestAllowance({ ...DEPO, Light: 1 }).Lines, [
    { Key: "Personal", Value: 5 }, { Key: "Basic", Value: 4 }, { Key: "Posture", Index: 1, Value: 2 },
    { Key: "Weight", Kg: 8, Value: 3 }, { Key: "Light", Index: 1, Value: 2 }, { Key: "MentalStrain", Index: 2, Value: 4 },
    { Key: "Tediousness", Index: 2, Value: 5 }
  ]);
  // Varsayılan cevap "yok": yalnız sabit paylar
  assert.deepEqual(core.suggestAllowance({ Personal: 7 }).Lines, [{ Key: "Personal", Value: 7 }, { Key: "Basic", Value: 4 }]);
  assert.deepEqual(core.ALLOWANCE_GROUPS.map(([g, keys]) => [g, keys]),
    [["Body", ["Posture", "Weight"]], ["Environment", ["Light", "Noise"]], ["Mental", ["Attention", "MentalStrain", "Monotony", "Tediousness"]]]);
});

test("K1: ikinci sütunun yük satırları 20 kg'da biter: 25 kg ikinci sütunda uyarı, birinci sütunda değil (son satır 32 kg)", () => {
  assert.equal(core.suggestAllowance({ Personal: 7, Weight: 25 }).OverWeight, true);
  assert.equal(core.suggestAllowance({ Personal: 7, Weight: 20 }).OverWeight, false);
  assert.equal(core.suggestAllowance({ Personal: 5, Weight: 25 }).OverWeight, false);
  assert.equal(core.suggestAllowance({ Personal: 5, Weight: 40 }).OverWeight, true);
  assert.equal(core.suggestAllowance({ Personal: 7, Weight: 0 }).WeightFirstColumn, false, "yük yoksa not da yok");
});

test("K4: kayıtlı etütler değişmez: demo paketi alan eklenmeden geri yazılır, standart süre 13,915 sn kalır, kalem dökümü yok", () => {
  const st = demo();
  assert.deepEqual(st.AllowanceAnswers, {});
  assert.deepEqual(core.allowanceBreakdown(st), []);
  near(totalStandard(analyzeSteps(st)).Total, 13.915, 1e-9);
  const once = exportPackage(st);
  assert.ok(!("AllowanceAnswers" in JSON.parse(once)), "alan eklenmez");
  assert.equal(exportPackage(importPackage(enc(once))), once, "aç–yaz–aç aynı baytlar");
  // v1.13'te eski öneriyle (5 + 6) yazılmış etüt: tolerans ve sonuç aynı; kayıttan da paketten de aynı açılır
  const old = demo();
  old.Settings = { ...old.Settings, Allowance: 11 }; old.AllowanceParts = { Personal: 5, Fatigue: 6 };
  const before = totalStandard(analyzeSteps(old)).Total;
  for (const back of [fromRecord(toRecord(old)), importPackage(enc(exportPackage(old)))]) {
    assert.equal(back.Settings.Allowance, 11);
    assert.deepEqual(back.AllowanceParts, { Personal: 5, Fatigue: 6 });
    near(totalStandard(analyzeSteps(back)).Total, before, 1e-12);
    assert.deepEqual(core.allowanceBreakdown(back), []);
  }
  assert.ok(!exportPackage(old).includes("AllowanceAnswers"));
});

/** "Bu oranı yaz" ile ikinci sütun ve depo cevaplarıyla öneri yazılmış etüt. */
function applied() {
  const st = demo();
  const s = core.suggestAllowance({ ...DEPO, Personal: 7 });
  st.Settings = { ...st.Settings, Allowance: s.Total };
  st.AllowanceParts = { Personal: s.Personal, Fatigue: s.Fatigue };
  st.AllowanceAnswers = core.cleanAllowanceAnswers({ ...DEPO, Personal: 7, Noise: 0 });
  return st;
}

test("K3: yazılan öneri pakette ve yerel kayıtta taşınır; Excel Özet'te her kalem ayrı satır (TR/EN)", () => {
  const st = applied();
  assert.deepEqual(st.AllowanceAnswers, { Personal: 7, Posture: 1, Weight: 8, MentalStrain: 2, Tediousness: 2 });
  const json = exportPackage(st);
  assert.ok(json.includes('"AllowanceParts":{"Personal":7,"Fatigue":17},"AllowanceAnswers":{"Personal":7,"Posture":1,"Weight":8,"MentalStrain":2,"Tediousness":2}'), json.slice(-400));
  for (const back of [importPackage(enc(json)), fromRecord(toRecord(st))]) {
    assert.deepEqual(back.AllowanceAnswers, st.AllowanceAnswers);
    assert.equal(core.allowanceBreakdown(back).length, 6);
  }
  const rows = (lang) => reportSheets(st, new Date(2026, 11, 17), lang)[0].rows.filter((r) => String(r[0]).startsWith(lang === "tr" ? "ILO önerisi" : "ILO suggestion"));
  assert.deepEqual(rows("tr"), [
    ["ILO önerisi · Kişisel ihtiyaç", 7], ["ILO önerisi · Temel yorgunluk", 4], ["ILO önerisi · İş yapılırken duruş: Ayakta", 4],
    ["ILO önerisi · Yük: 8 kg", 3], ["ILO önerisi · Zihinsel yük: Karmaşık ya da geniş dikkat", 4], ["ILO önerisi · Usandırıcılık: Çok usandırıcı", 2]
  ]);
  assert.equal(rows("en").length, 6);
  assert.deepEqual(rows("en")[5], ["ILO suggestion · Tediousness: Very tedious", 2]);
  assert.equal(rows("tr").reduce((a, r) => a + r[1], 0), 24, "kalemlerin toplamı tolerans");
});

test("K3: kalemler sonradan elle değişirse öneri dökümü düşer (Excel'de ve pakette yazılmaz); hesap yalnız kalemlerle", () => {
  const st = applied();
  st.AllowanceParts = { Personal: 7, Fatigue: 15 }; st.Settings = { ...st.Settings, Allowance: 22 };
  assert.deepEqual(core.allowanceBreakdown(st), []);
  assert.ok(!exportPackage(st).includes("AllowanceAnswers"));
  assert.equal(reportSheets(st, new Date(2026, 11, 17), "tr")[0].rows.filter((r) => String(r[0]).startsWith("ILO")).length, 0);
  // Gecikme kalemi eklemek dökümü düşürmez: kişisel ve yorgunluk hâlâ önerinin
  const delay = applied();
  delay.AllowanceParts = { ...delay.AllowanceParts, Delay: 3 }; delay.Settings = { ...delay.Settings, Allowance: 27 };
  assert.equal(core.allowanceBreakdown(delay).length, 6);
});

test("hoyrat: bozuk öneri cevapları sessizce atılır, uygulama çökmez", () => {
  const clean = core.cleanAllowanceAnswers;
  for (const bad of [null, undefined, 7, "x", [], { Personal: 6 }, { Personal: "7" }, { Personal: null }, { Posture: 1 }]) assert.deepEqual(clean(bad), {}, JSON.stringify(bad));
  assert.deepEqual(clean({ Personal: 5, Posture: 9, Noise: -1, Light: 1.5, Monotony: "2", Tediousness: true, MentalStrain: 3, Foo: 1, Weight: -4 }),
    { Personal: 5, MentalStrain: 3 });
  assert.deepEqual(clean({ Personal: 7, Weight: 1e308 }), { Personal: 7, Weight: 1000 });
  assert.deepEqual(clean({ Personal: 7, Weight: Number.NaN, Posture: 0 }), { Personal: 7 });
  // suggestAllowance da bozuk girdide sayı döndürür
  for (const odd of [{ Weight: "abc" }, { Weight: -5 }, { Weight: Infinity }, { Posture: 99, Personal: 6 }, { MentalStrain: "x" }]) {
    const s = core.suggestAllowance(odd);
    assert.ok(Number.isFinite(s.Total) && s.Total >= 9 && s.Total <= 9 + 22 + 2, JSON.stringify(odd) + " " + s.Total);
  }
  const imported = importPackage(enc(exportPackage(applied()).replace('"AllowanceAnswers":{"Personal":7', '"AllowanceAnswers":{"Personal":"7"')));
  assert.deepEqual(imported.AllowanceAnswers, {}, "metin değer okunmaz (Windows'la aynı)");
  near(totalStandard(analyzeSteps(imported)).Total, totalStandard(analyzeSteps(applied())).Total, 1e-12, "hesap etkilenmez");
});

test("K1 ve K3 metinleri: etiketlerde cinsiyet yok; her soru ve seçenek iki dilde, örnekli; 'erkek sütunu' notu kalktı", () => {
  const keys = [...Object.keys(core.ALLOWANCE_FACTORS), "Personal", "Weight"];
  for (const lang of ["tr", "en"]) {
    const d = DICT[lang];
    for (const k of keys) {
      assert.ok(d["w.al." + k] && d[`w.al.${k}.ex`], `${lang} ${k}`);
      for (let i = 0; i < (core.ALLOWANCE_FACTORS[k]?.length ?? 0); i++) assert.ok(d[`w.al.${k}.${i}`], `${lang} ${k}.${i}`);
    }
    for (const g of ["Body", "Environment", "Mental"]) assert.ok(d["w.al.g." + g], `${lang} ${g}`);
    const labels = [d["w.al.Personal"], d["w.al.Personal.5"], d["w.al.Personal.7"], d["w.al.result"], d["w.al.line.Personal"]].join(" ").toLowerCase();
    for (const word of ["erkek", "kadın", " men", "women", "male", "female", "cinsiyet", "gender"]) assert.ok(!labels.includes(word), `${lang}: ${word}`);
  }
  assert.ok(!DICT.tr["w.al.source"].includes("erkek sütunu") && !DICT.en["w.al.source"].includes("men column"));
  assert.ok(!DICT.tr["w.al.source"].includes("zihinsel yük") && !DICT.en["w.al.source"].includes("mental strain"), "artık öneride");
  assert.ok(DICT.tr["w.al.Tediousness.ex"].includes("el, kol") && DICT.en["w.al.Tediousness.ex"].includes("hand, arm"), "ILO tanımı: vücut uzvu");
  assert.ok(DICT.tr["w.al.Monotony.ex"].includes("zihinsel") && DICT.en["w.al.Monotony.ex"].includes("mental"), "ILO tanımı: zihinsel yeti");
});
