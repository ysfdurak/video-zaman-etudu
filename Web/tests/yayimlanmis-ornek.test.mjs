// Yayımlanmış çözümlü örnek: Heizer ve Render, Operations Management, Supplement 10, "Time Study Example S2"
// (slayt: slideshare.net/slideshow/3-work-measurement-ppt/31315907). 22 Aralık 2026.
// Üç adım, beş çevrim, adım başına ayrı tempo, iki olağandışı gözlem dışarıda bırakılır, tolerans %15 (vardiya payı).
// Kitabın sonucu: normal süre 11,40 + 2,31 + 1,65 = 15,36 dk; standart süre 15,36 / 0,85 = 18,07 dk.
import test from "node:test";
import assert from "node:assert/strict";
import { newStudy, analyzeSteps } from "../js/core.js";
import { outliers } from "../js/advanced.js";

const DK = 60000;
const ADIMLAR = [["Mektubu yaz", 1.20, [8, 10, 9, 21, 11], 3, 11.40], ["Zarfı yaz", 1.05, [2, 3, 2, 1, 3], -1, 2.31], ["Katla, pulla, ayır", 1.10, [2, 1, 5, 2, 1], 2, 1.65]];

test("kitaptaki üç adımlı etüt: normal 15,36 dk, standart 18,07 dk", () => {
  let t = 0; const Observations = [];
  for (let c = 0; c < 5; c++) for (const [Step, , dk, disari] of ADIMLAR) {
    Observations.push({ StartMs: t, EndMs: t + dk[c] * DK, Step, Classification: "VA", Excluded: c === disari, Cycle: c + 1 }); t += dk[c] * DK;
  }
  const study = newStudy({ Name: "S2", Code: "S2", Observations,
    StepPace: new Map(ADIMLAR.map(([Name, tempo]) => [Name, tempo * 100])),
    Settings: { Confidence: 95, TargetError: 5, Pace: 100, Allowance: 15, AllowanceMethod: "shift", RepeatedLow: false, GroupMs: 100, Stable: false } });
  const r = analyzeSteps(study);
  for (const [ad, , , , normal] of ADIMLAR) { const x = r.find((y) => y.Step === ad || y.Name === ad); assert.ok(Math.abs(x.Normal / 60 - normal) < 1e-9, `${ad}: ${x.Normal / 60} ≠ ${normal}`); }
  assert.ok(Math.abs(r.reduce((s, x) => s + x.Standard, 0) / 60 - 18.07) < 0.005);
  // Kitapta elle işaretlenen iki olağandışı süreyi (21 ve 5 dk) uygulama kendisi de bulur
  for (const o of study.Observations) o.Excluded = false;
  assert.deepEqual(outliers(study).flatMap((g) => g.Rows.map((o) => (o.EndMs - o.StartMs) / DK)), [21, 5]);
});
