// Saha kararları (28 Aralık 2026): tek çevrimde tekrar, beklemeye tempo yok, makineye dinlenme payı yok, makine payı ayrı. Sayılar elle hesaplandı.
// C# karşılığı: Checks/ExtraChecks.cs "saha:" satırları (aynı sayılar).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { newStudy, analyzeSteps, totalStandard, exportPackage, importPackage, toRecord, fromRecord, resultChange, everyText, cleanStepTimes, standardPending } from "../js/core.js";
import { taktCheck, lineBalance } from "../js/advanced.js";
import { reportSheets } from "../js/report.js";
import { t } from "../js/i18n.js";

const kur = (cevrimler, turler, ayar = {}, ek = {}) => {
  const Observations = []; let at = 0;
  cevrimler.forEach((c, i) => c.forEach(([Step, sn]) => Observations.push({ Step, Cycle: i + 1, StartMs: at, EndMs: (at += sn * 1000), Classification: "", Excluded: false })));
  return newStudy({ Name: "Saha", Code: "S-1", Basis: "confirmed", Observations, Steps: Object.entries(turler).map(([Name, Type]) => ({ Name, Classification: "", ...(Type ? { Type } : {}) })),
    Settings: { Confidence: 95, TargetError: 5, Pace: 100, Allowance: 0, RepeatedLow: false, GroupMs: 100, Stable: false, AllowanceMethod: "normal", ...ayar }, ...ek });
};
const top = (s) => totalStandard(analyzeSteps(s)).Total, bul = (s, ad) => analyzeSteps(s).find((r) => r.Step === ad);
const yakin = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9, `${m ?? ""} beklenen ${b}, çıkan ${a}`);
const paket = (s) => importPackage(new TextEncoder().encode(exportPackage(s))), kayit = (s) => fromRecord(structuredClone(toRecord(s)));
const koli = (ayar, ek) => kur([[["Koli al", 4], ["Etiketle", 2], ["Etiketle", 2], ["Etiketle", 2]]], { "Koli al": "", Etiketle: "" }, ayar, ek);
const bekle = (ayar, ek) => kur([[["Topla", 30], ["Bekle", 10]], [["Topla", 30], ["Bekle", 10]]], { Topla: "", Bekle: "Wait" }, ayar, ek);
const pres = (ayar, ek) => kur([[["Yükle", 10], ["Pres", 40], ["Boşalt", 10]], [["Yükle", 10], ["Pres", 40], ["Boşalt", 10]]], { Yükle: "", Pres: "Machine", Boşalt: "" }, { Pace: 110, Allowance: 10, ...ayar }, ek);

test("1. tek çevrim: 4 + 3 × 2 = 10 sn; elle 1 yazılınca 6 sn; paket ve kayıt taşır", () => {
  const s = koli(); yakin(top(s), 10); assert.equal(everyText(bul(s, "Etiketle")), "1 (×3)");
  s.StepTimes.set("Etiketle", 1); yakin(top(s), 6);
  for (const x of [paket(s), kayit(s)]) { yakin(top(x), 6); assert.deepEqual([...x.StepTimes], [["Etiketle", 1]]); }
  assert.equal("StepTimes" in JSON.parse(exportPackage(koli())), false, "yazılmadıysa pakette yok");
  assert.deepEqual([...cleanStepTimes({ A: 0, B: 1.5, C: "3", D: 1000, " E ": 999, "": 2 })], [["E", 999]]);
});
test("2. bekleme: 30 × 1,1 × 1,1 + 10 × 1,1 = 47,3 sn; adım temposu ve kayıt puanı da uygulanmaz, yazılan değer silinmez", () => {
  const s = bekle({ Pace: 110, Allowance: 10 }); yakin(top(s), 47.3); assert.equal(bul(s, "Bekle").Pace, 100);
  s.StepPace.set("Bekle", 130); for (const o of s.Observations) if (o.Step === "Bekle") o.Rating = 80;
  yakin(top(s), 47.3); assert.equal(paket(s).StepPace.get("Bekle"), 130);
});
test("3. makine: 20 × 1,1 × 1,1 + 40 = 64,2 sn; takt 42 aşılmaz; makine payı %5 → 42, %6 → 42,4 sn aşar", () => {
  const s = pres({}, { Takt: 42 }); yakin(top(s), 64.2);
  assert.deepEqual([taktCheck(s, analyzeSteps(s)).MachineOver, lineBalance(s).MachineOverTakt], [[], []]);
  s.Settings.MachineRate = 5; yakin(top(s), 66.2); assert.deepEqual(taktCheck(s, analyzeSteps(s)).MachineOver, []);
  s.Settings.MachineRate = 6; yakin(top(s), 66.6); assert.deepEqual(taktCheck(s, analyzeSteps(s)).MachineOver, ["Pres"]);
  for (const x of [paket(s), kayit(s)]) assert.equal(x.Settings.MachineRate, 6);
  yakin(taktCheck(s, analyzeSteps(s)).Operator, 24.2, "makine payı operatör işini değiştirmez");
  for (const lang of ["tr", "en"]) {
    const satir = reportSheets(s, new Date(0), lang).flatMap((x) => x.rows).find((r) => r[0] === t("x.s.machineRate", {}, lang));
    assert.equal(satir?.[1], 6, lang);
  }
});
test("3b. bozuk makine payı yok sayılır, paket açılır; yalnız makine payı girilen etüt düz ortalama sayılmaz", () => {
  for (const v of [-5, 100, "5", null, [1]]) {
    const p = JSON.parse(exportPackage(pres())); p.Settings.MachineRate = v; p.StepTimes = "x";
    const s = importPackage(new TextEncoder().encode(JSON.stringify(p)));
    yakin(top(s), 64.2, String(v)); assert.equal("MachineRate" in s.Settings, false); assert.equal(s.StepTimes.size, 0);
  }
  assert.equal(standardPending(pres({ Pace: 100, Allowance: 0 }, { Basis: "" })), true);
  assert.equal(standardPending(pres({ Pace: 100, Allowance: 0, MachineRate: 5 }, { Basis: "" })), false);
});
test("7. eski etüt: önceki sayı, şimdiki sayı ve yalnız sonucu değiştiren kural", () => {
  const eski = { Rule: null, Updated: "2026-12-25T10:00:00Z" };
  const bak = (s, once, simdi, neden) => {
    for (const x of [s, kayit(s), paket(s)]) { const c = resultChange(x); yakin(c.Before, once); yakin(c.After, simdi); assert.deepEqual(c.Why, neden); }
  };
  bak(koli({}, eski), 6, 10, [2]);
  bak(bekle({ Pace: 110, Allowance: 10 }, eski), 48.4, 47.3, [3]);
  bak(pres({}, eski), 68.2, 64.2, [4]);
  assert.equal(resultChange(pres({ MachineAllowance: false }, eski)), null, "eski anahtarla pay zaten eklenmiyordu: sonuç aynı, satır yok");
  assert.equal(resultChange({ ...pres(), Rule: 2 }).Before.toFixed(1), "68.2", "2. kuralla kaydedilmiş etüt");
  const yeni = pres(); assert.equal(resultChange(yeni), null); assert.equal(resultChange(paket(yeni)), null, "bugün yazılan paket");
  for (const lang of ["tr", "en"]) for (const k of [2, 3, 4]) assert.notEqual(t("result.why." + k, {}, lang), "result.why." + k);
});
test("4. tempo açıklaması: iki dilde sabit satır, sayı tutar (60 × 1,2 = 72)", () => {
  assert.equal(t("w.pace.fixed", {}, "tr"), "%100'ün üstü hızlı çalışma demektir. 60 sn ölçülen iş %120 tempoda 72 sn sayılır; normal hızdaki kişi bu sürede yapar.");
  assert.match(t("w.pace.fixed", {}, "en"), /60 s .*72 s .*120%/);
  yakin(top(kur([[["İş", 60]]], { İş: "" }, { Pace: 120 })), 72);
  assert.match(readFileSync(new URL("../index.html", import.meta.url), "utf8"), /id="pace"[^]*?data-i18n="w\.pace\.fixed"[^]*?id="allowance"/);
});
test("altın soruların fark açıklaması var olan sorulara bakar", () => {
  const oku = (ad) => JSON.parse(readFileSync(new URL("altin/" + ad, import.meta.url), "utf8")), id = new Set(oku("altin.json").sorular.map((s) => s.id));
  for (const f of oku("fark-aciklama.json")) { assert.equal(f.sayi, f.sorular.length); assert.ok(f.neden && f.sorular.every((x) => id.has(x)), f.tur); }
});
