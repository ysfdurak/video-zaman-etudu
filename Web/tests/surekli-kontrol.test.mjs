// Sürekli kontrol yarışının karar kuralları (altin/yaris.mjs): hangi fark kırmızı, hangisi değil. Soruların kendisi surekli-kontrol.yml'de koşar.
import test from "node:test";
import assert from "node:assert/strict";
import { denetle, sinifla, yarisi, eskiKayitlar, setFarki, ozet } from "./altin/yaris.mjs";

const soru = (id, kume = "gundelik") => ({ id, kume, konu: "k", girdi: 1, beklenen: { genel: { a: 10, b: 2 } } });
const cevap = (a, b = 2, uyari = false) => ({ gorunum: { hesap: { genel: { a, b } } }, uyari });
const kos = (eski, yeni, bilinen, kume) => yarisi({ sorular: [soru("s1", kume)], eski: { s1: eski }, yeni: { s1: yeni }, bilinen });

test("doğruydu, yanlış oldu: kırmızı; gündelikte gerekçe de kurtarmaz", () => {
  assert.equal(kos(cevap(10), cevap(9)).kirmizi.length, 1);
  assert.equal(kos(cevap(10), cevap(9), { kabul: [{ soru: "s1", neden: "bilerek" }] }).kirmizi.length, 1);
  assert.equal(kos(cevap(10), cevap(9), { kabul: [{ soru: "s1", neden: "bilerek" }] }, "zor").kirmizi.length, 0);
  assert.equal(kos(cevap(10), cevap(9), { kabul: [{ soru: "s1", neden: " " }] }, "zor").kirmizi.length, 1);
});
test("iki sürümde yanlış alan, başka alandaki gerilemeyi gizlemez", () => {
  const r = kos(cevap(9), cevap(9, 3));
  assert.equal(r.satir[0].sinif, "yalnizEski");
  assert.equal(r.kirmizi[0].alan.alan, "hesap › genel › b");
});
test("ikisi de yanlış kırmızı değil; söyleyen yanlış sessizleşirse kırmızı", () => {
  assert.equal(kos(cevap(9), cevap(9)).kirmizi.length, 0);
  assert.equal(kos(cevap(9, 2, true), cevap(9), { acik: [{ soru: "s1", neden: "x" }] }).kirmizi.length, 1);
});
test("eksik alan, koşmayan soru ve kabul edilen bozuk girdi yanlış sayılır", () => {
  assert.equal(denetle({ genel: { a: 1 } }, { gorunum: { hesap: { genel: {} } } }).dogru, false);
  assert.equal(denetle({ genel: { a: 1 } }, undefined).dogru, false);
  assert.deepEqual([denetle({ hata: "red" }, { hata: "red" }).dogru, denetle({ hata: "red" }, { hata: "çöktü: x" }).dogru, denetle({ hata: "red" }, cevap(1)).sessiz], [true, false, true]);
  assert.equal(sinifla(denetle({ genel: { a: 1 } }, cevap(1)), denetle({ genel: { a: 1 } }, { hata: "çöktü: x" })).sinif, "yalnizEski");
});
test("eski kayıt: sessiz fark kırmızı, gerekçeli fark değil", () => {
  const kayitlar = [{ id: "v1/a", beklenen: { genel: { a: 1 } } }], c = { "v1/a": { gorunum: { paket: { genel: { a: 2 } } }, uyari: false } };
  assert.equal(eskiKayitlar({ kayitlar, cevap: c }).kirmizi.length, 1);
  assert.equal(eskiKayitlar({ kayitlar, cevap: c, bilinen: { eskiKayit: [{ kayit: "v1/a", neden: "düzeltme" }] } }).kirmizi.length, 0);
});
test("soru silmek ya da beklenen değiştirmek özette görünür; özet en çok 12 satır, yeşilde tek satır", () => {
  const a = soru("s1"), b = soru("s2"), fark = setFarki([a, b], [{ ...a, beklenen: { genel: { a: 11 } } }]);
  assert.deepEqual([fark.silinen, fark.beklenen], [["s2"], ["s1"]]);
  const yesil = kos(cevap(10), cevap(10)), sorular = Array.from({ length: 9 }, (_, i) => soru(`s${i}`, ["gundelik", "zor", "bozuk", "defterden"][i % 4]));
  const kirmizi = yarisi({ sorular, eski: Object.fromEntries(sorular.map((s) => [s.id, cevap(10)])), yeni: {} });
  assert.match(ozet({ yaris: yesil, fark, sure: 1 }).metin, /SORU SETİ DEĞİŞTİ.*SİLİNEN SORU: 1.*BEKLENENİ DEĞİŞEN SORU: 1/);
  assert.equal(ozet({ yaris: yesil, sure: 1 }).metin.trim().split("\n").length, 1);
  const r = ozet({ yaris: kirmizi, fark, sure: 1 });
  assert.ok(r.kirmizi && r.metin.trim().split("\n").length <= 12);
});
