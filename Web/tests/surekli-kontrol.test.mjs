// Sürekli kontrol yarışının karar kuralları (altin/yaris.mjs): hangi fark kırmızı, hangisi değil. Soruların kendisi surekli-kontrol.yml'de koşar.
import test from "node:test";
import assert from "node:assert/strict";
import { denetle, sinifla, yarisi, eskiKayitlar, setFarki, gerekceFarki, alanSayisi, duzenekFarki, alanAdi, ozet } from "./altin/yaris.mjs";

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
test("bir görünümde kaybolan alan, başka görünümde durduğu için gizlenmez", () => {
  const iki = (x) => ({ gorunum: { hesap: { genel: { a: 10, b: 2 } }, paket: { genel: x } }, uyari: false });
  const r = kos(iki({ a: 10, b: 2 }), iki({ a: 10 }));
  assert.equal(r.kirmizi[0]?.alan.alan, "paket › genel › b");
});
test("eski kayıt: sessiz fark kırmızı, gerekçeli fark değil", () => {
  const kayitlar = [{ id: "v1/a", beklenen: { genel: { a: 1 } } }], c = { "v1/a": { gorunum: { paket: { genel: { a: 2 } } }, uyari: false } };
  assert.equal(eskiKayitlar({ kayitlar, cevap: c }).kirmizi.length, 1);
  assert.equal(eskiKayitlar({ kayitlar, cevap: c, bilinen: { eskiKayit: [{ kayit: "v1/a", neden: "düzeltme" }] } }).kirmizi.length, 0);
});
test("soru silmek ya da beklenen değiştirmek özette görünür; özet en çok 12 satır, yeşilde tek satır", () => {
  const a = soru("s1"), b = { ...soru("s2"), girdi: 2 }, fark = setFarki([a, b], [{ ...a, beklenen: { genel: { a: 11 } } }]);
  assert.deepEqual([fark.silinen, fark.beklenen], [["s2"], ["s1"]]);
  const yesil = kos(cevap(10), cevap(10)), sorular = Array.from({ length: 9 }, (_, i) => soru(`s${i}`, ["gundelik", "zor", "bozuk", "defterden"][i % 4]));
  const kirmizi = yarisi({ sorular, eski: Object.fromEntries(sorular.map((s) => [s.id, cevap(10)])), yeni: {} });
  assert.match(ozet({ yaris: yesil, duzenek: duzenekFarki({ fark }), sure: 1 }).metin, /KONTROLÜN KENDİSİ DEĞİŞTİ.*SİLİNEN SORU: 1.*BEKLENENİ DEĞİŞEN SORU: 1/);
  assert.equal(ozet({ yaris: yesil, sure: 1 }).metin.trim().split("\n").length, 1);
  const r = ozet({ yaris: kirmizi, duzenek: duzenekFarki({ fark }), sure: 1 });
  assert.ok(r.kirmizi && r.metin.trim().split("\n").length <= 12);
});
test("kontrolü gevşeten her değişiklik büyük yazılır; eski kayıt ya da karşılaştırılan alan azalırsa kırmızı", () => {
  const a = soru("s1"), b = { ...soru("s2"), girdi: 2 };
  const kaydi = setFarki([a, b], [{ ...b, id: "s1" }]);
  assert.deepEqual([kaydi.silinen, kaydi.girdi], [["s1"], []], "silinen sorudan sonra kayan kimlik karışmaz");
  const kume = setFarki([a], [{ ...a, id: "z1", kume: "zor" }]);
  assert.deepEqual([kume.kume, [...kume.gundelikti]], [["s1 → z1"], ["z1"]]);
  const z = { ...a, id: "z1", kume: "zor" }, bilinen = { kabul: [{ soru: "z1", neden: "bilerek" }] };
  assert.equal(yarisi({ sorular: [z], eski: { z1: cevap(10) }, yeni: { z1: cevap(9) }, bilinen, gundelikti: kume.gundelikti }).kirmizi.length, 1, "gündelikten taşınan soruda gerekçe geçmez");
  const alan = alanSayisi([a], { s1: { gorunum: { hesap: { genel: { a: 1, b: 2, c: 3 } }, excel: { genel: { a: 1 } } } } });
  assert.deepEqual(alan, { hesap: 2, excel: 1 });
  const d = duzenekFarki({ gerekce: gerekceFarki({ acik: [{ soru: "x" }] }, { acik: [{ soru: "x" }], ...bilinen }), tolerans: [{ goreli: 1e-7 }, { goreli: 0.05 }], eskiKayitSayisi: [96, 0], alan: [alan, { hesap: 2 }] });
  for (const x of ["GERİLEMESİ KABUL EDİLEN SORU: 1 (z1)", "KARŞILAŞTIRMA PAYI", "ESKİ KAYIT: 96 → 0", "KARŞILAŞTIRILAN ALAN, excel: 1 → 0"]) assert.ok(d.buyuk.join(" ").includes(x), x);
  assert.equal(d.kirmizi.length, 2);
  assert.equal(ozet({ yaris: kos(cevap(10), cevap(10)), duzenek: d, sure: 1 }).kirmizi, true);
});
test("taze sorularda listede olmayan sessiz yanlış kırmızıdır; alan adı kullanıcı diliyle yazılır", () => {
  const p = { sorular: [soru("s1")], eski: { s1: cevap(9) }, yeni: { s1: cevap(9) }, sessizKirmizi: true };
  assert.equal(yarisi(p).kirmizi.length, 1);
  assert.equal(yarisi({ ...p, yeni: { s1: cevap(9, 2, true) }, eski: { s1: cevap(9, 2, true) } }).kirmizi.length, 0);
  assert.equal(alanAdi("hesap › adim › Topla › katki", { hesap: "Ekran", adim: "", katki: "katkı (sn)" }), "Ekran: Topla, katkı (sn)");
  assert.equal(alanAdi("adim › Topla › katki", { adim: "", katki: "katkı (sn)" }), "Topla, katkı (sn)");
});
