// v2.3: eşzamanlı (iç iş) adım ve pay yöntemi (inceleme C1, C2, C3, C24).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  importPackage, exportPackage, analyzeSteps, analyzeCycles, totalStandard, newStudy, newStudySettings, newSettings,
  allowanceMethod, allowanceFactor, cleanSteps, overlappingRecord, recordAt, concurrentSteps, toRecord, fromRecord,
  studyCycleSpread, copySteps
} from "../js/core.js";
import { lineBalance, standardWork, improvements, concurrentHost } from "../js/advanced.js";

const enc = (s) => new TextEncoder().encode(s);
const load = (f) => importPackage(new Uint8Array(readFileSync(new URL(`../../demo/${f}`, import.meta.url))));
const demo = () => load("sentetik-depo-etudu.vzetud");
// v1.13.4: demo paketi pay yöntemini (× (1 + p)) taşır. Alanı olmayan eski paket, demodan alan çıkarılarak denenir.
const legacyText = () => readFileSync(new URL("../../demo/sentetik-depo-etudu.vzetud", import.meta.url), "utf8").replace(',\n    "AllowanceMethod": "normal"', "");
const legacyDemo = () => importPackage(enc(legacyText()));
const near = (a, b, eps = 1e-9, msg = "") => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≠ ${b}`);
const R = (s, e, step, cycle = 1) => ({ StartMs: s, EndMs: e, Step: step, Classification: "", Excluded: false, Cycle: cycle });

test("demo: Tarama eşzamanlı (iç iş) işaretli, iki dilde de", () => {
  assert.deepEqual([...concurrentSteps(demo())], ["Tarama"]);
  assert.deepEqual([...concurrentSteps(load("synthetic-warehouse-study.vzetud"))], ["Scanning"]);
});

test("eşzamanlı adım çevrim standardına girmez, ayrı döner; adım satırı ölçülmeye devam eder", () => {
  const rows = analyzeSteps(demo());
  const tarama = rows.find((r) => r.Step === "Tarama");
  assert.equal(tarama.Concurrent, true);
  assert.equal(tarama.Count, 3);
  near(tarama.Contribution, 2 * 1.1 * 1.15, 1e-12, "Tarama katkısı yine hesaplanır");
  const t = totalStandard(rows);
  near(t.Total, 13.915, 1e-12, "toplam");
  near(t.Concurrent, 2.53, 1e-12, "eşzamanlı");
  assert.equal(t.Incomplete, false);
  assert.equal(totalStandard(rows.map((r) => ({ ...r, Concurrent: false }))).Concurrent, null, "eşzamanlı yoksa null");
});

test("demo uzlaşır: ortalama çevrim × tempo × pay = çevrim başına standart süre (C1)", () => {
  const st = demo();
  const spread = studyCycleSpread(st);
  near(spread.Mean, 11, 1e-12, "ortalama geçen süre");
  near(totalStandard(analyzeSteps(st)).Total, spread.Mean * 1.1 * 1.15, 1e-9, "demo: × (1 + p)");
  near(totalStandard(analyzeSteps(st)).Total, 13.915, 1e-9);
  const old = legacyDemo();
  near(totalStandard(analyzeSteps(old)).Total, spread.Mean * 1.1 / (1 - 0.15), 1e-9, "alanı olmayan eski paket: ÷ (1 − p)");
});

test("çevrimler: eşzamanlı süre ayrı; iş yükü − eşzamanlı = geçen süre (C3)", () => {
  for (const c of analyzeCycles(demo())) {
    assert.equal(c.Concurrent, 2);
    near(c.Workload - c.Concurrent, c.Elapsed, 1e-12, `çevrim ${c.Cycle}`);
  }
  const plain = newStudy({ Observations: [R(0, 5000, "A"), R(1000, 3000, "B")] });
  assert.equal(analyzeCycles(plain)[0].Concurrent, 0, "eşzamanlı adım yoksa 0");
});

test("pay yöntemi: × (1 + p) ve ÷ (1 − p)", () => {
  const st = newStudy({ Observations: [R(0, 10000, "A")] });
  st.Settings = { ...newSettings(), Allowance: 15, AllowanceMethod: "normal" };
  near(analyzeSteps(st)[0].Standard, 11.5, 1e-12, "normal sürenin yüzdesi");
  near(allowanceFactor(st.Settings), 1.15, 1e-12);
  st.Settings = { ...st.Settings, AllowanceMethod: "shift" };
  near(analyzeSteps(st)[0].Standard, 10 / 0.85, 1e-12, "vardiyanın yüzdesi");
  st.Settings = { ...newSettings(), Allowance: 15 };
  near(analyzeSteps(st)[0].Standard, 10 / 0.85, 1e-12, "alan yok = eski yöntem");
  st.Settings = { ...newSettings(), Allowance: 15, AllowanceMethod: "garip" };
  near(analyzeSteps(st)[0].Standard, 10 / 0.85, 1e-12, "geçersiz değer = eski yöntem");
  st.Settings = { ...newSettings(), Allowance: 0, AllowanceMethod: "normal" };
  near(analyzeSteps(st)[0].Standard, 10, 1e-12, "%0'da iki yöntem aynı");
});

test("göç: eski ve içe alınan etüt eski yöntemle kalır, yeni etüt × (1 + p) ile açılır", () => {
  assert.equal(allowanceMethod(legacyDemo().Settings), "shift", "alanı olmayan paket");
  assert.equal("AllowanceMethod" in legacyDemo().Settings, false, "alan eklenmez (paket eşdeğerliği)");
  assert.equal(allowanceMethod(demo().Settings), "normal", "v1.13.4 demo paketi × (1 + p) ile gelir (H3-1)");
  assert.equal(allowanceMethod(newStudySettings()), "normal");
  assert.equal(allowanceMethod(newStudy().Settings), "shift", "newStudy() varsayılanı eski kural (içe alma bunu kullanır)");
  // Tarayıcı deposundaki eski kayıt
  const rec = toRecord(legacyDemo());
  delete rec.Settings.AllowanceMethod;
  assert.equal(allowanceMethod(fromRecord(rec).Settings), "shift");
  rec.Settings.AllowanceMethod = "normal";
  assert.equal(allowanceMethod(fromRecord(rec).Settings), "normal");
  rec.Settings.AllowanceMethod = 7;
  assert.equal("AllowanceMethod" in fromRecord(rec).Settings, false, "bozuk değer atılır");
});

test("paket: pay yöntemi yalnız seçilmişse yazılır, geri okunur; bozuksa paket yine açılır", () => {
  const st = legacyDemo();
  assert.equal(exportPackage(st).includes("AllowanceMethod"), false, "eski etüt paketi değişmez");
  st.Settings = { ...st.Settings, AllowanceMethod: "normal" };
  const text = exportPackage(st);
  assert.ok(text.includes('"Stable":false,"AllowanceMethod":"normal"}'), "Settings içinde, Stable'dan sonra");
  assert.equal(importPackage(enc(text)).Settings.AllowanceMethod, "normal");
  for (const bad of ['"AllowanceMethod":5', '"AllowanceMethod":"yuzde"', '"AllowanceMethod":null']) {
    const s = importPackage(enc(text.replace('"AllowanceMethod":"normal"', bad)));
    assert.equal(allowanceMethod(s.Settings), "shift", bad);
  }
});

test("adım listesi: Concurrent yalnız true ise tutulur, başka etütten alınır, pakette taşınır", () => {
  assert.deepEqual(cleanSteps([{ Name: "A", Concurrent: true }, { Name: "B", Concurrent: "evet" }, { Name: "C", Concurrent: false }]),
    [{ Name: "A", Classification: "", Concurrent: true }, { Name: "B", Classification: "" }, { Name: "C", Classification: "" }]);
  assert.equal(copySteps(demo()).find((x) => x.Name === "Tarama").Concurrent, true);
  const back = importPackage(enc(exportPackage(demo())));
  assert.equal(back.Steps.find((x) => x.Name === "Tarama").Concurrent, true);
});

test("üst üste uyarısı: eşzamanlı adımın kayıtları engel sayılmaz", () => {
  const obs = [R(2000, 7000, "Toplama"), R(5000, 7000, "Tarama")];
  assert.equal(overlappingRecord(obs, 5500, 6500).Step, "Toplama", "eşzamanlı olmayan kayıt yine uyarır");
  assert.equal(overlappingRecord(obs, 7000, 9000, new Set(["Tarama"])), null, "uç uca değme çakışma değil");
  assert.equal(overlappingRecord([R(5000, 7000, "Tarama")], 6000, 8000, new Set(["Tarama"])), null, "eşzamanlı kayıt atlanır");
  assert.equal(recordAt(obs, 6000, new Set(["Toplama", "Tarama"])), null);
  assert.equal(recordAt(obs, 6000).Step, "Toplama");
});

test("hat dengeleme ve iyileştirme: eşzamanlı adım yüke ve paya girmez", () => {
  const st = demo();
  st.Steps = st.Steps.map((x) => ({ ...x, Station: x.Name === "Paketleme" || x.Name === "Seyrek kontrol" ? "2" : "1", ...(x.Name === "Tarama" ? { Waste: "Overprocessing" } : {}) }));
  const b = lineBalance(st);
  assert.deepEqual(b.Stations.map((s) => s.Steps.map((x) => x.Step)), [["Hazırlık", "Toplama"], ["Paketleme", "Seyrek kontrol"]]);
  near(b.Total, 13.915, 1e-12);
  const tarama = improvements(st).find((x) => x.Step === "Tarama");
  assert.equal(tarama.Share, null);
});

test("standart iş: eşzamanlı adım ev sahibi adımın içinde, operatör süresine eklenmez (C2)", () => {
  const st = demo();
  const host = concurrentHost(st, "Tarama");
  assert.equal(host.Host, "Toplama");
  near(host.Offset, (3 / 5 + 4 / 6 + 3 / 5) / 3, 1e-12, "Toplama kaydı içindeki ortalama göreli başlangıç");
  const w = standardWork(st);
  const by = new Map(w.Rows.map((r) => [r.Step, r]));
  near(w.Operator, 13.915, 1e-9, "operatör süresi");
  near(w.Total, w.Operator, 1e-9, "çevrim = operatör (eşzamanlı iş içeride kalır)");
  assert.equal(by.get("Tarama").Concurrent, true);
  assert.ok(by.get("Tarama").Start > by.get("Toplama").Start && by.get("Tarama").End <= by.get("Toplama").End + 1e-9, "Toplama çubuğunun içinde");
  near(by.get("Paketleme").Start, by.get("Toplama").End, 1e-12, "Paketleme Toplama'dan hemen sonra");
  assert.equal(concurrentHost(newStudy({ Steps: [{ Name: "X", Classification: "", Concurrent: true }], Observations: [R(0, 1000, "X")] }), "X"), null, "ev sahibi yoksa null");
});
