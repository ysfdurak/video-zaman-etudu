// Bir çevrimde birden çok kez yapılan adım (23 Aralık 2026 denetimi): katkı standart ÷ N idi, 3 kez yapılan adım bir kez giriyordu.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyzeSteps, analyzeCycles, everyText, newStudy, setRecordMark, recordMark, unsureSteps, exportPackage, importPackage } from "../js/core.js";
import { outlierMarks } from "../js/advanced.js";
import { reportSheets } from "../js/report.js";
import { t } from "../js/i18n.js";

const etut = (cevrim, adimlar, frekans = {}) => {
  const Observations = []; let at = 0;
  for (let c = 1; c <= cevrim; c++) for (const [Step, ms] of adimlar(c)) Observations.push({ Step, Cycle: c, StartMs: at, EndMs: (at += ms), Classification: "", Excluded: false });
  return newStudy({ Name: "E", Code: "K", Observations, Frequency: new Map(Object.entries(frekans)), Settings: { Confidence: 95, TargetError: 5, Pace: 100, Allowance: 0, RepeatedLow: false, GroupMs: 100, Stable: false } });
};
const bul = (s, ad) => analyzeSteps(s).find((r) => r.Step === ad);

test("çevrimde 3 kez yapılan adım üç kez girer; toplam ölçülen çevrimle aynı", () => {
  const s = etut(3, () => [["Koli al", 1000], ["Etiketle", 2000], ["Etiketle", 2000], ["Etiketle", 2000]]);
  assert.equal(bul(s, "Etiketle").Contribution, 6); assert.equal(bul(s, "Koli al").Contribution, 1);
  assert.equal(analyzeSteps(s).reduce((t, r) => t + r.Contribution, 0), analyzeCycles(s)[0].Elapsed);
  assert.equal(everyText(bul(s, "Etiketle"), "tr"), "1 (×3)"); assert.equal(everyText(bul(s, "Koli al"), "tr"), "1");
});
test("seyrek adım: yalnız geçtiği çevrimde sayılır, N yine kullanıcıdan", () => {
  const s = etut(4, (c) => (c === 1 ? [["Al", 1000], ["Palet değiştir", 8000]] : [["Al", 1000]]), { "Palet değiştir": 4 });
  assert.equal(bul(s, "Palet değiştir").Contribution, 2);
});
test("tek çevrimde de kayıt sayısı kadar yapılmıştır (28 Aralık 2026; öncesi 2 sn)", () => {
  assert.equal(bul(etut(1, () => Array(5).fill(["İş", 2000])), "İş").Contribution, 10);
});
test("değişen tekrar sayısı ortalanır ve dile göre yazılır", () => {
  const r = bul(etut(2, (c) => Array(c === 1 ? 2 : 3).fill(["Etiketle", 1000])), "Etiketle");
  assert.equal(r.Contribution, 2.5); assert.equal(everyText(r, "tr"), "1 (×2,5)"); assert.equal(everyText(r, "en"), "1 (×2.5)");
});

// 27 Aralık 2026 (saha-olcum-01): süresi güvenilmez kayıt ortalamadan çıkar, adımın çevrimde kaç kez yapıldığını değiştirmez.
// Aynı sayılar C# tarafında: Checks/ExtraChecks.cs "süresi güvenilmez kayıt çevrimde kaç kez sayısını düşürmez".
const isaretle = (s, sec, isaret) => { for (const o of s.Observations.filter(sec)) setRecordMark(o, isaret); return s; };
const toplam = (s) => analyzeSteps(s).reduce((t, r) => t + r.Contribution, 0);
test("süresi güvenilmez kayıt çevrimde kaç kez sayısını düşürmez: 3 × 2 + 4 = 10 sn", () => {
  // 3 çevrim, Etiketle çevrimde 3 kez 2 sn, Kapat 4 sn; her çevrimde ortadaki Etiketle kaydı ölçüm hatası.
  const s = etut(3, () => [["Etiketle", 2000], ["Etiketle", 2000], ["Etiketle", 2000], ["Kapat", 4000]]);
  let i = 0; isaretle(s, (o) => o.Step === "Etiketle" && i++ % 3 === 1, "unreliable");
  const r = bul(s, "Etiketle");
  assert.equal(r.Count, 6); assert.equal(r.Excluded, 3); assert.equal(r.Mean, 2);
  assert.equal(r.Times, 3); assert.equal(r.Contribution, 6); assert.equal(toplam(s), 10);
  assert.equal(everyText(r, "tr"), "1 (×3)");
});
test("aykırı tek kayıt güvenilmez: ortalama 3 sn kalır, çevrimde 2 kez sayılır, 2 × 3 + 5 = 11 sn", () => {
  // 10 çevrim, Vida çevrimde 2 kez 3 sn, Kapak 5 sn; 4. çevrimde bir Vida kaydı 30 sn ölçülüp dışarıda bırakıldı.
  const s = etut(10, (c) => [["Vida", c === 4 ? 30000 : 3000], ["Vida", 3000], ["Kapak", 5000]]);
  isaretle(s, (o) => o.Step === "Vida" && o.EndMs - o.StartMs === 30000, "unreliable");
  const r = bul(s, "Vida");
  assert.equal(r.Count, 19); assert.equal(r.Mean, 3); assert.equal(r.Times, 2); assert.equal(r.Contribution, 6); assert.equal(toplam(s), 11);
});

// 27 Aralık 2026 (ikinci tur): kayıp araya giren beklemedir, adımın kendisi değildir. Süresi güvenilmez sayıya girer ortalamaya girmez;
// kayıp ikisine de girmez. Beklenen değerler elle hesaplandı (hesap ilk sütunda); aynı etütler C#'ta: Checks/ExtraChecks.cs.
const ELLE = [
  ["bekleme: Diz 1 × 5 + Koy 1 × 3 = 8 (4. çevrimde 20 sn bekleme)", 8, 4, (c) => [["Diz", 5000], ...(c === 4 ? [["Diz", 20000, "loss"]] : []), ["Koy", 3000]]],
  ["aynı çevrimde iki bekleme: Al 1 × 4 + Bırak 1 × 1 = 5", 5, 5, (c) => [["Al", 4000], ...(c === 2 ? [["Al", 9000, "loss"], ["Al", 7000, "loss"]] : []), ["Bırak", 1000]]],
  ["süresi güvenilmez: Vidala 2 × 5 + Kapat 1 × 3 = 13", 13, 8, (c) => [["Vidala", c === 6 ? 500 : 5000, c === 6 ? "unreliable" : ""], ["Vidala", 5000], ["Kapat", 3000]]],
  ["ikisi birden: Etiket 3 × 2 + Kapat 1 × 4 = 10 (2. çevrimde hata, 3. çevrimde bekleme)", 10, 5, (c) => [["Etiket", 2000], ["Etiket", c === 2 ? 9000 : 2000, c === 2 ? "unreliable" : ""], ["Etiket", 2000], ...(c === 3 ? [["Etiket", 30000, "loss"]] : []), ["Kapat", 4000]]],
  ["bir çevrimde yalnız bekleme var: Tara (4 kayıt ÷ 2 çevrim) 2 × 1 + Koy 1 × 4 = 6", 6, 3, (c) => (c === 3 ? [["Tara", 8000, "loss"], ["Koy", 4000]] : [["Tara", 1000], ["Tara", 1000], ["Koy", 4000]])],
  ["her 2 çevrimde bir: Al 1 × 3 + Kontrol 1 × 4 ÷ 2 = 5 (2. çevrimde bekleme)", 5, 4, (c) => [["Al", 3000], ...(c % 2 ? [] : [["Kontrol", 4000]]), ...(c === 2 ? [["Kontrol", 10000, "loss"]] : [])], { Kontrol: 2 }],
  ["tempo %120, pay %10 (normalin yüzdesi): (2 × 2 + 1 × 5) × 1,2 × 1,1 = 11,88", 11.88, 5, (c) => [["Etiket", c === 1 ? 6000 : 2000, c === 1 ? "unreliable" : ""], ["Etiket", 2000], ...(c === 4 ? [["Etiket", 15000, "loss"]] : []), ["Kapat", 5000]], {}, { Pace: 120, Allowance: 10, AllowanceMethod: "normal" }],
  // Dördüncü tur (t4-zaman-01): tekrar yalnız adımın en az bir geçerli kaydı olan çevrimlerden sayılır.
  ["yarım çevrimde tek kayıt hata: Tara (8 kayıt ÷ 4 çevrim) 2 × 1 + Koy 1 × 4 = 6", 6, 5, (c) => (c === 5 ? [["Tara", 1000, "unreliable"]] : [["Tara", 1000], ["Tara", 1000], ["Koy", 4000]])],
  ["değişken tekrar 2, 2, 5, sonuncuda bir hata: (2 + 2 + 5) ÷ 3 = 3 × 1 + Koy 1 × 4 = 7", 7, 3, (c) => [...Array.from({ length: c === 3 ? 5 : 2 }, (_, k) => ["Tara", 1000, c === 3 && k === 0 ? "unreliable" : ""]), ["Koy", 4000]]],
  // Bilinen sınır; eski sürümle (97db987) aynı, "kayıp" işaretinden ayırt edilemiyor (docs/PROJE.md, C19).
  ["bilinen sınır, beklemeyle uzamış adım kayıp işaretli: Vida (19 ÷ 10) 1,9 × 3 + Kapak 1 × 5 = 10,7 (işe göre 11)", 10.7, 10, (c) => [["Vida", c === 4 ? 30000 : 3000, c === 4 ? "loss" : ""], ["Vida", 3000], ["Kapak", 5000]]],
  // Beşinci tur (t5-zaman-01): bütün kayıtları hatalı çevrim, iş o çevrimde bittiyse sayılır; bilinmiyorsa eski değer ve not.
  ["iki çevrimden biri tümüyle hatalı, tekrar aynı: Etiket 3 × 2 + Kapat 1 × 4 = 10", 10, 2, (c) => [["Etiket", 2000], ["Etiket", 2000], ["Etiket", 2000], ["Kapat", 4000]].map((x) => (c === 2 ? [...x, "unreliable"] : x))],
  ["ilk çevrim tümüyle hatalı, tekrar 1 ve 3: T (1 + 3) ÷ 2 = 2 × 1 + K 1 × 4 = 6", 6, 3, (c) => [...(c === 1 ? [["T", 1000, "unreliable"]] : c === 2 ? [["T", 1000], ["T", 1000], ["T", 1000, "unreliable"]] : []), ["K", 4000]]],
  ["ortada tümüyle hatalı çevrim, tekrar 2, 1, 3, 2: T (2 + 1 + 3 + 2) ÷ 4 = 2 × 1 + K 1 × 4 = 6", 6, 4, (c) => [...Array.from({ length: [2, 1, 3, 2][c - 1] }, () => ["T", 1000, c === 2 ? "unreliable" : ""]), ["K", 4000]]],
  ["ortadaki çevrimde K yok, tekrar hep 2: T 2 × 1 + K 1 × 4 × 3 ÷ 4 = 5 (28 Aralık 2026: seyrek adım bölünür)", 5, 4, (c) => (c === 2 ? [["T", 1000, "unreliable"]] : [["T", 1000], ["T", 1000], ["K", 4000]])],
  // Not çıkanlar: son çevrimin bitip bitmediği bilinmiyor.
  ["belirsiz, son çevrim tümüyle hatalı, tekrar 3, 2, 1: sayılırsa 2, sayılmazsa 2,5, eski değer (2 + 2) ÷ 2 = 2: 2 × 1 + K 1 × 4 = 6", 6, 3, (c) => [...Array.from({ length: 4 - c }, (_, k) => ["T", 1000, c === 3 || (c === 1 && k === 0) ? "unreliable" : ""]), ["K", 4000]], {}, {}, ["T"]],
  ["belirsiz, tekrar 3, 4, 1 (son çevrim hatalı): eski değer (2 + 3) ÷ 2 = 2,5, sayılırsa 8 ÷ 3 = 2,667, sayılmazsa 3,5: 2,667 × 3 + K 1 × 4 = 12", 12, 3, (c) => [...Array.from({ length: [3, 4, 1][c - 1] }, (_, k) => ["T", 3000, k === 0 ? "unreliable" : ""]), ["K", 4000]], {}, {}, ["T"]],
  ["belirsiz, 2. çevrimde hata ve kayıp birlikte (kayıp uzamış tekrar olabilir), tekrar 3, 1, 2, 1: sayılırsa 1,75, sayılmazsa 2, eski değer 5 ÷ 3: 1,75 × 4 + K 1 × 4 = 11", 11, 4, (c) => [...(c === 1 ? [["T", 4000, "unreliable"], ["T", 4000], ["T", 4000]] : c === 2 ? [["T", 4000, "unreliable"], ["T", 9000, "loss"]] : c === 3 ? [["T", 4000], ["T", 4000]] : [["T", 4000]]), ["K", 4000]], {}, {}, ["T"]],
  ["belirsiz, tek geçerli çevrimde 5 kayıt, ikinci çevrimde 1 hata: eski değer 5 × 2 = 10", 10, 2, (c) => (c === 1 ? Array(5).fill(["İş", 2000]) : [["İş", 2000, "unreliable"]]), {}, {}, ["İş"]],
];
for (const [ad, beklenen, cevrim, adimlar, frekans = {}, ayar = {}, belirsiz = []] of ELLE) test(`elle hesap · ${ad}`, () => {
  const s = etut(cevrim, adimlar, frekans); Object.assign(s.Settings, ayar);
  let i = 0; for (let c = 1; c <= cevrim; c++) for (const [, , isaret] of adimlar(c)) setRecordMark(s.Observations[i++], isaret || "");
  assert.ok(Math.abs(toplam(s) - beklenen) < 1e-9, `beklenen ${beklenen}, çıkan ${toplam(s)}`);
  assert.deepEqual(analyzeSteps(s).filter((r) => r.UnsureCycles.length).map((r) => r.Step), belirsiz, "kesin değil notu");
  // Excel çıktısı aynı sayıyı yazar: Özet sayfasındaki adım satırlarının katkısı (7. sütun) toplanır
  for (const dil of ["tr", "en"]) {
    const adlar = new Set(s.Observations.map((o) => o.Step)); const deger = (x) => (x !== null && typeof x === "object" ? x.v ?? x.value ?? x.Value : x);
    const sayfa = reportSheets(s, new Date(2026, 11, 27), dil).map((x) => x.rows ?? x.Rows ?? x.data).find((r) => r.filter((z) => adlar.has(deger(z?.[0])) && typeof deger(z[3]) === "number" && z.length >= 10).length === adlar.size);
    assert.ok(sayfa, "adım satırları bulunamadı");
    const katki = sayfa.filter((z) => adlar.has(deger(z?.[0])) && z.length >= 10).map((z) => deger(z[6]));
    assert.ok(Math.abs(katki.reduce((a, b) => a + b, 0) - beklenen) < 1e-9, `${dil}: ${katki}`);
    const not = t("x.o.timesNote", {}, dil), notlu = sayfa.filter((z) => adlar.has(deger(z?.[0])) && z.length >= 10 && z.some((x) => String(deger(x)).includes(not))).map((z) => deger(z[0]));
    assert.deepEqual(notlu, belirsiz, `${dil}: Excel'deki not`);
  }
});
test("dışarıda kaydı olmayan adımda sayı değişmez; süresi sıfır kayıt (başla-bitir aynı an) tekrar sayılmaz", () => {
  const s = etut(3, () => [["Etiketle", 2000], ["Etiketle", 0], ["Etiketle", 2000], ["Kapat", 4000]]);
  assert.equal(bul(s, "Etiketle").Times, 2); assert.equal(bul(s, "Kapat").Times, 1); assert.equal(toplam(s), 8);
});
test("bir çevrimdeki bütün kayıtları güvenilmez olan adımda sayı öteki çevrimlerden gelir", () => {
  // 4 çevrim, Bantla çevrimde 2 kez 1 sn; 2. çevrimin iki kaydı da dışarıda: 6 kayıt ÷ 3 çevrim = 2 kez.
  const s = etut(4, () => [["Bantla", 1000], ["Bantla", 1000], ["Kapat", 4000]]);
  isaretle(s, (o) => o.Step === "Bantla" && o.Cycle === 2, "unreliable");
  assert.equal(bul(s, "Bantla").Times, 2); assert.equal(toplam(s), 6);
});
test("ekran notu: adımı ve hangi çevrim olduğunu iki dilde söyler; tabloda ve Özet'teki toplam kartında", () => {
  const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8"), html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /id="times-note" hidden/); assert.match(app, /summary\.total[^\n]*timesNote\(rows\)/);
  // Tekrar 3, 2, 1; 3. çevrimin tek kaydı güvenilmez ve son çevrim: bitip bitmediği bilinmiyor.
  const s = etut(3, (c) => [...Array(4 - c).fill(["Etiket", 1000]), ["Kapat", 4000]]);
  isaretle(s, (o) => o.Step === "Etiket" && o.Cycle === 3, "unreliable");
  const r = analyzeSteps(s); assert.deepEqual(bul(s, "Etiket").UnsureCycles, [3]); assert.deepEqual(bul(s, "Kapat").UnsureCycles, []);
  assert.match(t("times.unsure", { steps: unsureSteps(r, t("times.cycle", {}, "tr")) }, "tr"), /kesin değil: Etiket \(çevrim 3\)/);
  assert.match(t("times.unsure", { steps: unsureSteps(r, t("times.cycle", {}, "en")) }, "en"), /uncertain: Etiket \(cycle 3\)/);
  assert.ok(reportSheets(s, new Date(2026, 11, 27), "tr")[0].rows.some((z) => z.some((x) => String(x).includes("kesin değil (çevrim 3)"))), "Excel");
});

// 27 Aralık 2026 (yarış): "Ölçüm hatası" yayımlanmış sürümdeki anlamını korur: yanlış basıldı, ne süresi ne tekrarı sayılır.
test("yanlış basılan kayıt hiç sayılmaz: Etiket 2 × 2 + Kapat 1 × 4 = 8 (işaret değişirse sonuç da değişir)", () => {
  // 3 çevrim; 2. çevrimde iş yapılmadan basılmış 0,3 sn'lik üçüncü bir Etiket kaydı var. İşe göre: 2 etiket × 2 sn + 4 sn.
  const s = etut(3, (c) => [["Etiket", 2000], ["Etiket", 2000], ...(c === 2 ? [["Etiket", 300]] : []), ["Kapat", 4000]]);
  isaretle(s, (o) => o.EndMs - o.StartMs === 300, "error");
  assert.equal(bul(s, "Etiket").Times, 2); assert.equal(toplam(s), 8);
  isaretle(s, (o) => o.EndMs - o.StartMs === 300, "unreliable"); // iş yapılmış olsaydı: 7 kayıt ÷ 3 çevrim × 2 + 4
  assert.ok(Math.abs(toplam(s) - (7 / 3 * 2 + 4)) < 1e-9);
});
test("yalnız ölçüm hatası ve kayıp işaretli etütte tekrar, yayımlanmış kuralla aynı: geçerli kayıt ÷ geçerli kaydı olan çevrim", () => {
  // Kural 97db987'den elle yazıldı (timesPerCycle: valid.length / çevrim sayısı); 300 rastgele etüt.
  let x = 20261227; const r = (n) => (x = (x * 1103515245 + 12345) % 2147483648) % n;
  for (let k = 0; k < 300; k++) {
    const s = etut(1 + r(8), () => ["A", "B", "C"].flatMap((a) => Array.from({ length: r(4) }, () => [a, 500 + r(5000)])));
    for (const o of s.Observations) { const z = r(10); setRecordMark(o, z < 2 ? "error" : z < 3 ? "loss" : ""); }
    const gecerli = s.Observations.filter((o) => !o.Excluded), cevrim = new Set(gecerli.map((o) => o.Cycle)).size;
    for (const a of analyzeSteps(s)) {
      const v = gecerli.filter((o) => o.Step === a.Step);
      assert.equal(a.Times, v.length && cevrim > 1 ? v.length / new Set(v.map((o) => o.Cycle)).size : 1); assert.deepEqual(a.UnsureCycles, []);
    }
  }
});
test("paket: güvenilmez işareti gidip gelir; eski paketteki Excluded ölçüm hatası kalır; Excluded olmadan işaret sayılmaz", () => {
  const s = etut(2, () => [["A", 1000], ["A", 2000], ["B", 3000]]);
  setRecordMark(s.Observations[0], "unreliable"); setRecordMark(s.Observations[1], "loss"); setRecordMark(s.Observations[3], "error");
  const m = exportPackage(s), oku = (x) => importPackage(new TextEncoder().encode(x)).Observations.map(recordMark);
  assert.deepEqual(oku(m), ["unreliable", "loss", "", "error", "", ""]);
  assert.deepEqual(oku(m.replace('"Unreliable":true', '"Bilinmeyen":true')), ["error", "loss", "", "error", "", ""], "eski sürüm alanı tanımaz: hata sayar");
  assert.deepEqual(oku(m.replace('"Unreliable":true', '"Unreliable":"evet"'))[0], "error");
  assert.ok(!("Unreliable" in setRecordMark(s.Observations[0], "error")) && !("Unreliable" in setRecordMark(s.Observations[0], "")));
});

// Rövanş (27 Aralık 2026): "Aykırıları hesaptan çıkar" uzun kaydı güvenilmez, yanlış basılmış görünen kısa kaydı ölçüm hatası yapar.
// Beklenen işaret ve toplam işin kurgusundan elle; aynı etütler C#'ta: Checks/ExtraChecks.cs "toplu çıkarma".
const isle = (s) => { const m = outlierMarks(s); for (const x of m) setRecordMark(x.Row, x.Mark); return m.map((x) => `${x.Long ? "uzun" : "kısa"} ${x.Row.Cycle}: ${x.Mark}`); };
const etiket = (c, k) => 2000 + ((c * 3 + k) % 5) * 20; // 2,00-2,08 sn
const DUGME = [
  ["yanlış basılan kısa kayıt hiç sayılmaz, uzun kayıt güvenilmez", 10, (c) => [["Etiket", c === 3 ? 9000 : etiket(c, 0)], ["Etiket", etiket(c, 1)], ...(c === 5 ? [["Etiket", 300]] : []), ["Kapat", 4000]], ["uzun 3: unreliable", "kısa 5: error"], 2],
  ["düzenli tekrarda çevrimi tamamlayan kısa kayıtta iş yapılmıştır", 10, (c) => [["Etiket", c === 4 ? 500 : etiket(c, 0)], ["Etiket", etiket(c, 1)], ["Kapat", 4000]], ["kısa 4: unreliable"], 2],
  ["çevrimde bir fazla varsa en kısası yanlış basılmıştır", 10, (c) => [["Etiket", c === 4 ? 1200 : etiket(c, 0)], ["Etiket", etiket(c, 1)], ...(c === 4 ? [["Etiket", 250]] : []), ["Kapat", 4000]], ["kısa 4: unreliable", "kısa 4: error"], 2],
  ["yarıda kesilen son çevrimde 1 sn'den kısa kayıt yanlış basma; o çevrim tekrara girmez", 10, (c) => (c === 10 ? [["Etiket", etiket(c, 0)], ["Etiket", 300]] : [["Etiket", etiket(c, 0)], ["Etiket", etiket(c, 1)], ["Etiket", etiket(c, 2)], ["Kapat", 4000]]), ["kısa 10: error"], 3],
];
for (const [ad, cevrim, adimlar, isaretler, tekrar] of DUGME) test(`toplu çıkarma · ${ad}`, () => {
  const s = etut(cevrim, adimlar); assert.deepEqual(isle(s), isaretler); assert.ok(Math.abs(bul(s, "Etiket").Times - tekrar) < 1e-9, String(bul(s, "Etiket").Times));
});
test("toplu çıkarma · düzensiz tekrarda 1 sn'den uzun kısa kayıt iş, 1 sn'den kısa kayıt yanlış basma", () => {
  const s = etut(9, (c) => [...Array.from({ length: 1 + c % 3 }, (_, k) => ["Taşı", 6000 + ((c * 3 + k) % 5) * 60]), ...(c === 2 ? [["Taşı", 1800]] : c === 7 ? [["Taşı", 400]] : []), ["Kapat", 4000]]);
  assert.deepEqual(isle(s), ["kısa 2: unreliable", "kısa 7: error"]);
});
test("toplu çıkarma: tek cümlede ne yapacağını söyler, geri alma düğmesi var", () => {
  const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8"), html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /id="undo-outliers"[^>]*hidden/); assert.match(app, /on\("undo-outliers"/);
  assert.match(t("msg.excludeOutliersConfirm", { what: `${t("outliers.long", { n: 2 }, "tr")}; ${t("outliers.shortError", { n: 1 }, "tr")}` }, "tr"), /^2 uzun kayıt: süresi güvenilmez; 1 kısa kayıt: yanlış basıldı\./);
});
