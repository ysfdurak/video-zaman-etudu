// Portföy denetimi VZE-03, VZE-04 (24 Aralık 2026): alınabilen her yedek geri açılabilmeli; yazılamayan kayıt açık metinle söylenmeli.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { newStudy, exportPackage } from "../js/core.js";
import { makeBackup, readBackup, MAX_ENTRIES } from "../js/backup.js";
import { StudyStore } from "../js/store.js";

const R = (n) => newStudy({ Name: "Etüt " + n, Code: "E" + n, ExpectedVideoName: "v.mp4",
  Observations: [{ StartMs: 0, EndMs: 1000 + n, Step: "Al", Classification: "", Excluded: false, Cycle: 1 }] });

test("VZE-03: 1.001 etütlük yedek alınır ve hepsi geri açılır", async () => {
  const { bytes, count, skipped } = makeBackup(Array.from({ length: 1001 }, (_, i) => R(i)));
  assert.deepEqual([count, skipped], [1001, 0]);
  const { add, failed } = await readBackup(bytes, []);
  assert.deepEqual([add.length, failed.length], [1001, 0]);
});

test("VZE-03: okuma sınırını aşan yedek hiç alınmaz, nedeni söylenir; sınır Windows'ta da aynı", () => {
  const many = { length: MAX_ENTRIES + 1, *[Symbol.iterator]() { const s = R(1); for (let i = 0; i <= MAX_ENTRIES; i++) yield s; } };
  assert.throws(() => makeBackup(many), (e) => e.key === "backup.tooManyOut" && e.params.max === MAX_ENTRIES);
  const cs = readFileSync(new URL("../../Core/StudyBackup.cs", import.meta.url), "utf8");
  assert.equal(Number(cs.match(/MaxEntries = ([\d_]+);/)[1].replaceAll("_", "")), MAX_ENTRIES);
});

/** Yalnız yazmayı taklit eden küçük IndexedDB: put başarılı görünür, işlem kapanırken depo dolduğu için iptal olur (Chrome böyle yapar). */
function doluDepo(nerede) {
  const hata = () => new DOMException("dolu", "QuotaExceededError");
  const istek = (sonuc, h) => { const r = {}; queueMicrotask(() => { r.result = sonuc; r.error = h ?? null; h ? r.onerror?.() : r.onsuccess?.(); }); return r; };
  const db = { transaction() {
    const tx = { error: null };
    const os = { transaction: tx, get: () => istek(undefined), put: () => {
      setTimeout(() => { tx.error = hata(); tx.onabort?.(); }, 1);
      return nerede === "put" ? istek(null, hata()) : istek("ok");
    } };
    return { objectStore: () => os };
  } };
  return { open: () => istek(db) };
}

for (const nerede of ["put", "kapanis"])
  test(`VZE-04: depo doluyken (${nerede}) kayıt sessizce geçmez, ham tarayıcı metni yerine anahtarlı ileti gelir`, async () => {
    globalThis.indexedDB = doluDepo(nerede);
    try {
      const st = R(1); assert.ok(exportPackage(st));
      for (const yaz of [(s) => s.save(st), (s) => s.saveChecked(st, "")])
        await assert.rejects(yaz(new StudyStore()), (e) => e.key === "store.full");
    } finally { delete globalThis.indexedDB; }
  });

test("VZE-05: README güncel sürüm numarası yazmaz (numara DURUM.md'dedir, elle yazılan eskir)", () => {
  const md = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
  assert.equal(md.match(/Windows \*\*v[\d.]+\*\* ile tarayıcı \*\*v[\d.]+/), null);
});
