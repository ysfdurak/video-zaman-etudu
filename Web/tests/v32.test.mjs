// Sürekli kontrolün bulduğu üç hata (27 Aralık 2026). Beklenenler elle: hesap adımı yorumda. Windows karşılığı Checks/ExtraChecks.cs.
import test from "node:test";
import assert from "node:assert/strict";
import { newStudy, analyzeSteps, totalStandard, requiredObservations, exportPackage, importPackage, toRecord, fromRecord, resultChange, cutCycles, RULE } from "../js/core.js";
import { makeBackup, readBackup } from "../js/backup.js";
import { t } from "../js/i18n.js";

/** cevrimler: [[adım, sn, işaret?]…] çevrim çevrim. */
function etut(cevrimler, ek = {}) {
  let at = 0;
  const Observations = cevrimler.flatMap((c, i) => c.map(([Step, sn, isaret]) => ({ Step, Cycle: i + 1, Classification: "VA", StartMs: at, EndMs: (at += sn * 1000), Excluded: Boolean(isaret), ...(isaret === "unreliable" ? { Unreliable: true } : {}) })));
  return newStudy({ Name: "E", Code: "E-1", Observations, ...ek });
}
const TAM = [["Al", 1], ["Etiketle", 2], ["Etiketle", 2], ["Etiketle", 2], ["Kapat", 3]]; // 1 + 3×2 + 3 = 10 sn
const toplam = (s) => totalStandard(analyzeSteps(s)).Total;
const paket = (s) => importPackage(new TextEncoder().encode(exportPackage(s)));

test("çekim tekrarlanan işin ortasında bitince standart süre kısalmaz", () => {
  assert.equal(toplam(etut([TAM, TAM, [["Al", 1], ["Etiketle", 2]]])), 10); // eskiden 1 + 2×(3+3+1)/3 + 3 = 8,667
  assert.equal(toplam(etut([TAM, [["Al", 1], ["Etiketle", 2]]])), 10, "iki çevrimde de");
});
test("tam olan son çevrim sayılmaya devam eder; güvenilmez kayıtta iş yapılmıştır", () => {
  assert.equal(cutCycles(etut([TAM, TAM, [["Al", 1], ["Etiketle", 2], ["Kapat", 3]]])).size, 0);
  assert.equal(toplam(etut([TAM, TAM, [["Al", 1], ["Etiketle", 2], ["Kapat", 3]]])), 1 + 2 * 7 / 3 + 3);
  assert.equal(cutCycles(etut([TAM, TAM, [...TAM.slice(0, 4), ["Kapat", 30, "unreliable"]]])).size, 0);
});
test("yalnız yarım çevrimde ölçülen adım kaybolmaz", () => {
  const r = analyzeSteps(etut([TAM, TAM, [["Al", 1], ["Ara", 4], ["Ara", 4]]])).find((x) => x.Step === "Ara");
  assert.deepEqual([r.Times, r.Contribution], [2, 8]);
});
test("gereken gözlem: hedefi tutan en küçük sayı (t tablosuyla)", () => {
  // s/x̄ = %4,172; %95. n=4: 3,182×4,172/2 = 6,64; n=5: 2,776×4,172/2,236 = 5,18; n=6: 2,571×4,172/2,449 = 4,38 ≤ 5 → 6 (eskiden 4)
  const say = (Count, oran, hedef = 5) => requiredObservations({ Count, Mean: 100, Deviation: oran }, { Confidence: 95, TargetError: hedef });
  assert.equal(say(2, 4.172), 6);
  // s/x̄ = %20, büyük örnek: (1,96×20/5)² = 61,5; t(63) = 1,998 → 63,9 ≤ 64; t(62) = 1,999 → 63,96 > 63 → 64
  assert.equal(say(10, 20), 64);
  assert.equal(say(5, 0.1), 6, "en az bir gözlem daha");
});
test("adım adı alanı olmayan ölçüm reddedilir", () => {
  const p = JSON.parse(exportPackage(etut([TAM])));
  delete p.Observations[0].Step;
  assert.throws(() => importPackage(new TextEncoder().encode(JSON.stringify(p))), (e) => e.key === "pkg.corrupt");
});
test("eski etüt açılınca sonuç değiştiyse söylenir, yalnız fark varsa", () => {
  const yarim = [TAM, TAM, [["Al", 1], ["Etiketle", 2]]];
  const eski = etut(yarim, { Rule: null, Updated: "2026-12-25T10:00:00Z" }), c = resultChange(eski);
  assert.ok(Math.abs(c.Before - (1 + 14 / 3 + 3)) < 1e-9); assert.equal(c.After, 10); assert.equal(c.Rule, 1); assert.deepEqual(c.Why, [1]);
  assert.equal(resultChange({ ...eski, Updated: "2026-12-20T10:00:00Z" }).Before, 6, "v1.15.3: adım bir kez girerdi, 1 + 2 + 3");
  assert.equal(resultChange(etut(yarim)), null, "bugün açılan etüt");
  assert.equal(resultChange(etut([TAM, TAM], { Rule: null, Updated: "2026-12-25T10:00:00Z" })), null, "fark yok");
  assert.equal(resultChange(etut(yarim, { Rule: null, StudyType: "sampling" })), null);
  for (const lang of ["tr", "en"]) for (const k of ["result.changed", "result.maybe", ...[0, 1, 2, 3, 4].map((k) => "result.why." + k)]) assert.notEqual(t(k, {}, lang), k);
});
test("kural işareti: kayıtta ve pakette korunur, eski kurallarla sonucu aynı olan pakete yazılmaz, yedek karşılaştırmasını etkilemez", async () => {
  const yarim = etut([TAM, TAM, [["Al", 1], ["Etiketle", 2]]]);
  assert.equal(JSON.parse(exportPackage(yarim)).Rule, RULE);
  assert.equal(resultChange(paket(yarim)), null);
  assert.equal(resultChange(fromRecord(structuredClone(toRecord(yarim)))), null);
  assert.equal("Rule" in JSON.parse(exportPackage(etut([[["Al", 1], ["Kapat", 3]], [["Al", 1], ["Kapat", 3]]]))), false);
  assert.equal(resultChange(paket(etut([TAM, TAM]))), null, "bugün yazılan pakette tekrar olsa da satır yok");
  const eski = { ...yarim, Rule: null };
  assert.equal("Rule" in JSON.parse(exportPackage(eski)), false);
  assert.deepEqual(resultChange(paket(eski)), { Before: null, After: 10, Rule: null, Why: [] }, "paket tarih taşımaz: önceki sayı yazılmaz");
  assert.equal(resultChange(fromRecord(structuredClone(toRecord(paket(eski))))).Before, null, "içe alınıp kaydedilince de");
  assert.equal(resultChange(paket({ ...etut([[["Al", 1], ["Kapat", 3]], [["Al", 1], ["Kapat", 3]]]), Rule: null })), null, "hiçbir eski kural fark etmiyorsa satır yok");
  const r = await readBackup(makeBackup([eski]).bytes, [yarim]);
  assert.deepEqual([r.add.length, r.same], [0, 1]);
});
