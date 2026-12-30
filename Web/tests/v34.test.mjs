// Makine adımının içindeki iş makineden uzun sürerse çevrimi o iş belirler (28 Aralık 2026). Beklenenler: Groover, Work Systems (2007),
// 13. bölüm soruları; dakika. Yalnız sayılar kullanıldı. Windows karşılığı Checks/ExtraChecks.cs.
import test from "node:test";
import assert from "node:assert/strict";
import { newStudy, newStudySettings, analyzeSteps, totalStandard, resultChange, exportPackage, importPackage, RULE } from "../js/core.js";
import { reviewApproval } from "../js/core.js";
import { reportSheets, calcNote, timesText } from "../js/report.js";
import { t } from "../js/i18n.js";

/** el: [ad, dk, tempo, { m: makine, ic: içinde yapıldığı adım, her }] */
function etut(pay, el, makinePayi = false, ek = {}) {
  let at = 0; const bas = {}, Observations = [], Steps = [], StepPace = new Map(), Frequency = new Map();
  for (const [Step, dk, tempo, o = {}] of el) {
    const ms = Math.round(dk * 60000), StartMs = o.ic ? bas[o.ic] : at;
    if (!o.ic) at += ms;
    bas[Step] = StartMs;
    Observations.push({ Step, Cycle: 1, Classification: "", StartMs, EndMs: StartMs + ms, Excluded: false });
    Steps.push({ Name: Step, Type: o.m ? "Machine" : "Manual", ...(o.ic ? { Concurrent: true } : {}) });
    StepPace.set(Step, tempo); if (o.her) Frequency.set(Step, o.her);
  }
  return newStudy({ Name: "G", Code: "G", Observations, Steps, StepPace, Frequency, Settings: { ...newStudySettings(), Allowance: pay, MachineAllowance: makinePayi }, ...ek });
}
const dk = (s, k) => totalStandard(analyzeSteps(s, k)).Total / 60, yakin = (x, y) => assert.ok(Math.abs(x - y) < 6e-4, `${x} ≠ ${y}`);
const S12 = () => etut(12, [["a", 1.25, 100], ["c", 0.8, 100, { m: 1 }], ["b", 0.9, 100, { ic: "c" }]], true);

test("içteki iş makineden kısaysa eklenmez (13.8, 13.13)", () => {
  yakin(dk(etut(14, [["a", 0.24, 80], ["b", 0.3, 80], ["c", 0.17, 80], ["d", 0.76, 100, { m: 1 }], ["e", 0.26, 80, { ic: "d" }], ["f", 0.14, 80, { ic: "d" }]])), 1.4075);
  yakin(dk(etut(13, [["a", 0.34, 90], ["b", 0.25, 90], ["c", 0.68, 100, { m: 1 }], ["d", 0.45, 90, { ic: "c" }]])), 1.28);
});
test("içteki iş makineden uzunsa çevrimi o belirler (13.12, 13.16)", () => {
  yakin(dk(S12()), 2.408);
  yakin(dk(etut(15, [["a", 0.65, 90], ["b", 0.5, 100], ["d", 0.55, 100, { m: 1 }], ["c", 0.5, 120, { ic: "d" }], ["e", 1.14, 80, { her: 6 }]])), 2.1126);
});
test("aynı makine adımındaki işler toplanır; el işi adımının içindeki iş eklenmez", () => {
  yakin(dk(etut(0, [["d", 1, 100, { m: 1 }], ["e", 0.7, 100, { ic: "d" }], ["f", 0.6, 100, { ic: "d" }]])), 1.3);
  yakin(dk(etut(0, [["d", 1, 100], ["e", 1.2, 100, { ic: "d" }]])), 1);
});
test("2. kuralla kaydedilmiş etütte önceki ve şimdiki sonuç söylenir", () => {
  const c = resultChange({ ...S12(), Rule: 2 });
  yakin(c.Before / 60, 2.296); yakin(c.After / 60, 2.408); assert.equal(c.Rule, 2);
  assert.equal(resultChange(S12()), null); assert.equal(RULE, 9); assert.deepEqual(c.Why, [2]);
  const p = JSON.parse(exportPackage(S12())); assert.equal(p.Rule, RULE); p.Rule = 2;
  assert.equal(resultChange(importPackage(new TextEncoder().encode(JSON.stringify(p)))).Rule, 2);
  for (const lang of ["tr", "en"]) for (const k of ["result.why.2", "summary.overrun", "x.o.overrun", "calc.overrun"]) assert.notEqual(t(k, {}, lang), k);
});

const koli = (cevrim = 1, ek = {}) => {
  let at = 0; const Observations = [];
  for (let Cycle = 1; Cycle <= cevrim; Cycle++) for (const [Step, sn] of [["Koli al", 4], ["Etiketle", 2], ["Etiketle", 2], ["Etiketle", 2]]) Observations.push({ Step, Cycle, Classification: "", StartMs: at, EndMs: (at += sn * 1000), Excluded: false });
  return newStudy({ Name: "K", Code: "K", Basis: "confirmed", Observations, Steps: [{ Name: "Koli al" }, { Name: "Etiketle" }], Settings: { ...newStudySettings(), Pace: 100, Allowance: 0 }, ...ek });
};
const paket = (s) => importPackage(new TextEncoder().encode(exportPackage(s))), adim = (s, ad = "Etiketle") => analyzeSteps(s).find((r) => r.Step === ad);

test("yayımlanmış 3. kural korunur: v1.15.6'da onaylanan 6 sn'lik etüt 10 sn açılır, önceki sayı ve yeniden onay çıkar", () => {
  const onayli = { Rule: 3, Status: "approved", ApprovedBy: "M. Yıldız", ApprovedAt: "2026-12-30" };
  for (const s of [reviewApproval(koli(1, onayli)), paket(koli(1, onayli))]) {
    assert.equal(s.Status, "reapprove"); assert.equal(s.PriorApproval.Total, 6);
    const c = resultChange(s); assert.equal(c.Before, 6); assert.equal(c.After, 10); assert.deepEqual(c.Why, [3]);
  }
  // Yayındaki 3. kural "aşan süre eklenir" demekti: 20 sn'lik presin içindeki 30 sn'lik iş 30 sn kalır, uyarı çıkmaz
  const pres = etut(0, [["p", 20, 100, { m: 1 }], ["i", 30, 100, { ic: "p" }]], false, onayli);
  yakin(dk(pres), 30); assert.equal(resultChange(pres), null); assert.equal(reviewApproval(pres).Status, "approved");
});
test("hesap adımları tablosu toplanır: aşan süre kendi satırında, iki dilde", () => {
  for (const lang of ["tr", "en"]) {
    const rows = reportSheets(S12(), new Date(0), lang).find((x) => x.name === t("x.sheet.calc", {}, lang)).rows, al = (ad) => rows.find((r) => r[0] === ad)[9];
    const asan = al(t("calc.overrun", {}, lang)), toplam = al(t("calc.total", {}, lang));
    assert.ok(asan > 0 && Math.abs(al("a") + al("c") + asan - toplam) < 1e-9);
  }
});
test("tek çevrimde birden çok ölçülen iş sonucun üstünde söylenir; elle yazılınca sayı değişir", () => {
  const r = adim(koli()), bir = adim(koli(1, { StepTimes: new Map([["Etiketle", 1]]) }));
  assert.ok(r.OneCycle && bir.OneCycle && !adim(koli(), "Koli al").OneCycle && !adim(koli(2)).OneCycle);
  assert.equal(timesText(r, "tr"), "tek çevrimde 3 kez ölçüldü, 3 kez yapılmış sayıldı");
  assert.equal(timesText(r, "en"), "measured 3 times in the only cycle, counted as done 3 times");
  assert.equal(timesText(bir, "tr"), "çevrimde kaç kez yapıldığını siz yazdınız: 1"); assert.equal(timesText(adim(koli(2))), "");
  assert.equal(calcNote(r, "tr"), timesText(r, "tr")); assert.equal(calcNote(bir, "en"), timesText(bir, "en"));
  assert.equal(totalStandard(analyzeSteps(koli())).Total, 10); assert.equal(totalStandard(analyzeSteps(koli(1, { StepTimes: new Map([["Etiketle", 1]]) }))).Total, 6);
});
