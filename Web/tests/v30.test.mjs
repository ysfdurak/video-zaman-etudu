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

// 27 Aralık 2026 (saha-olcum-01): dışarıda bırakılan kayıt süre ortalamasından çıkar, adımın çevrimde kaç kez yapıldığını değiştirmez.
// Aynı sayılar C# tarafında: Checks/ExtraChecks.cs "dışarıda bırakılan kayıt çevrimde kaç kez sayısını düşürmez".
const isaretle = (s, sec, isaret) => { for (const o of s.Observations.filter(sec)) { o.Excluded = true; if (isaret === "loss") o.Loss = true; } return s; };
const toplam = (s) => analyzeSteps(s).reduce((t, r) => t + r.Contribution, 0);
for (const isaret of ["error", "loss"]) {
  test(`dışarıda bırakılan kayıt (${isaret}) çevrimde kaç kez sayısını düşürmez: 3 × 2 + 4 = 10 sn`, () => {
    // 3 çevrim, Etiketle çevrimde 3 kez 2 sn, Kapat 4 sn; her çevrimde ortadaki Etiketle kaydı dışarıda.
    const s = etut(3, () => [["Etiketle", 2000], ["Etiketle", 2000], ["Etiketle", 2000], ["Kapat", 4000]]);
    let i = 0; isaretle(s, (o) => o.Step === "Etiketle" && i++ % 3 === 1, isaret);
    const r = bul(s, "Etiketle");
    assert.equal(r.Count, 6); assert.equal(r.Excluded, 3); assert.equal(r.Mean, 2);
    assert.equal(r.Times, 3); assert.equal(r.Contribution, 6); assert.equal(toplam(s), 10);
    assert.equal(everyText(r, "tr"), "1 (×3)");
  });
  test(`aykırı tek kayıt (${isaret}): ortalama 3 sn kalır, çevrimde 2 kez sayılır, 2 × 3 + 5 = 11 sn`, () => {
    // 10 çevrim, Vida çevrimde 2 kez 3 sn, Kapak 5 sn; 4. çevrimde bir Vida kaydı 30 sn ölçülüp dışarıda bırakıldı.
    const s = etut(10, (c) => [["Vida", c === 4 ? 30000 : 3000], ["Vida", 3000], ["Kapak", 5000]]);
    isaretle(s, (o) => o.Step === "Vida" && o.EndMs - o.StartMs === 30000, isaret);
    const r = bul(s, "Vida");
    assert.equal(r.Count, 19); assert.equal(r.Mean, 3); assert.equal(r.Times, 2); assert.equal(r.Contribution, 6); assert.equal(toplam(s), 11);
  });
}
test("dışarıda kaydı olmayan adımda sayı değişmez; süresi sıfır kayıt (başla-bitir aynı an) tekrar sayılmaz", () => {
  const s = etut(3, () => [["Etiketle", 2000], ["Etiketle", 0], ["Etiketle", 2000], ["Kapat", 4000]]);
  assert.equal(bul(s, "Etiketle").Times, 2); assert.equal(bul(s, "Kapat").Times, 1); assert.equal(toplam(s), 8);
});
test("bir çevrimdeki bütün kayıtları dışarıda olan adım o çevrimde de yapılmış sayılır", () => {
  // 4 çevrim, Bantla çevrimde 2 kez 1 sn; 2. çevrimin iki kaydı da dışarıda: yine çevrimde 2 kez.
  const s = etut(4, () => [["Bantla", 1000], ["Bantla", 1000], ["Kapat", 4000]]);
  isaretle(s, (o) => o.Step === "Bantla" && o.Cycle === 2, "error");
  assert.equal(bul(s, "Bantla").Times, 2); assert.equal(toplam(s), 6);
});
