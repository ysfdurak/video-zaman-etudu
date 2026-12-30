// Shared/ek-alanlar.json üretir: v1.5–v1.7 (masaüstü v2) isteğe bağlı alanları taşıyan paket ve beklenen sonuçlar.
// Kaynak tarayıcı çekirdeğidir (Web/js/core.js); C# tarafı (Checks/V2Checks.cs) aynı dosyayı okuyup aynı sonuçları bulmalıdır.
// Çalıştırma: node Tools/EkAlanlar/uret.mjs   (Web/tests/v2-ortak.test.mjs dosyanın güncel olduğunu denetler)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  importPackage, exportPackage, analyzeSteps, analyzeCycles, inProcessOrder, cycleSpread, totalStandard,
  compareStudies, requiredObservations, deriveSteps, stepOrder, matchingParts, newStudy, copySteps, newSettings, classShares, paceWarnings,
  suggestAllowance, cleanAllowanceAnswers, allowanceBreakdown, recordAt, overlappingRecord, parseTime,
  observerAgreement, RULE, editableCycleMax, freeCode, sameName, measureScope
} from "../../Web/js/core.js";
import { outliers, histogram, lineBalance, autoBalance, taktCheck, standardWork, improvements, analyzeSampling, stepFrame, normalInv } from "../../Web/js/advanced.js";

const root = new URL("../../", import.meta.url);
const enc = new TextEncoder();
const demoBytes = () => new Uint8Array(readFileSync(new URL("demo/sentetik-depo-etudu.vzetud", root)));

export function build() {
  const st = importPackage(demoBytes());
  st.Rule = RULE; // ekranda açılan etüt gibi: onay bugünkü kuralla verilmiştir
  st.Steps = [
    { Name: "Hazırlık", Classification: "SVA", Note: "kutu masaya konunca biter", Type: "Manual", Station: "1", FrameMs: 1500 },
    { Name: "Toplama", Classification: "VA", Type: "Walk", Station: "1", Waste: "Motion", Idea: "rafı tezgâha yaklaştır" },
    { Name: "Tarama", Classification: "SVA", Type: "Machine", Station: "2" },
    { Name: "Paketleme", Classification: "VA", Note: "bant kesilince biter", Station: "2" },
    { Name: "Bekleme", Classification: "NVA", Type: "Wait", Waste: "Waiting" },
    { Name: "Seyrek kontrol", Classification: "SVA", Station: "3" }
  ];
  st.Info = { Operator: "A. Kaya", Station: "Hat 2", Shift: "Gündüz", Date: "2026-11-15" };
  st.StepPace = new Map([["Toplama", 95], ["Paketleme", 120]]);
  st.Takt = 18.5;
  st.Settings = { ...st.Settings, Allowance: 12.5 };
  st.AllowanceParts = { Personal: 5, Fatigue: 4.5, Delay: 3 };
  // v1.9: modüller, durum ve onay
  st.Modules = ["Balance", "Cards"]; st.Status = "approved"; st.ApprovedBy = "M. Yıldız"; st.ApprovedAt = "2026-11-16";
  st.Observations = st.Observations.map((o, i) => (i === 4 ? { ...o, Note: "forklift bekledi" } : i === 7 ? { ...o, Note: "barkod okunmadı" } : i === 1 ? { ...o, Rating: 105 } : i === 6 ? { ...o, Rating: 90 } : o));
  // v1.8: aykırı değer için Toplama'ya üç kayıt daha (biri çok uzun).
  st.Observations.push(
    { StartMs: 36000, EndMs: 41000, Step: "Toplama", Classification: "VA", Excluded: false, Cycle: 4 },
    { StartMs: 41000, EndMs: 46200, Step: "Toplama", Classification: "VA", Excluded: false, Cycle: 5, Rating: 110 },
    { StartMs: 46200, EndMs: 60200, Step: "Toplama", Classification: "VA", Excluded: false, Cycle: 6 });
  const text = exportPackage(st);
  const study = importPackage(enc.encode(text));
  const rows = inProcessOrder(study, analyzeSteps(study));
  const spread = cycleSpread(analyzeCycles(study));
  const plain = importPackage(demoBytes());
  const cmp = compareStudies(plain, study);
  return {
    Note: "Tools/EkAlanlar/uret.mjs üretir. Kaynak: Web/js/core.js. C#: Checks/V2Checks.cs.",
    Package: text,
    Expected: {
      ProcessOrder: rows.map((r) => r.Step),
      Steps: rows.map((r) => ({ Step: r.Step, Pace: r.Pace, Normal: r.Normal, Standard: r.Standard, Contribution: r.Contribution, Sufficiency: r.Sufficiency,
        Required: r.Sufficiency === "Yetersiz" ? requiredObservations(r, study.Settings) : null })),
      Total: totalStandard(rows).Total,
      Incomplete: totalStandard(rows).Incomplete,
      Spread: { Mean: spread.Mean, Deviation: spread.Deviation, Variation: spread.Variation, Outliers: spread.Rows.filter((c) => c.Outlier).map((c) => c.Cycle) },
      Compare: { Before: cmp.Before, After: cmp.After, Diff: cmp.Diff, DiffPercent: cmp.DiffPercent,
        Rows: cmp.Rows.map((r) => ({ Step: r.Step, Before: r.Before, After: r.After })) },
      DerivedSteps: deriveSteps(plain).map((x) => ({ Name: x.Name, Classification: x.Classification })),
      PlainOrder: stepOrder(plain),
      Parts: matchingParts(study.AllowanceParts, study.Settings.Allowance),
      Notes: study.Observations.filter((o) => o.Note).map((o) => ({ StartMs: o.StartMs, Note: o.Note })),
      // v1.8
      Ratings: study.Observations.filter((o) => o.Rating).map((o) => ({ StartMs: o.StartMs, Rating: o.Rating })),
      Outliers: outliers(study).map((x) => ({ Step: x.Step, Q1: x.Q1, Q3: x.Q3, Low: x.Low, High: x.High, StartMs: x.Rows.map((o) => o.StartMs) })),
      Histogram: histogram(study, "Toplama"),
      Balance: (({ Stations, Unassigned, ...rest }) => ({ ...rest, Stations: Stations.map((s) => ({ Station: s.Station, Load: s.Load, Steps: s.Steps.map((x) => x.Step) })), Unassigned: Unassigned.map((x) => x.Step) }))(lineBalance(study)),
      AutoBalance: Object.fromEntries(autoBalance(study, 10)),
      StandardWork: standardWork(study),
      Improvements: improvements(study),
      Frames: Object.fromEntries(stepOrder(study).map((s) => [s, stepFrame(study, s)])),
      // v1.9
      Modules: study.Modules, Status: study.Status, ApprovedBy: study.ApprovedBy, ApprovedAt: study.ApprovedAt,
      CopiedSteps: copySteps(study)
    },
    Gozlemci: gozlemci(),
    AdEslestirme: adEslestirme(),
    Sampling: sampling(),
    V23: v23(),
    Kayit: kayit(),
    Yontem: yontem(),
    PayOnerisi: payOnerisi()
  };
}

/**
 * v2.3: eşzamanlı (iç iş) adım ve pay yöntemi. Demo paketinde Tarama eşzamanlıdır; burada pay yöntemi
 * "normal" (× (1 + p)) seçilir, istasyon ve israf eklenir. Legacy: paketten pay yöntemi alanı çıkarılır (alan yok → ÷ (1 − p));
 * C# (Checks/V2Checks.cs › V23Shared) aynı çıkarmayı yapar.
 */
function v23() {
  const st = importPackage(demoBytes());
  st.Settings = { ...st.Settings, AllowanceMethod: "normal" };
  st.Steps = st.Steps.map((x) => ({ ...x, ...({ "Hazırlık": { Station: "1" }, "Toplama": { Station: "1" }, "Tarama": { Station: "1", Waste: "Overprocessing" }, "Paketleme": { Station: "2" }, "Seyrek kontrol": { Station: "2" } }[x.Name] ?? {}) }));
  st.Takt = 12;
  const text = exportPackage(st);
  const study = importPackage(enc.encode(text));
  const rows = inProcessOrder(study, analyzeSteps(study));
  const total = totalStandard(rows);
  const legacy = importPackage(enc.encode(text.replace(',"AllowanceMethod":"normal"', "")));
  const legacyTotal = totalStandard(analyzeSteps(legacy));
  return {
    Package: text,
    Expected: {
      AllowanceMethod: study.Settings.AllowanceMethod,
      Steps: rows.map((r) => ({ Step: r.Step, Standard: r.Standard, Contribution: r.Contribution, Concurrent: r.Concurrent })),
      Total: total.Total, Concurrent: total.Concurrent, Incomplete: total.Incomplete,
      Cycles: analyzeCycles(study),
      Balance: (({ Stations, Unassigned, ...rest }) => ({ ...rest, Stations: Stations.map((x) => ({ Station: x.Station, Load: x.Load, Steps: x.Steps.map((y) => y.Step) })), Unassigned: Unassigned.map((y) => y.Step) }))(lineBalance(study)),
      AutoBalance: Object.fromEntries(autoBalance(study, 10)),
      StandardWork: standardWork(study),
      Improvements: improvements(study),
      Legacy: { AllowanceMethod: legacy.Settings.AllowanceMethod ?? null, Total: legacyTotal.Total, Concurrent: legacyTotal.Concurrent }
    }
  };
}

/**
 * v1.13.4 / Windows v2.5.3: yöntem uygunluğu denetimi (H grubu, 17 Aralık 2026).
 *  Repeated: 10, 10, 12, 12, 12, 13 sn → "lowest" kuralı 10 sn (Rother ve Harris 2001), alanı yoksa v1.13.3 kuralı 12 sn (mod).
 *  Machine: Yükle 10 (el) + Pres 40 (makine) + Boşalt 10 (el), %15 × (1 + p), takt 30 → operatör 23 sn, 1 operatör; Pres taktı aşar.
 *  Shares: demo; eşzamanlı Tarama ev sahibi Toplama'nın içinde bir kez sayılır (Hines ve Rich 1997).
 *  Pace: genel 160, adım temposu 40 ve 120, bir kayıt puanı 200 → ölçek dışı uyarıları (Niebel ve Freivalds 2009, s. 362).
 */
function yontem() {
  const one = (ms, step, cycle, extra = {}) => ({ StartMs: ms[0], EndMs: ms[1], Step: step, Classification: "", Excluded: false, Cycle: cycle, ...extra });
  const durations = [10000, 10000, 12000, 12000, 12000, 13000];
  let at = 0;
  const rep = newStudy({ Name: "Tekrar", Code: "H5-2", Video: "a.mp4",
    Observations: durations.map((d, i) => { const o = one([at, at + d], "A", i + 1); at += d; return o; }) });
  rep.Settings = { ...newSettings(), RepeatedLow: true, RepeatedRule: "lowest" };
  const repText = exportPackage(rep);
  const repStudy = importPackage(enc.encode(repText));
  const modeStudy = importPackage(enc.encode(repText.replace(',"RepeatedRule":"lowest"', "")));
  const row = (st) => (({ Base, Method, Sufficiency }) => ({ Base, Method, Sufficiency }))(analyzeSteps(st)[0]);

  const obs = [];
  for (let c = 1; c <= 10; c++) {
    const b = (c - 1) * 60000;
    obs.push(one([b, b + 10000], "Yükle", c), one([b + 10000, b + 50000], "Pres", c), one([b + 50000, b + 60000], "Boşalt", c));
  }
  const mc = newStudy({ Name: "Pres", Code: "H1-1", Video: "b.mp4", Observations: obs, Takt: 30,
    Steps: [{ Name: "Yükle", Classification: "VA", Station: "1" }, { Name: "Pres", Classification: "VA", Type: "Machine", Station: "1" }, { Name: "Boşalt", Classification: "SVA", Station: "1" }] });
  mc.Settings = { ...newSettings(), Allowance: 15, AllowanceMethod: "normal" };
  const mcText = exportPackage(mc);
  const mcStudy = importPackage(enc.encode(mcText));
  const b = lineBalance(mcStudy);
  const tc = taktCheck(mcStudy, inProcessOrder(mcStudy, analyzeSteps(mcStudy)));

  const shares = importPackage(demoBytes());
  const pace = importPackage(demoBytes());
  pace.Settings = { ...pace.Settings, Pace: 160 };
  pace.StepPace = new Map([["Toplama", 40], ["Paketleme", 120]]);
  pace.Observations = pace.Observations.map((o, i) => (i === 1 ? { ...o, Rating: 200 } : o));
  const paceText = exportPackage(pace);
  const pw = paceWarnings(importPackage(enc.encode(paceText)));
  return {
    Repeated: { Package: repText, Lowest: row(repStudy), Mode: row(modeStudy) },
    Machine: { Package: mcText,
      Balance: { Total: b.Total, MachineTotal: b.MachineTotal, MinOperators: b.MinOperators, OverTakt: b.OverTakt, MachineOverTakt: b.MachineOverTakt,
        Stations: b.Stations.map((x) => ({ Station: x.Station, Load: x.Load, MachineLoad: x.MachineLoad, Machine: x.Steps.filter((y) => y.Machine).map((y) => y.Step) })) },
      Takt: { Operator: tc.Operator, Load: tc.Load, Operators: tc.Operators, MachineOver: tc.MachineOver },
      AutoBalance: Object.fromEntries(autoBalance(mcStudy, 15)), StandardWorkOperator: standardWork(mcStudy).Operator },
    Shares: classShares(shares),
    Pace: { Package: paceText, General: pw.General, OverMax: pw.OverMax, Steps: pw.Steps, Records: pw.Records }
  };
}

/**
 * v1.14 / Windows v2.6: ILO pay önerisi (yöntem uygunluğu kararları, 17 Aralık 2026).
 *  Cases: cevaplar → toplam ve kalemler (kişisel ihtiyaç sütunu, duruş, yük); C# SuggestAllowance aynısını bulmalı.
 *  v1.14.1: zihinsel yük ve usandırıcılık soru değil; cevaplarda gelirse yok sayılır (Legacy: v1.14.0 paketi).
 *  Applied: demo + "Bu oranı yaz" (ikinci sütun, tekrarlı depo işi) → paket AllowanceAnswers taşır; C# aynı metinle yazar.
 *  Dirty: cevaplarda bozuk değerler; temizlenmiş hâli.
 */
function payOnerisi() {
  const cases = [
    {}, { Personal: 7 }, { Personal: 7, Posture: 1 }, { Personal: 5, Posture: 1 },
    { Posture: 1, Weight: 8 }, { Personal: 7, Posture: 1, Weight: 8 }, { Personal: 7, Posture: 1, Weight: 8, MentalStrain: 2, Tediousness: 2 },
    { Personal: 7, Posture: 3, Monotony: 2 }, { Personal: 7, Weight: 25 }, { Personal: 5, Weight: 40, Light: 2, Noise: 1, Attention: 1 },
    { Personal: 7, Posture: 2, Weight: 12.5, Light: 1, Noise: 2, Attention: 2, Monotony: 1 }
  ].map((answers) => ({ Answers: answers, Expected: suggestAllowance(answers) }));
  const st = importPackage(demoBytes());
  const answers = { Personal: 7, Posture: 1, Weight: 8, Monotony: 1 };
  const s = suggestAllowance(answers);
  st.Settings = { ...st.Settings, Allowance: s.Total };
  st.AllowanceParts = { Personal: s.Personal, Fatigue: s.Fatigue };
  st.AllowanceAnswers = cleanAllowanceAnswers(answers);
  const text = exportPackage(st);
  const dirty = { Personal: 5, Posture: 9, Noise: -1, Light: 1.5, MentalStrain: 3, Foo: 1, Weight: 5000, Tediousness: 2, Attention: 2 };
  return {
    Cases: cases,
    Applied: { Package: text, Breakdown: allowanceBreakdown(importPackage(enc.encode(text))), Total: totalStandard(analyzeSteps(importPackage(enc.encode(text)))).Total },
    Dirty: { Input: dirty, Clean: cleanAllowanceAnswers(dirty) },
    Legacy: { Package: text.replace('"Monotony":1}', '"Monotony":1,"MentalStrain":2,"Tediousness":2}') }
  };
}

/**
 * v2.7.5 (Windows) = v1.8 ve v2.3 (tarayıcı): üst üste kayıt ve kayıt düzenleyicide konum (VZE-02, 24 Aralık 2026).
 * Index: bulunan kaydın Observations'taki sırası, yoksa null. Ms: okunan konum, geçersizse null.
 */
function kayit() {
  const R = (StartMs, EndMs, Step, Cycle = 1) => ({ StartMs, EndMs, Step, Classification: "", Excluded: false, Cycle });
  const obs = [R(7000, 9000, "Paketleme"), R(2000, 7000, "Toplama"), R(5000, 7000, "Tarama"), R(12000, 15000, "Toplama", 2)];
  const no = (o) => (o ? obs.indexOf(o) : null), inner = ["Tarama"];
  const at = [[1999, []], [2000, []], [6000, []], [6000, ["Toplama"]], [6000, ["Toplama", "Tarama"]], [7000, inner], [9000, []], [12500, inner], [15000, []]];
  const ust = [[0, 2000, []], [0, 2001, []], [9000, 12000, []], [8000, 13000, []], [6000, 6500, inner], [6500, 7000, ["Toplama"]], [6500, 7000, ["Toplama", "Tarama"]], [14999, 20000, []], [15000, 20000, []]];
  const metin = ["24,5", "24.5", "0:24,500", "0:24.500", "1:02:03,25", "00:00:12.000", " 7 ", "90", "0", ",5", "1:60", "1:75:00", "", "abc", "-3", "1:-2", "1::2", "1:2:3:4", "12,", "1 2"];
  const oku = (x) => { try { return parseTime(x, "Başlangıç"); } catch { return null; } };
  return {
    Observations: obs,
    At: at.map(([Ms, Skip]) => ({ Ms, Skip, Index: no(recordAt(obs, Ms, new Set(Skip))) })),
    Overlap: ust.map(([A, B, Skip]) => ({ A, B, Skip, Index: no(overlappingRecord(obs, A, B, new Set(Skip))) })),
    Time: metin.map((Text) => ({ Text, Ms: oku(Text) }))
  };
}

/**
 * v2.8.0 (Windows) = v1.10 (tarayıcı): iki gözlemci karşılaştırması, düzeltmede çevrim sınırı, boş etüt kodu.
 * Cases: iki paket, sınırlar ve observerAgreement sonucu. C# karşılığı: Core/Observers.cs, StudyRules.EditableCycleMax ve FreeCode.
 */
function gozlemci() {
  const R = (StartMs, EndMs, Step, Cycle = 1, ek = {}) => ({ StartMs, EndMs, Step, Classification: "", Excluded: false, Cycle, ...ek });
  const etut = (Code, Steps, Observations, Video = "hat.mp4") => {
    const st = newStudy({ Name: "Hat", Code, Video }); st.Steps = Steps; st.Observations = Observations; return st;
  };
  const S = (Name, Note) => ({ Name, Classification: "VA", ...(Note ? { Note } : {}) });
  const demo = importPackage(demoBytes()), gec = importPackage(demoBytes()), ilk = deriveSteps(gec)[0].Name;
  gec.Observations = gec.Observations.map((o) => (o.Step === ilk ? { ...o, EndMs: o.EndMs + 700 } : o));
  const a = etut("A", [S("Al", "kutu ele alınınca"), S("Koy", "el çekilince"), S("Tara")],
    [R(0, 2000, "Al"), R(2000, 5000, "Koy"), R(5000, 6000, "Tara"), R(6000, 8100, "Al", 2), R(8100, 11000, "Koy", 2), R(11000, 11900, "Tara", 2, { Excluded: true })]);
  const ciftler = [
    [demo, demo, 500, 5], [demo, gec, 500, 5], [demo, gec, 800, 50],
    // ad yazımı farklı, tanım farklı, B'de fazladan ölçüm ve A'da olmayan adım, eksik ikinci çevrim
    [a, etut("B", [S("AL", "kutu kalkınca"), S("Koy", "el çekilince"), S("Etiketle", "etiket yapışınca")],
      [R(100, 2600, "AL"), R(2600, 5050, "Koy"), R(5100, 5600, "koy"), R(5600, 7000, "Etiketle"), R(6050, 8100, "Al", 3), R(8100, 9000, "Koy", 2, { Excluded: true })], "başka.mp4"), 500, 5],
    [a, etut("BOŞ", [S("Al")], []), 500, 5],
    // adım listesi yok: sıra ve tanım ölçümlerden çıkar; aynı çevrimde aynı adım iki kez
    [etut("C", [], [R(4000, 5000, "Koy"), R(0, 1000, "Al"), R(1000, 2000, "Koy"), R(2000, 4000, "Al")]), etut("D", [], [R(0, 1500, "Al"), R(1500, 2000, "Koy"), R(2000, 4000, "Al"), R(4000, 5000, "Koy")]), 500, 5]
  ].map(([x, y, tolMs, tolPct]) => {
    const A = exportPackage(x), B = exportPackage(y);
    return { A, B, TolMs: tolMs, TolPct: tolPct, Expected: observerAgreement(importPackage(enc.encode(A)), importPackage(enc.encode(B)), { tolMs, tolPct }) };
  });
  const kodlar = ["PW-03", "PW-03 (2)", "PW-04"].map((Code) => ({ Code }));
  return {
    Cases: ciftler,
    CycleMax: [[], [1], [3, 1, 2], [7]].map((c) => ({ Cycles: c, Max: editableCycleMax(c.map((Cycle) => ({ Cycle }))) })),
    FreeCode: ["PW-03", "PW-04", "YENİ"].map((Code) => ({ Code, Existing: kodlar.map((k) => k.Code), Free: freeCode(Code, kodlar) }))
  };
}

/** Ad eşleştirme (K3 "Harf", 27 Aralık 2026): KİL adımı KIL ile birleşip önce/sonra karşılaştırmasından düşüyordu. Ayni ve Farkli elle yazıldı. */
function adEslestirme() {
  const Ayni = [["PICKING", "Picking"], ["KIRMA", "Kırma"], ["KIRMA", "kırma"], ["kil", "KİL"], ["kıl", "KIL"], ["Kil", "KIL"], ["ISI", "ısı"], ["IST-01", "ist-01"], ["İST-01", "ist-01"], ["IZMIR", "İzmir"],
    ["ISTANBUL", "İstanbul"], ["IREM", "İrem"], ["KAPI KILIDI", "Kapı kilidi"], ["ILIK DIKIM", "Ilık dikim"], ["DİKİM", "Dikim"], ["DIKIM", "Dikim"], [" Toplama ", "toplama"], ["PAKETLEME", "Paketleme"], ["ÖLÇÜM", "ölçüm"],
    ["ŞERİT ÇEKME", "Şerit çekme"], ["SERIT KESIMI", "Serit kesimi"], ["Etiket Basma", "ETİKET BASMA"], ["ETIKET BASMA", "Etiket Basma"], ["Fırın", "FIRIN"], ["Isıtma", "ISITMA"], ["ISITMA", "ısıtma"], ["İşleme", "İŞLEME"], ["IŞLEME", "İşleme"],
    ["PIN 2", "Pin 2"], ["pin 2", "PIN 2"], ["PİN 2", "pin 2"], ["Vida Sıkma", "VIDA SIKMA"], ["VİDA SIKMA", "Vida Sıkma"], ["Çivi", "ÇİVİ"], ["ÇIVI", "Çivi"], ["Sıvı dolum", "SIVI DOLUM"], ["LIFT", "lift"], ["Lift", "LIFT"],
    ["İniş", "İNİŞ"], ["Bitiş", "BİTİŞ"], ["BITIŞ", "Bitiş"], ["Kılıf", "KILIF"]];
  const Farkli = [["KIL", "KİL"], ["kıl", "kil"], ["sır", "sir"], ["SIR", "SİR"], ["SIK", "SİK"], ["Sık", "Sik"], ["Isıl", "İsil"], ["ılık", "ilik"], ["ILIK", "İLİK"], ["Ilık", "İlik"], ["kın", "kin"], ["KIN", "KİN"], ["dız", "diz"], ["DIZ", "DİZ"],
    ["TIP", "TİP"], ["tıp", "tip"], ["Tıp", "Tip"], ["PIS", "PİS"], ["pıs", "pis"], ["Ali SIK", "Ali SİK"], ["Ilgın", "İlgin"], ["KIT 1", "KİT 1"], ["Kıt 1", "Kit 1"], ["AKIL", "AKİL"], ["akıl", "akil"], ["KIR", "KİR"], ["kır", "kir"],
    ["Ege", "Eğe"], ["Koç", "Köç"], ["Ol", "Öl"], ["Pick", "Pack"], ["KIL 1", "KIL 2"], ["KIL", "KILL"], ["Al-koy", "Al koy"], ["Çit", "Cit"], ["ASI", "ASİ"], ["ası", "asi"], ["BIT", "BİT"], ["bıt", "bit"], ["YIN", "YİN"], ["yın", "yin"], ["Kol", "Köl"]];
  const S = (n, ms) => { const st = newStudy({ Name: "Hat", Code: "A", Video: "hat.mp4" }); st.Steps = n.map((Name) => ({ Name, Classification: "VA" }));
    st.Observations = [1, 2, 3].flatMap((Cycle) => n.map((Step, i) => ({ StartMs: Cycle * 100000 + i * 20000, EndMs: Cycle * 100000 + i * 20000 + ms[i] + Cycle * 10, Step, Classification: "VA", Excluded: false, Cycle }))); return st; };
  const Karsilastirma = [[S(["KIL", "KİL"], [5000, 9000]), S(["KIL", "KİL"], [4000, 9500])], [S(["Kil", "KIL", "Kum"], [5000, 9000, 1000]), S(["KİL", "kum"], [4000, 1200])],
    [S(["Kırma", "KIRMA"], [5000, 7000]), S(["KIRMA"], [6000])], [S(["Kapı kilidi", "İzmir"], [5000, 3000]), S(["KAPI KILIDI", "IZMIR"], [4000, 3300])]]
    .map(([x, y]) => { const A = exportPackage(x), B = exportPackage(y), c = compareStudies(importPackage(enc.encode(A)), importPackage(enc.encode(B))), g = observerAgreement(importPackage(enc.encode(A)), importPackage(enc.encode(B)));
      return { A, B, Rows: c.Rows.map((r) => ({ Step: r.Step, Before: r.Before, After: r.After })), Observers: g.Rows.map((r) => ({ Step: r.Step, CountA: r.CountA, CountB: r.CountB })) }; });
  for (const [x, y] of Ayni) if (!sameName(x, y) || !sameName(y, x)) throw new Error(`aynı olmalı: ${x} / ${y}`);
  for (const [x, y] of Farkli) if (sameName(x, y) || sameName(y, x)) throw new Error(`ayrı olmalı: ${x} / ${y}`);
  return { Ayni, Farkli, Karsilastirma };
}

/** İş örneklemesi senaryosu: paket ve beklenen sonuçlar. */
function sampling() {
  const st = newStudy({ Name: "Forklift kullanımı", Code: "IO-01", Video: "forklift.mp4", StudyType: "sampling", SampleError: 4,
    Categories: [{ Name: "Yük taşıyor", Classification: "VA" }, { Name: "Boş gidiyor", Classification: "NVA" }, { Name: "Bekliyor", Classification: "NVA" }] });
  st.Settings = { ...st.Settings, Confidence: 90 };
  const cats = ["Yük taşıyor", "Boş gidiyor", "Bekliyor", "Şarjda"];
  st.Samples = Array.from({ length: 57 }, (_, i) => ({ AtMs: i * 7919 % 600000, Category: cats[(i * i + 3 * i) % 7 % 4], ...(i === 5 ? { Note: "rampa dolu" } : {}) }));
  const text = exportPackage(st);
  const study = importPackage(enc.encode(text));
  return { Package: text, Expected: { Z: normalInv(0.95), ...analyzeSampling(study) } };
}

export const serialize = (data) => JSON.stringify(data, null, 1) + "\n";

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL("Shared/ek-alanlar.json", root), serialize(build()));
  console.log("Shared/ek-alanlar.json yazıldı.");
}
