// Saha kararları (28 Aralık 2026): tek çevrimde tekrar, beklemeye tempo yok, makineye dinlenme payı yok, makine payı ayrı,
// seyrek adım, hesap adımları, yük tablosu, bekleme kısmı, iş örneklemesi hedefi. Sayılar elle hesaplandı.
// C# karşılığı: Checks/ExtraChecks.cs "saha:" satırları (aynı sayılar).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { newStudy, analyzeSteps, totalStandard, exportPackage, importPackage, toRecord, fromRecord, resultChange, RULE, everyText, cleanStepTimes, standardPending, setRecordMark, suggestAllowance, splitTotal, allowanceMissing, allowanceBreakdown, losesNewFields, incompleteCycles, CLIP_MS, WEIGHT_TABLE, LB_KG, shown } from "../js/core.js";
import { taktCheck, lineBalance, analyzeSampling, sampleGoal, samplesLeft } from "../js/advanced.js";
import { reportSheets, calcNote, seenText } from "../js/report.js";
import { t } from "../js/i18n.js";
import { makeBackup, readBackup } from "../js/backup.js";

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

const seyrek = (hangi, ek) => kur([1, 2, 3, 4].map((c) => (hangi.includes(c) ? [["Topla", 10], ["Bekle", 18]] : [["Topla", 10]])), { Topla: "", Bekle: "" }, {}, ek);
const satir = (s, dil, sayfa, ad) => reportSheets(s, new Date(0), dil).find((x) => x.name === t(sayfa, {}, dil)).rows.find((r) => r[0] === ad);

test("1. tek çevrim: 4 + 3 × 2 = 10 sn; elle 1 yazılınca 6 sn; paket ve kayıt taşır", () => {
  const s = koli(); yakin(top(s), 10); assert.equal(everyText(bul(s, "Etiketle")), "1 (×3)");
  s.StepTimes.set("Etiketle", 1); yakin(top(s), 6);
  for (const x of [paket(s), kayit(s)]) { yakin(top(x), 6); assert.deepEqual([...x.StepTimes], [["Etiketle", 1]]); }
  assert.equal("StepTimes" in JSON.parse(exportPackage(koli())), false, "yazılmadıysa pakette yok");
  assert.deepEqual([...cleanStepTimes({ A: 0, B: 1.5, C: "3", D: 1000, " E ": 999, "": 2 })], [["E", 999]]);
});
test("2. bekleme: 30 × 1,1 × 1,1 + 10 = 46,3 sn, pay da eklenmez; adım temposu ve kayıt puanı da uygulanmaz, yazılan değer silinmez", () => {
  const s = bekle({ Pace: 110, Allowance: 10 }); yakin(top(s), 46.3); assert.equal(bul(s, "Bekle").Pace, 100); assert.equal(bul(s, "Bekle").Rate, 0); assert.equal(bul(s, "Topla").Rate, 10);
  s.Settings.AllowanceMethod = "shift"; yakin(top(s), 33 / 0.9 + 10); s.Settings.AllowanceMethod = "normal";
  for (const lang of ["tr", "en"]) assert.deepEqual(satir(s, lang, "x.sheet.calc", "Bekle").slice(4, 7), [0, t("calc.waiting", {}, lang), 10]);
  s.StepPace.set("Bekle", 130); for (const o of s.Observations) if (o.Step === "Bekle") o.Rating = 80;
  yakin(top(s), 46.3); assert.equal(paket(s).StepPace.get("Bekle"), 130);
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
  bak(bekle({ Pace: 110, Allowance: 10 }, eski), 48.4, 46.3, [3, 7]);
  bak(bekle({ Allowance: 10 }, eski), 44, 43, [7]);
  bak(pres({}, eski), 68.2, 64.2, [4]);
  bak(seyrek([2], eski), 28, 14.5, [5]);
  assert.equal(resultChange(pres({ MachineAllowance: false }, eski)), null, "eski anahtarla pay zaten eklenmiyordu: sonuç aynı, satır yok");
  assert.equal(resultChange({ ...pres(), Rule: 2 }).Before.toFixed(1), "68.2", "2. kuralla kaydedilmiş etüt");
  const yeni = pres(); assert.equal(resultChange(yeni), null); assert.equal(resultChange(paket(yeni)), null, "bugün yazılan paket");
  for (const lang of ["tr", "en"]) for (const k of [2, 3, 4, 5, 6, 7]) assert.notEqual(t("result.why." + k, {}, lang), "result.why." + k);
});
test("A. seyrek adım: 4 çevrimin 1'inde 18 sn → 10 + 18 ÷ 4 = 14,5; elle yazılan sıklık üstün", () => {
  const s = seyrek([2]), r = bul(s, "Bekle"); yakin(top(s), 14.5); assert.deepEqual([r.Seen, r.OutOf, r.Every], [1, 4, 4]);
  assert.equal(calcNote(r, "tr"), "4 çevrimin 1 tanesinde görüldü, 4 çevrime bölünerek hesaplandı");
  s.Frequency.set("Bekle", 1); yakin(top(s), 28); yakin(top(paket(s)), 28); assert.equal(bul(s, "Bekle").SeenAs, "one", "eski sürüm 1'i kendiliğinden yazmış olabilir: hesap değişmez, bilgi çıkar");
  s.Frequency.set("Bekle", 2); yakin(top(s), 19); assert.equal(calcNote(bul(s, "Bekle"), "tr"), "sizin yazdığınız: 2 çevrimde bir");
  yakin(top(seyrek([2, 4])), 19, "4 çevrimin 2'si, yarısı: bölünür"); assert.equal(bul(seyrek([2, 3, 4]), "Bekle").SeenAs, "assumed");
});
test("A. işaretli kayıt oranı bozmaz: güvenilmez görülmüş sayılır (5 çevrimin 2'si), ölçüm hatası ve kayıp orana girmez (4 çevrimin 1'i)", () => {
  for (const [isaret, beklenen] of [["unreliable", 10 + 18 * 2 / 5], ["error", 14.5], ["loss", 14.5]]) {
    const s = seyrek([2]); s.Observations.push({ Step: "Topla", Cycle: 5, StartMs: 1000000, EndMs: 1010000, Classification: "", Excluded: false }, { Step: "Bekle", Cycle: 3, StartMs: 900000, EndMs: 905000, Classification: "", Excluded: false });
    setRecordMark(s.Observations.at(-1), isaret); yakin(top(s), beklenen, isaret);
  }
});
test("A. yarım kalan son çevrim orana girmez; çoğunda görülen adımın eksik kaydı unutulmuş sayılır", () => {
  const tam = [["Al", 4], ["Kapat", 6]], s = kur([tam, [...tam, ["Kontrol", 9]], tam, [["Al", 4]]], { Al: "", Kapat: "", Kontrol: "" });
  yakin(top(s), 4 + 6 + 9 / 3);
  const unutulan = (n) => kur(Array.from({ length: n }, (_, i) => (i === 1 ? [["Al", 4]] : tam)), { Al: "", Kapat: "" });
  yakin(top(unutulan(4)), 10); yakin(top(unutulan(10)), 10);
});
test("çoğunluk sınırı ve elle yazılan sıklık (10 çevrim, Paketle 10 sn, öteki işler 15 sn)", () => {
  const on = (eksik, n) => { const s = kur(Array.from({ length: 10 }, (_, i) => [["Al", 10], ...(i < eksik ? [] : [["Paketle", 10]]), ["Koy", 5]]), { Al: "", Paketle: "", Koy: "" }); if (n) s.Frequency.set("Paketle", n); return s; };
  for (const [eksik, n, beklenen, as] of [[1, 0, 25, "assumed"], [4, 0, 25, "assumed"], [5, 0, 20, "split"], [9, 0, 16, "split"], [6, 1, 25, "one"], [6, 50, 15.2, "manual"], [1, 1, 25, null], [0, 3, 15 + 10 / 3, null]]) {
    const s = on(eksik, n); yakin(top(s), beklenen, `${eksik} eksik`); assert.equal(bul(s, "Paketle").SeenAs, as, `${eksik} eksik, sıklık ${n}`);
  }
  assert.equal(seenText(bul(on(1), "Paketle"), "tr"), "10 çevrimin 1 tanesinde kaydı yok, her çevrimde yapılmış sayıldı");
  for (const lang of ["tr", "en"]) for (const k of ["split", "two", "one", "manual", "assumed", "write", "every", "more", "moreWhere"]) assert.notEqual(t("seen." + k, {}, lang), "seen." + k);
});
test("B. hesap sayfası ara değerlerden: satırlar analyzeSteps ile aynı, toplam satırı var (TR/EN)", () => {
  const s = pres({ MachineRate: 5 });
  for (const lang of ["tr", "en"]) {
    yakin(satir(s, lang, "x.sheet.calc", t("calc.total", {}, lang))[9], 66.2);
    for (const k of analyzeSteps(s)) {
      const r = satir(s, lang, "x.sheet.calc", k.Step);
      assert.deepEqual([r[1], r[2], r[3], r[6], r[7], r[8], r[9]], [k.Base, k.Pace, k.Normal, k.Standard, k.Times, k.Every, k.Contribution]);
      yakin(r[1] * r[2] / 100 * (1 + r[4] / 100) * r[7] / r[8], r[9], "satır kendi içinde tutar");
    }
    for (const k of ["calc.head", "x.calc"]) assert.equal(t(k, {}, lang).split("|").length, t(k, {}, "tr").split("|").length);
  }
});
test("C. yük tablosu: her satırın kg karşılığı kendi payını verir; varsayılan yük yok; eski cevap korunur", () => {
  for (const [lb, pay] of WEIGHT_TABLE) assert.equal(suggestAllowance({ Weight: lb * LB_KG }).Total, 9 + pay, `${lb} libre`);
  assert.equal(suggestAllowance().Total, 9);
  const s = pres({ Allowance: 16 }, { AllowanceParts: { Personal: 5, Fatigue: 11 }, AllowanceAnswers: { Personal: 5, Weight: 15 } });
  for (const x of [paket(s), kayit(s)]) { assert.deepEqual(x.AllowanceAnswers, { Personal: 5, Weight: 15 }); assert.equal(x.Settings.Allowance, 16); }
  assert.match(t("w.al.wt.source", {}, "tr"), /Tablo 11\.9, s\. 456/);
});
test("pay oranı girilmedi: boş ile bilerek 0 ayrılır, eski etütte onay belirler; ekran, paket, kayıt ve Excel", () => {
  const e = (Basis, entered, Allowance = 0) => koli({ Allowance, ...(entered === null ? {} : { AllowanceEntered: entered }) }, { Basis });
  for (const [basis, entered, pay, eksik] of [["pending", null, 0, true], ["", null, 0, true], ["confirmed", null, 0, false], ["confirmed", false, 0, true], ["pending", true, 0, false], ["pending", false, 12, false]])
    for (const s of [e(basis, entered, pay), paket(e(basis, entered, pay)), kayit(e(basis, entered, pay))]) {
      assert.equal(allowanceMissing(s), eksik, `${basis}/${entered}/${pay}`); yakin(top(s), pay ? 11.2 : 10, "hesap değişmez");
    }
  for (const lang of ["tr", "en"]) {
    assert.equal(satir(e("confirmed", false), lang, "x.sheet.summary", t("x.s.note", {}, lang))[1], t("al.missing", {}, lang));
    const bekleyen = reportSheets(e("pending", null), new Date(0), lang)[0].rows.filter((r) => [t("al.missingPending", {}, lang), t("al.missing", {}, lang), t("w.x.pending", {}, lang)].includes(r[1]));
    assert.deepEqual(bekleyen.map((r) => r[1]), [t("al.missingPending", {}, lang)], "iki satır değil, tek satır");
    assert.equal(satir(e("confirmed", true), lang, "x.sheet.summary", t("x.s.note", {}, lang)), undefined);
  }
});
test("kişisel ihtiyaç oranını kullanıcı yazar: %7 yazılınca kitaptaki tek sütun; eski etüdün ikinci sütunu okunur", () => {
  assert.equal(suggestAllowance({ Personal: 7, Posture: 1 }, false).Total, 13); assert.equal(suggestAllowance({ Personal: 5.5 }, false).Total, 9.5);
  const e = (Fatigue) => allowanceBreakdown(pres({ Allowance: 7 + Fatigue }, { AllowanceParts: { Personal: 7, Fatigue }, AllowanceAnswers: { Personal: 7, Posture: 1 } }));
  assert.deepEqual([e(6), e(8), e(7)].map((l) => l.reduce((s, x) => s + x.Value, 0)), [13, 15, 0]);
});
test("D. bekleme ayrı görünür: 40 = 30 + 10; parçalar ekrandaki üç basamaklı toplamı tutar; bekleme yoksa satır yok", () => {
  assert.deepEqual(splitTotal(analyzeSteps(bekle())), { Work: 30, Waiting: 10 });
  assert.equal(splitTotal(analyzeSteps(pres())), null);
  // 1,23467 ÷ 0,85 + 0,67867 = 2,13122; ayrı yuvarlansa 1,453 + 0,679 = 2,132 olurdu, ekranda 2,131 yazıyor
  const s = kur([[["Topla", 1.2345], ["Bekle", 0.6785]]], { Topla: "", Bekle: "Wait" }, { Allowance: 15, AllowanceMethod: "shift" });
  s.Observations = [["Topla", 1, 0, 1234], ["Bekle", 1, 1234, 1912], ["Topla", 2, 2000, 3235], ["Bekle", 2, 3235, 3914], ["Topla", 3, 4000, 5235], ["Bekle", 3, 5235, 5914]].map(([Step, Cycle, StartMs, EndMs]) => ({ Step, Cycle, StartMs, EndMs, Classification: "", Excluded: false }));
  assert.equal(top(s).toFixed(3), "2.131"); assert.deepEqual(splitTotal(analyzeSteps(s)), { Work: 1.452, Waiting: 0.679 });
  for (const lang of ["tr", "en"]) {
    assert.equal(satir(s, lang, "x.sheet.summary", t("x.o.work", {}, lang))[1], 1.452); assert.equal(satir(s, lang, "x.sheet.summary", t("x.o.wait", {}, lang))[1], 0.679);
    assert.equal(satir(s, lang, "x.sheet.calc", t("calc.wait", {}, lang))[9], 0.679);
    assert.equal(satir(pres(), lang, "x.sheet.summary", t("x.o.wait", {}, lang)), undefined);
  }
});
test("F. iş örneklemesi: ilk hedef 100 gözlem, hesaplanan daha büyükse o; metin kesin kural demez", () => {
  const orn = (n, k) => newStudy({ Name: "Ö", Code: "O", StudyType: "sampling", SampleError: 5, Categories: [{ Name: "Çalışıyor", Classification: "VA" }, { Name: "Bekliyor", Classification: "NVA" }],
    Samples: Array.from({ length: n }, (_, i) => ({ AtMs: i * 1000, Category: i < k ? "Bekliyor" : "Çalışıyor" })) });
  assert.equal(sampleGoal(analyzeSampling(orn(40, 2))), 100, "p = %5: formül 73 verir"); assert.equal(samplesLeft(orn(40, 2)), 60);
  assert.equal(sampleGoal(analyzeSampling(orn(40, 20))), 385, "p = %50: 1,96² × 0,25 ÷ 0,05² = 384,1");
  for (const k of ["w.s.few", "w.s.fewSame"]) assert.match(t(k, { min: 30, goal: 100, e: 9 }, "tr"), /30 gözlem yalnız kaba bir bakış.*100/);
});
const onayli = (s, at = "2026-12-24") => Object.assign(s, { Status: "approved", ApprovedBy: "M. Yıldız", ApprovedAt: at });
test("onaylı eski etüt: sayısı değiştiyse yeniden onay gerekir; kim, ne zaman, hangi sayı kaybolmaz", async () => {
  const eski = { Rule: null, Updated: "2026-12-25T10:00:00Z" }, once = { By: "M. Yıldız", At: "2026-12-24", Total: 68.2 };
  for (const x of [kayit(onayli(pres({}, eski))), paket(onayli(pres({}, eski)))]) {
    assert.deepEqual([x.Status, x.ApprovedBy, x.ApprovedAt, x.PriorApproval], ["reapprove", "", "", once]);
    x.Rule = RULE; x.Settings.Pace = 100; x.Status = ""; // etüt değişir, durum da değişir: önceki onay kalır
    for (const y of [kayit(x), paket(x)]) assert.deepEqual(y.PriorApproval, once);
    for (const lang of ["tr", "en"]) assert.deepEqual(["x.s.priorBy", "x.s.priorAt", "x.s.priorTotal"].map((k) => satir(x, lang, "x.sheet.summary", t(k, {}, lang))[1]), ["M. Yıldız", "2026-12-24", 68.2]);
  }
  const ayni = onayli(kur([[["Topla", 10]], [["Topla", 10]]], { Topla: "" }, {}, eski));
  assert.deepEqual([kayit(ayni).Status, kayit(ayni).ApprovedBy, kayit(ayni).PriorApproval, paket(ayni).Status], ["approved", "M. Yıldız", null, "approved"]);
  assert.equal(kayit(onayli(pres())).Status, "approved", "bugünkü kuralla onaylanmış");
  assert.equal(kayit(onayli(pres({}, { Rule: 2 }))).PriorApproval.Total, 68.2);
  const r = await readBackup(makeBackup([onayli(pres({}, eski))]).bytes, [kayit(onayli(pres({}, eski)))]); assert.deepEqual([r.add.length, r.same], [0, 1]);
});
test("onaylı eski etüt: onaylanan sayı bilinemiyorsa uydurulmaz", () => {
  // 3 çevrimde üçer etiket + pres: 0. kural 1 kez, 1-2. kural 3 kez sayar. Onay 20 Aralık'ta, etüt sonra 2. kuralla kaydedilmiş.
  const s = kur(Array(3).fill([["Etiketle", 2], ["Etiketle", 2], ["Etiketle", 2], ["Pres", 40]]), { Etiketle: "", Pres: "Machine" }, { Allowance: 10 });
  assert.equal(kayit(onayli({ ...s, Rule: 2 }, "2026-12-20")).PriorApproval.Total, null);
  assert.equal(kayit(onayli({ ...s, Rule: 2 }, "2026-12-25")).PriorApproval.Total, 50.6);
  const x = kayit(onayli({ ...s, Rule: null, Updated: "2026-12-20T10:00:00Z" }, "2026-12-20")); assert.equal(x.PriorApproval.Total, 46.2);
  assert.equal(satir(kayit(onayli({ ...s, Rule: 2 }, "2026-12-20")), "tr", "x.sheet.summary", t("x.s.priorTotal", {}, "tr"))[1], t("prior.unknown", {}, "tr"));
  for (const v of ["x", [], { By: 5 }, { Total: -1 }]) assert.equal(kayit({ ...s, PriorApproval: v }).PriorApproval, null);
});
test("unutulan kayıt ve yarım son çevrim birlikte ya da ayrı: hep 26 (denetimde 23,0 çıkıyordu)", () => {
  const tam = [["Al", 10], ["Etiketle", 2], ["Etiketle", 2], ["Etiketle", 2], ["Paketle", 10]], unut = tam.slice(0, 4), yarim = tam.slice(0, 2), tur = { Al: "", Etiketle: "", Paketle: "" };
  yakin(top(kur([tam, tam, tam, unut, tam, tam, tam, yarim], tur)), 26);
  yakin(top(kur([...Array(7).fill(tam), yarim], tur)), 26); yakin(top(kur([tam, tam, tam, unut, ...Array(4).fill(tam)], tur)), 26);
  yakin(top(kur([tam, unut, tam, yarim], tur)), 26, "4 çevrim: üç etiketten biri yapıştırılmışken kesildi");
  // Ortadaki adımı son çevrimde olmayan ama sonrası yapılmış çevrim yarım sayılmaz: seyrek adım 8 çevrimin 6'sında
  const seyrekle = (n) => [["Al", 10], ...(n % 4 ? [["Kontrol", 4]] : []), ["Paketle", 10]];
  assert.deepEqual(incompleteCycles(kur([1, 2, 3, 4, 5, 6, 7, 8].map(seyrekle), { Al: "", Kontrol: "", Paketle: "" })), []);
});
test("iki çevrimden sıklık anlaşılamaz: hangi çevrimde görülürse görülsün bölünmez, bilgi çıkar", () => {
  const tam = [["Al", 10], ["Kontrol", 18], ["Kapat", 5]], ara = [["Al", 10], ["Kapat", 5]], tur = { Al: "", Kontrol: "", Kapat: "" };
  yakin(top(kur([tam, ara], tur)), 33); yakin(top(kur([ara, tam], tur)), 33); assert.equal(bul(kur([ara, tam], tur), "Kontrol").SeenAs, "two");
  yakin(top(kur([[["Al", 10], ["Kontrol", 18]], [["Al", 10]]], tur)), 28);
  yakin(top(kur([[["Al", 10]], [["Al", 10], ["Kontrol", 18]]], tur)), 28);
});
test("iki çevrimde ve yalnız yarım çevrimde görülen işte satır hep çıkar; hesap değişmez", () => {
  const I = ["İş", 10], K = ["Kontrol", 20], tur = { İş: "", Kontrol: "" }, as = (s) => bul(s, "Kontrol").SeenAs;
  for (const [cev, beklenen, tek, k] of [[[[I, K], [I]], 30, "two", "1/2"], [[[I], [I, K]], 30, "two", "1/2"], [[[K, I], [I]], 30, "two", "1/2"], [[[I], [K, I]], 30, "two", "1/2"]]) {
    const s = kur(cev, tur); yakin(top(s), beklenen); assert.equal(as(s), tek); assert.equal(`${bul(s, "Kontrol").Seen}/${bul(s, "Kontrol").OutOf}`, k);
    s.Frequency.set("Kontrol", 1); yakin(top(s), beklenen); assert.equal(as(s), "one"); s.Frequency.set("Kontrol", 5); yakin(top(s), 14); assert.equal(as(s), "manual");
  }
  // Son çevrim yarım (Kapat'tan önce kesildi), kontrol yalnız orada görüldü
  const son = (n) => { const s = kur([[I, ["Kapat", 5]], [I, ["Kapat", 5]], [I, ["Kapat", 5]], [I, K]], { ...tur, Kapat: "" }); if (n) s.Frequency.set("Kontrol", n); return s; };
  yakin(top(son()), 35); assert.equal(as(son()), "cut"); assert.equal(as(son(1)), "one"); yakin(top(son(4)), 20); assert.equal(as(son(4)), "manual");
  assert.equal(as(kur([[I, K], [I, K]], tur)), null); assert.equal(as(kur([[I, K]], tur)), null);
  for (const lang of ["tr", "en"]) assert.notEqual(t("seen.cut", {}, lang), "seen.cut");
});
test("iki çevrimde bir yapılan iş: 4-30 çevrim, iki başlangıç, iş çevrimin sonunda ya da başında; tam olan son çevrim yarım sayılmaz", () => {
  for (const sonda of [true, false]) for (let n = 4; n <= 30; n++) for (const faz of [0, 1]) {
    const kac = Array.from({ length: n }, (_, i) => i).filter((i) => i % 2 === faz).length;
    const s = kur(Array.from({ length: n }, (_, i) => (i % 2 !== faz ? [["İş", 10]] : sonda ? [["İş", 10], ["Kontrol", 20]] : [["Kontrol", 20], ["İş", 10]])), { İş: "", Kontrol: "" }), r = bul(s, "Kontrol");
    yakin(top(s), 10 + 20 * kac / n, `${n} çevrim, faz ${faz}, ${sonda ? "sonda" : "başta"}`); assert.deepEqual([r.SeenAs, r.Seen, r.OutOf], ["split", kac, n]); assert.deepEqual(incompleteCycles(s), []);
  }
});
// Birden çok operatör: her dizi bir video, "+" kontrollü çevrim. Dönen: toplam, yazılan satır, görüldüğü çevrim
const videolu = (diziler, sonda = true) => {
  const Observations = []; let Cycle = 0;
  diziler.forEach((dizi, v) => { let at = v * CLIP_MS; for (const x of dizi) { Cycle++; for (const [Step, sn] of x === "-" ? [["İş", 10]] : sonda ? [["İş", 10], ["Kontrol", 20]] : [["Kontrol", 20], ["İş", 10]]) Observations.push({ Step, Cycle, StartMs: at, EndMs: (at += sn * 1000), Classification: "", Excluded: false }); } });
  const s = { ...kur([], { İş: "", Kontrol: "" }), Observations }, r = bul(s, "Kontrol"); return [Math.round(top(s) * 1000) / 1000, r.SeenAs, r.SeenAs && `${r.Seen}/${r.OutOf}`];
};
// C#'ta aynı liste: ExtraChecks "sıra her videoda ayrı"
const SIRA = [["+-+-|+-+-", 20, "split", "4/8"], ["+-+-|-+-+", 20, "split", "4/8"], ["+-+|+-+", 23.333, "split", "4/6"], ["+-+|+-+|+-+", 23.333, "split", "6/9"], ["+-+-|+-+", 21.429, "split", "4/7"], ["+-|+-+-", 20, "split", "3/6"], ["+-|-+|+-", 20, "split", "3/6"],
  ["+-|+-", 30, "two", "2/4"], ["+-|+-|+-", 30, "two", "3/6"], ["+-+", 30, "assumed", "2/3"], ["+-+|+|+|+", 30, "assumed", "5/6"], ["+-+|+++", 30, "assumed", "5/6"], ["++++|+++-", 30, null, null], ["+++-|+++-", 30, null, null],
  ["+--++", 30, "assumed", "3/5"], ["--+++", 30, "assumed", "3/5"], ["+-+-++-+", 30, "assumed", "5/8"]];
test("sıra her videoda ayrı bakılır; düzensiz eksik kayıt, tek kanıt ve yarım kalan çekimler iki çevrimde bir sayılmaz", () => {
  for (const [dizi, ...beklenen] of SIRA) for (const sonda of [true, false]) if (sonda || !["++++|+++-", "+++-|+++-"].includes(dizi)) assert.deepEqual(videolu(dizi.split("|"), sonda), beklenen, `${dizi} ${sonda ? "sonda" : "başta"}`);
  for (let op = 2; op <= 3; op++) for (let n = 3; n <= 12; n++) for (let faz = 0; faz < 1 << op; faz++) for (const sonda of [true, false]) {
    const d = Array.from({ length: op }, (_, o) => Array.from({ length: n }, (_, i) => (i % 2 === ((faz >> o) & 1) ? "+" : "-")).join("")), kac = d.join("").split("+").length - 1;
    assert.equal(videolu(d, sonda)[0], Math.round((10 + 20 * kac / (op * n)) * 1000) / 1000, d.join("|"));
  }
});
test("ölçüm hatası olan çevrim sırayı bozmaz: yapılıp yapılmadığı bilinmez", () => {
  const s = kur([1, 0, 2, 0, 1, 0, 1].map((x) => (x === 0 ? [["İş", 10]] : [["İş", 10], ["Kontrol", 20]])), { İş: "", Kontrol: "" });
  setRecordMark(s.Observations.find((o) => o.Cycle === 3 && o.Step === "Kontrol"), "error"); const r = bul(s, "Kontrol"); assert.deepEqual([r.SeenAs, r.Seen, r.OutOf], ["split", 3, 6]); yakin(top(s), 20);
});
test("sonucu değiştiren her nedenin payı yazılır, toplamı farkı tutar", () => {
  const eski = { Rule: null, Updated: "2026-12-25T10:00:00Z" };
  assert.deepEqual(resultChange(bekle({ Pace: 110, Allowance: 10 }, eski)).Parts, [-1.1, -1]);
  // Tek çevrim: üç etiket (+4 × 1,21) ve pres (−4): iki ters yönlü neden
  const s = kur([[["Etiketle", 2], ["Etiketle", 2], ["Etiketle", 2], ["Pres", 40]]], { Etiketle: "", Pres: "Machine" }, { Pace: 110, Allowance: 10 }, eski), c = resultChange(s);
  assert.deepEqual([c.Why, c.Parts], [[2, 4], [4.84, -4]]);
  yakin(c.Parts.reduce((a, b) => a + b, 0), shown(shown(c.After) - shown(c.Before)));
});
test("üç basamağa yuvarlama Windows ile aynı: 13,839499999999999 → 13,84; Özet'te 3,5 sayı hücresidir", () => {
  assert.equal(shown(13.839499999999999), 13.84); assert.equal(shown(2.1312), 2.131);
  const s = kur(Array.from({ length: 7 }, (_, i) => [["İş", 10], ...(i === 1 || i === 4 ? [["Kontrol", 20]] : []), ["Koy", 5]]), { İş: "", Kontrol: "", Koy: "" });
  for (const lang of ["tr", "en"]) assert.ok(satir(s, lang, "x.sheet.summary", "Kontrol").includes(3.5) && satir(s, lang, "x.sheet.steps", "Kontrol").includes(3.5), lang);
});
test("eski sürümde kaydedilmiş dosya elle yazılan tekrarı ya da makine payını düşürmüşse söylenir", () => {
  const s = koli(); s.StepTimes.set("Etiketle", 1);
  const eskiden = () => { const p = JSON.parse(exportPackage(s)); delete p.StepTimes; delete p.Rule; return importPackage(new TextEncoder().encode(JSON.stringify(p))); };
  assert.equal(losesNewFields(s, eskiden()), true); assert.equal(losesNewFields(koli(), eskiden()), false); assert.equal(losesNewFields(s, paket(s)), false);
  assert.equal(losesNewFields(pres({ MachineRate: 5 }), { ...pres(), Rule: null }), true);
  for (const lang of ["tr", "en"]) assert.notEqual(t("import.oldVersion", {}, lang), "import.oldVersion");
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
