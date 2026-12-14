// Aralık 2026 kullanıcı gözüyle inceleme düzeltmeleri (doğrulanmış bulgular C4, C5, C7, C8, C9, C13, C20–C22, C30, C31; C11 onay).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  newStudy, newObservation, importPackage, analyzeSteps, analyzeCycles, inProcessOrder, cycleSpread, incompleteCycles, studyCycleSpread,
  sufficiencyCounts, recordAt, overlappingRecord, editableCycleMax, freeCode, settingsFieldError, newSettings, validateSettings,
  parseTime, compareStudies, ValidationError, approvalIssues, approverName
} from "../js/core.js";
import { reportSheets } from "../js/report.js";
import { DICT } from "../js/i18n.js";

const R = (start, end, Step, Cycle = 1, extra = {}) => newObservation({ StartMs: start, EndMs: end, Step, Cycle, ...extra });
const demo = () => importPackage(new Uint8Array(readFileSync(new URL("../../demo/sentetik-depo-etudu.vzetud", import.meta.url))));

/** İncelemedeki örnek (C5): 4 adımlık iş, 3 tam çevrim ve 4. çevrimin yalnız ilk adımı. */
function partialStudy() {
  const marks = [0, 1500, 4700, 5500, 7500, 9200, 12200, 13100, 15300, 16700, 20300, 21000, 23100];
  const steps = ["Pick pallet", "Wrap", "Label", "Move to dock"];
  const obs = [];
  for (let i = 0; i < 12; i++) obs.push(R(marks[i], marks[i + 1], steps[i % 4], Math.floor(i / 4) + 1));
  obs.push(R(24000, 25500, "Pick pallet", 4));
  return newStudy({ Name: "Pallet wrap", Code: "PW-03", Observations: obs });
}

test("C5: yarım kalan son çevrim ortalamaya ve değişkenliğe girmez, ⚠ işaretlenmez", () => {
  const st = partialStudy();
  assert.deepEqual(incompleteCycles(st), [4]);
  const s = studyCycleSpread(st);
  assert.equal(s.Count, 3, "tam çevrim sayısı");
  assert.ok(Math.abs(s.Mean - 7.7) < 1e-9, String(s.Mean));
  const last = s.Rows.find((r) => r.Cycle === 4);
  assert.equal(last.Incomplete, true);
  assert.equal(last.Outlier, false);
  assert.equal(last.DiffPercent, null);
  assert.equal(s.Rows.filter((r) => r.Outlier).length, 0, "tam çevrimler birbirine yakın: hiçbiri sapan değil");
  // Eski davranış (yarım çevrim dahil) karşılaştırma için: 4 çevrim, ortalama 6,15, hepsi sapan.
  const old = cycleSpread(analyzeCycles(st));
  assert.ok(Math.abs(old.Mean - 6.15) < 1e-9);
});

test("C5: tam son çevrim, seyrek adım ve tek çevrim yarım sayılmaz", () => {
  const st = partialStudy();
  st.Observations = st.Observations.filter((o) => o.Cycle < 4);
  assert.deepEqual(incompleteCycles(st), [], "son çevrim tam");
  // Seyrek adım (her 3 çevrimde bir) son çevrimde yoksa çevrim yarım değildir.
  const sparse = partialStudy();
  sparse.Observations = sparse.Observations.filter((o) => o.Cycle < 4);
  for (const c of [1, 2]) sparse.Observations.push(R(30000 + c * 1000, 30500 + c * 1000, "Check", c));
  sparse.Frequency = new Map([["Check", 3]]);
  assert.deepEqual(incompleteCycles(sparse), []);
  sparse.Frequency = new Map();
  assert.deepEqual(incompleteCycles(sparse), [3], "sıklığı girilmemiş adım her çevrimde sayılır");
  sparse.Observations = sparse.Observations.filter((o) => !(o.Step === "Check" && o.Cycle === 2));
  assert.deepEqual(incompleteCycles(sparse), [], "önceki çevrimlerin hepsinde olmayan adım zorunlu sayılmaz");
  assert.deepEqual(incompleteCycles(newStudy({ Observations: [R(0, 1000, "A", 1)] })), [], "tek çevrim");
  // Kapsam dışı kayıt adımı tamamlamaz.
  const ex = partialStudy();
  ex.Observations.push(R(25500, 26000, "Wrap", 4, { Excluded: true }));
  assert.deepEqual(incompleteCycles(ex), [4]);
});

test("C5: demo etüdünde (3 tam çevrim, seyrek periyodik kontrol) yarım çevrim yok; sonuçlar değişmez", () => {
  const st = demo();
  assert.deepEqual(incompleteCycles(st), []);
  const s = studyCycleSpread(st), old = cycleSpread(analyzeCycles(st));
  assert.equal(s.Mean, old.Mean); assert.equal(s.Variation, old.Variation); assert.equal(s.Count, 3);
});

test("C5: Excel özetinde çevrim sayısı tam çevrimlerdir; çevrim sayfası bütün çevrimleri listeler", () => {
  const sheets = reportSheets(partialStudy(), new Date(2026, 11, 14), "en");
  const summary = sheets[0].rows;
  assert.deepEqual(summary.find((r) => r[0] === DICT.en["x.o.cycles"])[1], { int: 3 });
  assert.equal(sheets.find((s) => s.name === DICT.en["x.sheet.cycles"]).rows.length, 1 + 4);
});

test("C4: liste, Analiz ve Excel aynı yeterlilik sayımını kullanır (yetersiz ve hesaplanamayan ayrı)", () => {
  const st = demo();
  const counts = sufficiencyCounts(analyzeSteps(st));
  assert.deepEqual(counts, { Insufficient: 1, NotComputable: 1 });
  const summary = reportSheets(st, new Date(2026, 11, 14), "tr")[0].rows;
  assert.deepEqual(summary.find((r) => r[0] === DICT.tr["x.o.insufficient"])[1], { int: counts.Insufficient });
  assert.deepEqual(summary.find((r) => r[0] === DICT.tr["x.o.notComputable"])[1], { int: counts.NotComputable });
  // Listede kullanılan metinler iki dilde de var.
  for (const lang of ["tr", "en"]) for (const k of ["state.need", "state.na", "state.ok"]) assert.ok(DICT[lang][k], `${lang}/${k}`);
});

test("C7: ölçülmüş aralığın içi bulunur; uç uca değen kayıt çakışma sayılmaz", () => {
  const obs = partialStudy().Observations;
  assert.equal(recordAt(obs, 24000)?.Step, "Pick pallet", "başlangıç anı kaydın içindedir");
  assert.equal(recordAt(obs, 25500), null, "bitiş anı kaydın dışında (sonraki adım buradan başlar)");
  assert.equal(recordAt(obs, 23500), null, "iki kayıt arasındaki boşluk");
  assert.equal(overlappingRecord(obs, 24000, 25500)?.Step, "Pick pallet", "aynı aralık iki kez ölçülürse");
  assert.equal(overlappingRecord(obs, 23100, 24000), null, "uç uca");
  assert.equal(overlappingRecord(obs, 25500, 27000), null, "son kaydın ardından");
  assert.equal(overlappingRecord(obs, 23000, 24500)?.Cycle, 3, "en erken başlayan çakışan kayıt");
});

test("C8: toplu ve tek kayıt düzeltmede çevrim en fazla (en büyük çevrim + 1)", () => {
  assert.equal(editableCycleMax(partialStudy().Observations), 5);
  assert.equal(editableCycleMax([]), 1);
  for (const lang of ["tr", "en"]) assert.match(DICT[lang]["msg.cycleRange"], /\{max\}/);
});

test("C9: kayıt başlangıç/bitiş konumu metinden okunur", () => {
  assert.equal(parseTime("0:24,500", "x"), 24500);
  assert.equal(parseTime("0:24.5", "x"), 24500);
  assert.equal(parseTime("24,5", "x"), 24500);
  assert.equal(parseTime("1:02:03.004", "x"), 3723004);
  for (const bad of ["", "abc", "1:75", "-3", "1::2", "1:2:3:4", "1:60:00"]) assert.throws(() => parseTime(bad, "x"), ValidationError, bad);
});

test("C13: geçersiz ayarda hangi alanın yanlış olduğu bilinir; sınırlar validateSettings ile aynı", () => {
  const ok = { ...newSettings(), Allowance: 15, Pace: 110 };
  assert.equal(settingsFieldError(ok), null);
  const cases = [[{ Allowance: 100 }, "Allowance"], [{ Allowance: -1 }, "Allowance"], [{ Confidence: 100 }, "Confidence"],
    [{ Confidence: 0 }, "Confidence"], [{ TargetError: 0 }, "TargetError"], [{ Pace: 0 }, "Pace"], [{ GroupMs: 0 }, "GroupMs"]];
  for (const [change, field] of cases) {
    const s = { ...ok, ...change };
    assert.equal(settingsFieldError(s)?.field, field, JSON.stringify(change));
    assert.throws(() => validateSettings(s), ValidationError, "validateSettings da reddeder");
  }
  for (const lang of ["tr", "en"]) for (const k of ["set.err.confidence", "set.err.target", "set.err.pace", "set.err.allowance", "set.err.kept"]) assert.ok(DICT[lang][k], `${lang}/${k}`);
});

test("C30: aynı kodla içe almada 'ikisini de tut' boş bir kod önerir", () => {
  assert.equal(freeCode("PW-03", [{ Code: "PW-03" }]), "PW-03 (2)");
  assert.equal(freeCode("PW-03", [{ Code: "PW-03" }, { Code: "PW-03 (2)" }, { Code: "PW-03 (3)" }]), "PW-03 (4)");
});

test("C31: ortak adımı olmayan iki etüt karşılaştırılınca Common 0 (arayüz yüzde başlığı yerine uyarı gösterir)", () => {
  const a = demo(), b = partialStudy();
  const c = compareStudies(a, b);
  assert.equal(c.Common, 0);
  assert.ok(c.DiffPercent !== null, "toplamlar yine hesaplanır; yorumlamayı arayüz engeller");
  assert.equal(compareStudies(a, demo()).Common, inProcessOrder(a, analyzeSteps(a)).filter((r) => r.Contribution !== null).length);
});

test("C20–C22: Excel'de adım sayfaları süreç sırasında, boş tür 'varsayılan', künye alanları özet sayfasında", () => {
  const st = demo();
  st.Info = { Operator: "A. Kaya", Station: "Hat 2" };
  const sheets = reportSheets(st, new Date(2026, 11, 14), "en");
  const order = inProcessOrder(st, analyzeSteps(st)).map((r) => r.Step);
  assert.deepEqual(sheets.find((s) => s.name === DICT.en["x.sheet.steps"]).rows.slice(1).map((r) => r[0]), order);
  const groups = sheets.find((s) => s.name === DICT.en["x.sheet.groups"]).rows.slice(1).map((r) => r[0]);
  assert.deepEqual([...new Set(groups)], order.filter((n) => groups.includes(n)));
  const work = sheets.find((s) => s.name === DICT.en["x.sheet.work"]);
  assert.ok(work.rows.slice(1).every((r) => r[2] === DICT.en["type.ManualDefault"]), "demo adımlarında tür girilmemiş");
  const summary = sheets[0].rows;
  assert.equal(summary.find((r) => r[0] === DICT.en["info.Operator"])?.[1], "A. Kaya");
  assert.equal(summary.find((r) => r[0] === DICT.en["info.Station"])?.[1], "Hat 2");
});

// C11: "Onaylandı" için Onaylayan zorunlu; yetersiz/hesaplanamayan adımlar onaydan önce adıyla sorulur.
test("C11 onay öncesi sorulacak adımlar: yetersiz (gereken gözlemle) ve hesaplanamayan; yeterli adım yok", () => {
  const study = newStudy({ Name: "Onay", Code: "ON", Observations: [
    R(0, 1000, "A", 1), R(1000, 3000, "A", 2), R(3000, 6000, "A", 3), R(6000, 7000, "B", 1),
    R(7000, 9000, "C", 1), R(9000, 11000, "C", 2), R(11000, 13000, "C", 3)] });
  const issues = approvalIssues(study);
  assert.deepEqual(issues.map((x) => [x.Step, x.Kind, x.Count]), [["A", "insufficient", 3], ["B", "na", 1]]);
  assert.ok(issues[0].Required > 3);
  assert.equal(issues[1].Required, null);
  // Liste ve Analiz özetiyle aynı sayım
  const counts = sufficiencyCounts(analyzeSteps(study));
  assert.equal(issues.filter((x) => x.Kind === "insufficient").length, counts.Insufficient);
  assert.equal(issues.filter((x) => x.Kind === "na").length, counts.NotComputable);
});

test("C11 ölçümsüz ya da tüm adımları yeterli etütte soru yok", () => {
  assert.deepEqual(approvalIssues(newStudy({ Name: "Boş", Code: "B" })), []);
  const ok = newStudy({ Name: "Tamam", Code: "T", Observations: [R(0, 2000, "C", 1), R(2000, 4000, "C", 2), R(4000, 6000, "C", 3)] });
  assert.deepEqual(approvalIssues(ok), []);
});

test("C11 demo etüdünde Toplama yetersiz (3/21) ve Seyrek kontrol hesaplanamıyor", () => {
  const issues = approvalIssues(demo());
  const pick = issues.find((x) => x.Step === "Toplama");
  assert.deepEqual([pick.Kind, pick.Count, pick.Required], ["insufficient", 3, 21]);
  assert.equal(issues.find((x) => x.Step === "Seyrek kontrol")?.Kind, "na");
});

test("C11 onaylayan adı kırpılır; yalnız boşluk boş sayılır", () => {
  assert.equal(approverName("  M. Yıldız  "), "M. Yıldız");
  assert.equal(approverName("   "), "");
  assert.equal(approverName(null), "");
  assert.equal(approverName("x".repeat(100)).length, 80);
});

test("C11 iletiler iki dilde; adım listesi adımı ve sayıları adlandırır", () => {
  for (const lang of ["tr", "en"]) {
    for (const k of ["approval.needName", "approval.nameKept", "approval.confirm", "approval.insufficient", "approval.na", "approval.yes", "title.approve"])
      assert.ok(DICT[lang][k], `${lang}/${k}`);
    assert.match(DICT[lang]["approval.insufficient"], /\{step\}.*\{c\}.*\{n\}/);
    assert.match(DICT[lang]["approval.na"], /\{step\}.*\{c\}/);
  }
});

test("C11 arayüz: Onaylayan alanının altında ileti kutusu ve alan ona bağlı", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /id="approved-by"[^>]*aria-describedby="approved-by-error"/);
  assert.match(html, /<p id="approved-by-error" class="error" role="alert" hidden><\/p>/);
  const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
  // Ad boşken durum kaydedilmez: saveStatus erken döner, approvalIssues soruyu ad yazıldıktan sonra açar
  assert.match(app, /if \(!by\) \{[\s\S]*?return;\s*\}/);
  assert.match(app, /approvalIssues\(s\)/);
});
