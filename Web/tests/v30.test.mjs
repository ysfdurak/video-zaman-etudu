// Bir çevrimde birden çok kez yapılan adım (23 Aralık 2026 denetimi): katkı standart ÷ N idi, 3 kez yapılan adım bir kez giriyordu.
import test from "node:test";
import assert from "node:assert/strict";
import { analyzeSteps, analyzeCycles, everyText, newStudy } from "../js/core.js";

const etut = (cevrim, adimlar, frekans = {}) => {
  const Observations = []; let at = 0;
  for (let c = 1; c <= cevrim; c++) for (const [Step, ms] of adimlar(c)) Observations.push({ Step, Cycle: c, StartMs: at, EndMs: (at += ms), Classification: "", Excluded: false });
  return newStudy({ Name: "E", Code: "K", Observations, Frequency: new Map(Object.entries(frekans)), Settings: { Confidence: 95, TargetError: 5, Pace: 100, Allowance: 0, RepeatedLow: false, GroupMs: 100, Stable: false } });
};
const bul = (s, ad) => analyzeSteps(s).find((r) => r.Step === ad);

test("çevrimde 3 kez yapılan adım üç kez girer; toplam ölçülen çevrimle aynı", () => {
  const s = etut(3, () => [["Koli al", 1000], ["Etiketle", 2000], ["Etiketle", 2000], ["Etiketle", 2000]]);
  assert.equal(bul(s, "Etiketle").Contribution, 6); assert.equal(bul(s, "Koli al").Contribution, 1);
  assert.equal(analyzeSteps(s).reduce((t, r) => t + r.Contribution, 0), analyzeCycles(s)[0].Elapsed);
  assert.equal(everyText(bul(s, "Etiketle"), "tr"), "1 (×3)"); assert.equal(everyText(bul(s, "Koli al"), "tr"), "1");
});
test("seyrek adım: yalnız geçtiği çevrimde sayılır, N yine kullanıcıdan", () => {
  const s = etut(4, (c) => (c === 1 ? [["Al", 1000], ["Palet değiştir", 8000]] : [["Al", 1000]]), { "Palet değiştir": 4 });
  assert.equal(bul(s, "Palet değiştir").Contribution, 2);
});
test("tek çevrimde aynı adımın beş ölçümü örneklemedir, çarpılmaz", () => {
  assert.equal(bul(etut(1, () => Array(5).fill(["İş", 2000])), "İş").Contribution, 2);
});
test("değişen tekrar sayısı ortalanır ve dile göre yazılır", () => {
  const r = bul(etut(2, (c) => Array(c === 1 ? 2 : 3).fill(["Etiketle", 1000])), "Etiketle");
  assert.equal(r.Contribution, 2.5); assert.equal(everyText(r, "tr"), "1 (×2,5)"); assert.equal(everyText(r, "en"), "1 (×2.5)");
});
