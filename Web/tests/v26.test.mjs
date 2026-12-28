// v1.13 / Windows v2.5: uzman incelemesi (makine adımı, kapsam, birden çok video, çevrim tablosu, tolerans önerisi, kayıp/hata).
// C# karşılığı: Checks/V2Checks.cs › "v2.5" satırları (aynı sayılar).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  newStudy, newObservation, newStudySettings, analyzeSteps, analyzeCycles, importPackage, exportPackage, toRecord, fromRecord,
  recordMark, setRecordMark, classShares, lossTime, errorTime, CLIP_MS, clipOf, localMs, cleanExtraVideos, measureScope, videoSpread,
  incompleteCycles, recommendedCycles, suggestAllowance, roundShares
} from "../js/core.js";
import { reportSheets } from "../js/report.js";
import { measureCount, samplesLeft } from "../js/advanced.js";

const R = (start, end, Step, Cycle = 1, extra = {}) => newObservation({ StartMs: start, EndMs: end, Step, Cycle, ...extra });
const pack = (st) => importPackage(new TextEncoder().encode(exportPackage(st)));
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test("makine adımına genel tempo uygulanmaz; adıma özel tempo girilirse o geçerli; eski anahtar sonucu değiştirmez ama korunur", () => {
  const st = newStudy({ Name: "E", Code: "K", Steps: [{ Name: "El", Classification: "" }, { Name: "Mak", Classification: "", Type: "Machine" }],
    Observations: [R(0, 1000, "El"), R(1000, 3000, "Mak")], Settings: { ...newStudySettings(), Pace: 110, Allowance: 10 } });
  const by = () => Object.fromEntries(analyzeSteps(st).map((r) => [r.Step, r]));
  near(by().El.Standard, 1 * 1.1 * 1.1); near(by().Mak.Standard, 2); assert.equal(by().Mak.Pace, 100); // 28 Aralık 2026: dinlenme payı makineye eklenmez (öncesi 2,2)
  st.Settings.MachineAllowance = false;
  near(by().Mak.Standard, 2); near(by().El.Standard, 1.21);
  assert.equal(pack(st).Settings.MachineAllowance, false);
  assert.equal(fromRecord(toRecord(st)).Settings.MachineAllowance, false);
  st.StepPace.set("Mak", 90); near(by().Mak.Normal, 1.8);
  delete st.Settings.MachineAllowance; assert.ok(!exportPackage(st).includes("MachineAllowance"));
});

test("kayıp NVA payına girer, hata hiçbir yere girmez; ikisi de standarda girmez", () => {
  const st = newStudy({ Name: "E", Code: "K", Observations: [R(0, 6000, "A", 1, { Classification: "VA" }), setRecordMark(R(6000, 8000, "B"), "loss"), setRecordMark(R(8000, 9000, "A"), "error")] });
  assert.deepEqual(st.Observations.map(recordMark), ["", "loss", "error"]);
  assert.deepEqual(classShares(st), { ByClass: { VA: 6000, SVA: 0, NVA: 2000, "": 0 }, AllMs: 8000, ConcurrentMs: 0 });
  assert.equal(lossTime(st).Ms, 2000); assert.equal(errorTime(st).Ms, 1000); assert.equal(errorTime(st).AllMs, 9000);
  assert.equal(analyzeSteps(st).find((r) => r.Step === "A").Count, 1);
  assert.deepEqual(pack(st).Observations.map(recordMark), ["", "loss", "error"]);
  assert.ok(!("Loss" in setRecordMark(st.Observations[1], "")));
  // Eski paketteki "kapsam dışı" hata sayılır; Excluded olmadan Loss yok sayılır.
  const old = exportPackage(st).replace('"Excluded":false', '"Loss":true,"Excluded":false');
  assert.equal(recordMark(importPackage(new TextEncoder().encode(old)).Observations[0]), "");
});

test("ikinci videonun kayıtları ayrı zaman diliminde: çevrimler karışmaz, kapsam ve video ortalamaları doğru", () => {
  const b = CLIP_MS;
  const st = newStudy({ Name: "E", Code: "K", Video: "a.mp4", Info: { Operator: "Ali" }, ExtraVideos: cleanExtraVideos([{ Name: "x/b.mp4", Operator: " Veli " }, { Name: "" }]),
    Observations: [R(0, 1000, "A"), R(1000, 2000, "B"), R(2000, 3200, "A", 2), R(b, b + 2000, "A", 3), R(b + 2000, b + 4000, "B", 3)] });
  assert.deepEqual(st.ExtraVideos, [{ Name: "b.mp4", Operator: "Veli" }, { Name: "video" }]);
  assert.equal(clipOf(b + 5), 1); assert.equal(localMs(b + 5), 5);
  assert.deepEqual(analyzeCycles(st).map((c) => c.Elapsed), [2, 1.2, 4]);
  assert.deepEqual(incompleteCycles(st), [2], "ilk videonun yarım kalan son çevrimi de ayrılır");
  assert.deepEqual(measureScope(st), { Videos: 2, Operators: 2 });
  assert.deepEqual(videoSpread(st).map((x) => [x.Cycles, x.Mean, x.Operator]), [[1, 2, "Ali"], [1, 4, "Veli"], [0, null, ""]]);
  const back = pack(st);
  assert.deepEqual(back.ExtraVideos, st.ExtraVideos); assert.deepEqual(back.Observations.map((o) => o.StartMs), st.Observations.map((o) => o.StartMs));
  const raw = reportSheets(st, new Date(2026, 11, 16), "tr")[1].rows;
  assert.equal(raw[0].at(-1), "Video"); assert.deepEqual(raw[4].slice(2, 6).map((x) => x.int ?? x), [0, 2000, 0, 2]); assert.equal(raw[4].at(-1).int, 2);
  assert.ok(!exportPackage(newStudy({ Name: "E", Code: "K" })).includes("ExtraVideos"));
});

test("önerilen çevrim: General Electric tablosu; alt sınır 10 (kararlı 5), uzun işte tablo kadar", () => {
  const st = newStudy(), at = (min, stable = false) => { st.Settings.Stable = stable; return recommendedCycles(st, min * 60); };
  assert.deepEqual([0.05, 0.1, 0.2, 0.25, 0.5, 0.75, 1, 2, 4, 10, 15, 40, 41].map((m) => at(m).Table), [200, 200, 100, 100, 60, 40, 30, 20, 15, 10, 8, 5, 3]);
  assert.equal(at(0.2).Floor, 10); assert.equal(at(0.2, true).Floor, 5); assert.equal(at(15).Floor, 8); assert.equal(at(60, true).Floor, 3);
  assert.deepEqual(recommendedCycles(newStudy()), { Floor: 10, Table: null });
});

test("tolerans önerisi: ILO payları", () => {
  // v1.14: sonuç kalemleri (Lines) ve ikinci sütun işareti de döner; sayılar aynı.
  const { Personal, Fatigue, Total, OverWeight } = suggestAllowance();
  assert.deepEqual({ Personal, Fatigue, Total, OverWeight }, { Personal: 5, Fatigue: 4, Total: 9, OverWeight: false });
  assert.equal(suggestAllowance({ Posture: 1 }).Total, 11);
  assert.deepEqual([0, 2, 4.5, 8, 9.2, 27, 31, 40].map((Weight) => suggestAllowance({ Weight }).Fatigue - 4), [0, 0, 1, 3, 4, 17, 22, 22]);
  assert.equal(suggestAllowance({ Weight: 40 }).OverWeight, true);
  assert.equal(suggestAllowance({ Posture: 3, Noise: 2, Monotony: 2, Attention: 2, Light: 2 }).Fatigue, 4 + 9 + 5 + 4 + 5 + 5);
});

test("listede iş örneklemesi: ölçüm sayısı gözlemdir, hedefe kalan söylenir", () => {
  const st = newStudy({ Name: "E", Code: "K", StudyType: "sampling", Categories: [{ Name: "A", Classification: "VA" }, { Name: "B", Classification: "NVA" }] });
  const add = (n, Category) => { for (let i = 0; i < n; i++) st.Samples.push({ AtMs: st.Samples.length * 1000, Category }); };
  assert.equal(measureCount(st), 0); assert.equal(samplesLeft(st), null);
  add(1, "A"); assert.deepEqual([measureCount(st), samplesLeft(st)], [1, 99]);
  add(25, "A"); add(14, "B"); assert.deepEqual([measureCount(st), samplesLeft(st)], [40, 310]);
  assert.equal(measureCount(newStudy({ Observations: [R(0, 1000, "A")] })), 1);
});

test("ekrandaki paylar 100 eder: denge verimi/kaybı ve sınıf payları", () => {
  assert.deepEqual(roundShares([68.75, 31.25], 1), [68.8, 31.2]);
  assert.deepEqual(roundShares([65, 22.5, 12.5]), [65, 23, 12]);
  assert.deepEqual(roundShares([100 / 3, 100 / 3, 100 / 3]), [34, 33, 33]);
  assert.deepEqual(roundShares([100]), [100]); assert.deepEqual(roundShares([]), []);
  for (let i = 1; i < 400; i++) for (const d of [0, 1]) { const a = (i * 37.123) % 100, b = (100 - a) * ((i * 0.317) % 1);
    assert.ok(Math.abs(roundShares([a, b, 100 - a - b], d).reduce((x, y) => x + y, 0) - 100) < 1e-9); }
});
