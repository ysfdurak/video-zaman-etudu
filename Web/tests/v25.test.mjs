// v1.12: tempo ve tolerans onaylanmadan sonuç "standart süre" diye gösterilmez.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { newStudy, newStudySettings, newObservation, standardPending, plainAverage, exportPackage, importPackage, toRecord, fromRecord } from "../js/core.js";
import { reportSheets } from "../js/report.js";
import { DICT } from "../js/i18n.js";

const make = (f = {}) => newStudy({ Name: "A", Code: "A-1", ExpectedVideoName: "a.mp4", Settings: newStudySettings(), Takt: 20,
  Observations: [1, 2, 3].map((c) => newObservation({ Step: "Al", Cycle: c, StartMs: c * 10000, EndMs: c * 10000 + 4000 + c * 10 })), ...f });

test("yeni etüt onaylanana kadar beklemede; değer girmek onay sayılmaz", () => {
  const s = make({ Basis: "pending" });
  assert.equal(standardPending(s), true); assert.equal(plainAverage(s), true);
  s.Settings.Allowance = 15;
  assert.equal(standardPending(s), true); assert.equal(plainAverage(s), false);
  s.Basis = "confirmed"; s.Settings.Allowance = 0;
  assert.equal(standardPending(s), false);
});

test("alanı olmayan eski etüt: değer girilmişse ya da onaylıysa beklemede değil", () => {
  assert.equal(standardPending(make()), true);
  assert.equal(standardPending(make({ Settings: { ...newStudySettings(), Allowance: 15 } })), false);
  assert.equal(standardPending(make({ Settings: { ...newStudySettings(), Pace: 110 } })), false);
  assert.equal(standardPending(make({ Status: "approved", ApprovedBy: "M" })), false);
  assert.equal(standardPending(make({ StudyType: "sampling" })), false);
});

test("onay durumu pakette ve kayıtta korunur; alan yoksa pakete yazılmaz, bozuksa yok sayılır", () => {
  for (const Basis of ["pending", "confirmed"]) {
    assert.equal(importPackage(new TextEncoder().encode(exportPackage(make({ Basis })))).Basis, Basis);
    assert.equal(fromRecord(toRecord(make({ Basis }))).Basis, Basis);
  }
  assert.ok(!exportPackage(make()).includes("Basis"));
  const bad = exportPackage(make({ Basis: "confirmed" })).replace('"confirmed"', '"x"');
  assert.equal(importPackage(new TextEncoder().encode(bad)).Basis, "");
});

test("Excel özeti: beklemedeki sonuç standart süre, kapasite ya da takt yükü diye yazılmaz", () => {
  for (const lang of ["tr", "en"]) {
    const D = DICT[lang], labels = (s) => reportSheets(s, new Date(), lang)[0].rows.map((r) => r[0]);
    const p = labels(make({ Basis: "pending" })), c = labels(make({ Basis: "confirmed" }));
    assert.ok(p.includes(D["w.x.average"]) && p.includes(D["w.x.state"]));
    for (const k of ["x.o.total", "x.o.rate", "x.o.load"]) { assert.ok(!p.includes(D[k]), k); assert.ok(c.includes(D[k]), k); }
    assert.ok(!c.includes(D["w.x.state"]));
  }
});

test("arayüzdeki her metin anahtarı iki dilde var", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8"), app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
  const used = new Set([...html.matchAll(/data-i18n(?:-html)?="([^"]+)"/g)].map((m) => m[1]));
  for (const m of html.matchAll(/data-i18n-attr="([^"]+)"/g)) for (const x of m[1].split(";")) used.add(x.split(":")[1]);
  for (const m of app.matchAll(/"(w\.[a-zA-Z0-9.]+)"/g)) used.add(m[1]);
  for (const lang of ["tr", "en"]) assert.deepEqual([...used].filter((k) => !(k in DICT[lang])), [], lang);
});

test("az gözlemde gösterilen hedef en az 100 (28 Aralık 2026, öncesi 30); hesap değişmez", async () => {
  const { analyzeSampling, sampleGoal } = await import("../js/advanced.js");
  const study = { Settings: { Confidence: 95 }, Categories: [{ Name: "A", Classification: "" }], Samples: [{ AtMs: 1, Category: "A" }] };
  const r = analyzeSampling(study);
  assert.ok(Math.abs(r.Required) === 0);
  assert.equal(sampleGoal(r), 100);
  assert.equal(sampleGoal({ Required: 385 }), 385);
  assert.equal(sampleGoal({ Required: null }), null);
});
