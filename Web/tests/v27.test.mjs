// v1.13.4 / Windows v2.5.3: yöntem uygunluğu denetimi (H grubu, 17 Aralık 2026). Her test rapordaki sayılı örnektir.
// C# karşılığı: Checks/V2Checks.cs › "v2.5.3" satırları (Shared/ek-alanlar.json › Yontem, aynı sayılar).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  newStudy, newObservation, newSettings, newStudySettings, analyzeSteps, importPackage, exportPackage, toRecord, fromRecord,
  classShares, roundShares, settingsFieldError, totalStandard, inProcessOrder
} from "../js/core.js";
import * as core from "../js/core.js";
import * as adv from "../js/advanced.js";
import { reportSheets } from "../js/report.js";
import { result, DICT } from "../js/i18n.js";

const R = (start, end, Step, Cycle = 1, extra = {}) => newObservation({ StartMs: start, EndMs: end, Step, Cycle, ...extra });
const enc = (s) => new TextEncoder().encode(s);
const pack = (st) => importPackage(enc(exportPackage(st)));
const near = (a, b, eps = 1e-9, msg = "") => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≠ ${b}`);
const demo = () => importPackage(new Uint8Array(readFileSync(new URL("../../demo/sentetik-depo-etudu.vzetud", import.meta.url))));

/** H5-2 örneği: bir adımın süreleri 10, 10, 12, 12, 12, 13 sn. */
function repeatedStudy(rule) {
  let at = 0;
  const obs = [10, 10, 12, 12, 12, 13].map((s, i) => { const o = R(at, at + s * 1000, "A", i + 1); at += s * 1000; return o; });
  return newStudy({ Name: "T", Code: "H5-2", Observations: obs, Settings: { ...newSettings(), RepeatedLow: true, ...(rule ? { RepeatedRule: rule } : {}) } });
}

test("H5-2: en düşük tekrar eden süre en az iki kez görülen en kısa gruptur (10, 10, 12, 12, 12, 13 → 10 sn)", () => {
  const row = analyzeSteps(repeatedStudy("lowest"))[0];
  assert.equal(row.Base, 10, "Rother ve Harris: en az iki kez çıkan en düşük süre");
  assert.equal(row.Method, "En düşük tekrar eden süre");
  assert.equal(result(row.Method, "en"), "Lowest repeatable time");
  // Paket ve yerel kayıt kuralı taşır; Settings içinde, son alan
  const st = repeatedStudy("lowest");
  assert.ok(exportPackage(st).includes('"Stable":false,"RepeatedRule":"lowest"}'));
  assert.equal(pack(st).Settings.RepeatedRule, "lowest");
  assert.equal(fromRecord(toRecord(st)).Settings.RepeatedRule, "lowest");
});

test("H5-2: alanı olmayan (v1.13.3 ve önceki) etüt eski kuralla açılır, sonucu sessizce değişmez; adı dürüst", () => {
  const row = analyzeSteps(repeatedStudy(null))[0];
  assert.equal(row.Base, 12, "en kalabalık grup (mod)");
  assert.equal(row.Method, "Tekrarlanan düşük süre", "eşdeğerlik dosyasındaki anahtar aynı");
  assert.equal(result(row.Method, "tr"), "En sık görülen süre (mod)", "ekranda Toyota tanımıyla karışmaz");
  assert.ok(!exportPackage(repeatedStudy(null)).includes("RepeatedRule"), "eski etüdün paketi değişmez");
  for (const bad of ['"RepeatedRule":"mode"', '"RepeatedRule":5', '"RepeatedRule":null']) {
    const text = exportPackage(repeatedStudy("lowest")).replace('"RepeatedRule":"lowest"', bad);
    assert.equal(analyzeSteps(importPackage(enc(text)))[0].Base, 12, bad);
  }
});

/** H1-1 örneği: Yükle 10 sn (el), Pres 40 sn (makine), Boşalt 10 sn (el); tolerans %15 × (1 + p), istasyon 1, takt 30 sn, 10 çevrim. */
function pressStudy() {
  const obs = [];
  for (let c = 1; c <= 10; c++) {
    const b = (c - 1) * 60000;
    obs.push(R(b, b + 10000, "Yükle", c), R(b + 10000, b + 50000, "Pres", c), R(b + 50000, b + 60000, "Boşalt", c));
  }
  return newStudy({ Name: "P", Code: "H1-1", Observations: obs, Takt: 30, Settings: { ...newStudySettings(), Allowance: 15 },
    Steps: [{ Name: "Yükle", Classification: "VA", Station: "1" }, { Name: "Pres", Classification: "VA", Type: "Machine", Station: "1" }, { Name: "Boşalt", Classification: "SVA", Station: "1" }] });
}

test("H1-1: gereken operatör ve istasyon yalnız operatör işiyle (Rother ve Harris); makine taktla ayrıca karşılaştırılır", () => {
  const st = pressStudy();
  const b = adv.lineBalance(st);
  near(b.Total, 23, 1e-9, "operatör işi 11,5 + 11,5");
  near(b.MachineTotal, 40);
  assert.equal(b.MinOperators, 1, "23 sn < takt 30: tek operatör yeter (eski: 3)");
  assert.deepEqual(b.OverTakt, [], "operatör yükü taktı aşmıyor");
  assert.deepEqual(b.MachineOverTakt, ["Pres"], "Pres 40 sn > 30: makine kapasitesi sorunu, ayrı söylenir");
  near(b.Stations[0].Load, 23); near(b.Stations[0].MachineLoad, 40);
  assert.equal(b.Stations[0].Steps.find((x) => x.Step === "Pres").Machine, true);
  near(adv.standardWork(st).Operator, b.Total, 1e-9, "standart iş tablosundaki operatör süresiyle aynı");
  const tc = adv.taktCheck(st, inProcessOrder(st, analyzeSteps(st)));
  near(tc.Operator, 23); near(tc.Operators, 23 / 30); near(tc.Load, 23 / 30 * 100);
  assert.deepEqual(tc.MachineOver, ["Pres"]);
  near(totalStandard(analyzeSteps(st)).Total, 63, 1e-9, "11,5 + 40 + 11,5: dinlenme payı makineye eklenmez");
  // Otomatik dengeleme makine süresiyle istasyon doldurmaz
  assert.deepEqual([...adv.autoBalance(st, 30).values()], ["1", "1", "1"]);
});

test("H1-1: Excel özeti gereken operatörü operatör işinden yazar, taktı aşan makine ayrı satır; dengeleme sayfasında makine işaretli", () => {
  const st = pressStudy();
  st.Basis = "confirmed";
  const sheets = reportSheets(st, new Date(2026, 11, 17), "tr");
  const sum = new Map(sheets[0].rows.filter((r) => r.length === 2).map((r) => [r[0], r[1]]));
  near(sum.get("Gereken operatör (operatör işi ÷ takt; makine süresi hariç)"), 23 / 30);
  assert.equal(sum.get("Taktı aşan makine adımı"), "Pres");
  near(sum.get("En az istasyon (takt)").int, 1);
  const balance = sheets.find((x) => x.name === "Hat dengeleme" || x.rows[0][0] === "İstasyon");
  assert.ok(balance.rows.some((r) => r[1] === "Pres (makine, operatör yüküne girmez)"));
});

test("H5-3: demo sınıf payları eşzamanlı Taramayı iki kez saymaz: VA 71 · SVA 23 · NVA 6 (eski: 61 · 34 · 5)", () => {
  const s = classShares(demo());
  assert.equal(s.AllMs, 35000, "çevrimlerin geçen süresi 33 sn + kayıp bekleme 2 sn");
  assert.equal(s.ConcurrentMs, 6000, "Tarama 3 × 2 sn, Toplama'nın içinde");
  near(s.ByClass.VA / s.AllMs * 100, 71.42857142857143); near(s.ByClass.SVA / s.AllMs * 100, 22.857142857142858); near(s.ByClass.NVA / s.AllMs * 100, 5.714285714285714);
  assert.deepEqual(roundShares([s.ByClass.VA, s.ByClass.SVA, s.ByClass.NVA].map((v) => v / s.AllMs * 100)), [71, 23, 6]);
  // Ev sahibinin dışına taşan kısım kendi sınıfında sayılır.
  const st = newStudy({ Steps: [{ Name: "H", Classification: "VA" }, { Name: "C", Classification: "SVA", Concurrent: true }],
    Observations: [R(0, 4000, "H", 1, { Classification: "VA" }), R(3000, 6000, "C", 1, { Classification: "SVA" })] });
  assert.deepEqual(classShares(st), { ByClass: { VA: 4000, SVA: 2000, NVA: 0, "": 0 }, AllMs: 6000, ConcurrentMs: 1000 });
});

test("H3-1: demo × (1 + p) ile gelir; ILO önerisi %11 normal sürenin yüzdesi: 12,1 × 1,11 = 13,431 sn (÷ 0,89 ile 13,596 değil)", () => {
  const st = demo();
  assert.equal(core.allowanceMethod(st.Settings), "normal");
  near(totalStandard(analyzeSteps(st)).Total, 11 * 1.1 * 1.15, 1e-9);
  const ilo = core.suggestAllowance({ Posture: 1 });
  assert.equal(ilo.Total, 11);
  st.Settings = { ...st.Settings, Allowance: ilo.Total };
  near(totalStandard(analyzeSteps(st)).Total, 13.431, 1e-9);
  // Eski etüt (alan yok) eski kuralla kalır: sonuç sessizce değişmez.
  const old = importPackage(enc(exportPackage(st).replace(',"AllowanceMethod":"normal"', "")));
  near(totalStandard(analyzeSteps(old)).Total, 12.1 / 0.89, 1e-9);
});

test("H2-3: tempo 50–150 dışına uyarı verir ama engellenmez; genel tempo 300'ü aşınca ayrıca uyarır (Niebel ve Freivalds)", () => {
  const st = demo();
  assert.equal(core.paceWarnings(st).Any, false, "demo %110");
  for (const pace of [20, 300]) {
    st.Settings = { ...st.Settings, Pace: pace };
    assert.equal(settingsFieldError(st.Settings), null, `${pace} kabul edilir`);
    assert.equal(core.paceWarnings(st).General, pace);
  }
  // Karar 19 Aralık 2026: %10–%300 dışı reddedilir (kararlar.test.mjs); 1000 artık kabul edilmez.
  st.Settings = { ...st.Settings, Pace: 1000 };
  assert.equal(settingsFieldError(st.Settings)?.field, "Pace", "1000 reddedilir");
  assert.equal(core.paceWarnings(st).OverMax, true, "1000 > 300");
  st.Settings = { ...st.Settings, Pace: 150 };
  assert.equal(core.paceWarnings(st).General, null, "sınır dahil");
  st.StepPace = new Map([["Toplama", 40], ["Paketleme", 120]]);
  st.Observations[1] = { ...st.Observations[1], Rating: 200 };
  const w = core.paceWarnings(st);
  assert.deepEqual(w.Steps, [{ Step: "Toplama", Pace: 40 }]);
  assert.equal(w.Records, 1);
});

test("H2-2: tekrar eden süre seçiliyse yeterlilik 'ortalamaya göre' yazar (Excel iki sayfada)", () => {
  for (const rule of ["lowest", null]) {
    const sheets = reportSheets(repeatedStudy(rule), new Date(2026, 11, 17), "tr");
    assert.equal(sheets[2].rows[1][10], "Yetersiz (ortalamaya göre)", String(rule));
    assert.ok(sheets[0].rows.some((r) => r[0] === "A" && r.includes("Yetersiz (ortalamaya göre)")), "özet sayfası");
  }
  const mean = repeatedStudy(null);
  mean.Settings.RepeatedLow = false;
  assert.equal(reportSheets(mean, new Date(2026, 11, 17), "tr")[2].rows[1][10], "Yetersiz");
  assert.equal(reportSheets(repeatedStudy("lowest"), new Date(2026, 11, 17), "en")[2].rows[1][10], "Insufficient (for the mean)");
});

test("H4-1 ve H5-1: ILO önerisinin kaynak notu tabanı ve sayfayı söyler; oranı program koymaz (v1.14'te iki soru eklendi: v28.test.mjs)", () => {
  const tr = DICT.tr["w.al.source"], en = DICT.en["w.al.source"];
  for (const word of ["s. 456", "× (1 + p)"]) assert.ok(tr.includes(word), word);
  for (const word of ["p. 456", "× (1 + p)"]) assert.ok(en.includes(word), word);
  assert.ok(DICT.tr["w.al.Personal.ex"].includes("%5") && DICT.tr["w.al.Personal.ex"].includes("siz yazın") && !DICT.tr["w.al.Personal.7"]);
  // v1.14.1: zihinsel yük ve usandırıcılık soru değil; kutunun altında kısa not
  assert.ok(DICT.tr["w.al.noMental"].includes("usandırıcılık") && DICT.en["w.al.noMental"].includes("tediousness"));
});
