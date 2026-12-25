// İki gözlemci: eşleşen ölçüm yokken "ortalama  sn farkla" diye boş sayılı cümle çıkıyordu (25 Aralık 2026, Windows denemesi).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const oku = (p) => readFileSync(new URL("../../" + p, import.meta.url), "utf8");

test("eşleşme yoksa iki sürüm de fark cümlesi yerine obs.noPair yazar", () => {
  assert.match(oku("Web/js/app.js"), /r\.Pairs === 0 \? \[t\("obs\.noPair"/);
  assert.match(oku("Desktop/MainWindow.Observers.cs"), /r\.Pairs == 0\)[^\n]*obs\.noPair/);
  const m = JSON.parse(oku("Desktop/Metinler.json"));
  for (const dil of ["tr", "en"]) assert.ok(m[dil]["obs.noPair"].includes("{step}") && !/\{[se]\}/.test(m[dil]["obs.noPair"]), dil);
});
