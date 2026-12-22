// İngilizce kullanım: I/i ad eşleştirmesi ve iki türlü okunabilen sayı (22 Aralık 2026, gerçek veriyle İngilizce sınama).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importPackage, compareStudies, observerAgreement, nameKey, parseNumber } from "../js/core.js";

const demo = () => importPackage(new Uint8Array(readFileSync(new URL("../../demo/synthetic-warehouse-study.vzetud", import.meta.url))));
const adla = (donustur) => { const s = demo(); s.Observations = s.Observations.map((o) => ({ ...o, Step: donustur(o.Step) })); s.Steps = (s.Steps ?? []).map((x) => ({ ...x, Name: donustur(x.Name) })); return s; };

test("İngilizce büyük harfli adım adı önce/sonra ve gözlemci karşılaştırmasında eşleşir", () => {
  assert.equal(nameKey("PICKING "), nameKey("Picking"));
  assert.equal(nameKey("KIRMA"), nameKey("Kırma"));
  assert.notEqual(nameKey("Pick"), nameKey("Pack"));
  const once = demo(), sonra = adla((n) => n.toUpperCase());
  assert.ok(demo().Observations.some((o) => /i/.test(o.Step)));
  assert.equal(compareStudies(once, sonra).Rows.length, compareStudies(once, once).Rows.length);
  assert.equal(observerAgreement(once, sonra).Rows.length, observerAgreement(once, once).Rows.length);
});

test("iki türlü okunabilen sayı sessizce bin kat yanlış okunmaz", () => {
  for (const [v, dil] of [["1,250", "en"], ["12,500", "en"], ["1.250", "tr"]])
    assert.throws(() => parseNumber(v, "Takt", dil), (e) => e.code === "number.ambiguous" || /iki türlü/.test(e.message), v);
  assert.equal(parseNumber("1.250", "Takt", "en"), 1.25);
  assert.equal(parseNumber("1,250", "Takt", "tr"), 1.25);
  assert.equal(parseNumber("1,5", "Takt", "en"), 1.5);
  assert.equal(parseNumber("0,125", "Takt", "en"), 0.125);
});
