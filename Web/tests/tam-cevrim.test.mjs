import test from "node:test";
import assert from "node:assert/strict";
import { fullCycles } from "../js/core.js";

const o = (Step, Cycle, StartMs, EndMs) => ({ Step, Cycle, StartMs, EndMs, Excluded: false, Classification: "" });
const study = (Observations, Frequency) => ({ Steps: ["Al", "Taşı", "Koy"].map((Name) => ({ Name })), Observations, Frequency });

test("üç adımdan biri ölçülünce tam çevrim sayılmaz (23 Aralık 2026)", () => {
  assert.equal(fullCycles(study([o("Al", 1, 0, 2000)])), 0);
  assert.equal(fullCycles(study([o("Al", 1, 0, 2000), o("Taşı", 1, 2000, 3000), o("Koy", 1, 3000, 5000)])), 1);
});

test("her çevrimde yapılmayan adım beklenmez", () => {
  assert.equal(fullCycles(study([o("Al", 1, 0, 2000), o("Taşı", 1, 2000, 3000)], new Map([["Koy", 5]]))), 1);
});
