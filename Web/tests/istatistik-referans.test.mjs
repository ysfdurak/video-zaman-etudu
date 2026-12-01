// İstatistiksel doğrulama (denetim GH-006): hesaplar, uygulamadan BAĞIMSIZ kaynaklardaki bilinen sonuçlarla karşılaştırılır.
// Eşdeğerlik testi (parity) C# ile JS'nin aynı olduğunu söyler; bu test ikisinin de DOĞRU olduğunu söyler.
// Kaynaklar: Student t ve standart normal tabloları (her istatistik kitabının eki), Excel PERCENTILE.INC (= R tip 7),
// elle hesaplanmış küçük örnekler (hesap adımları yorumda).
import test from "node:test";
import assert from "node:assert/strict";
import { studentInv, newStudy, analyzeSteps } from "../js/core.js";
import { normalInv, quantile, analyzeSampling } from "../js/advanced.js";

const yakin = (a, b, tol, etiket) => assert.ok(Math.abs(a - b) <= tol, `${etiket}: ${a} ≠ ${b} (±${tol})`);

test("Student t kritik değerleri basılı tabloyla aynı (3 basamak)", () => {
  // [sd, güven %, tablo değeri]
  for (const [df, g, t] of [[1, 95, 12.706], [2, 95, 4.303], [4, 95, 2.776], [5, 95, 2.571], [10, 95, 2.228], [29, 95, 2.045],
    [10, 90, 1.812], [20, 99, 2.845], [60, 95, 2.0], [120, 99, 2.617]]) {
    yakin(studentInv(df, (1 + g / 100) / 2), t, 0.0015, `t(${df}, %${g})`);
  }
});

test("standart normal z değerleri tabloyla aynı", () => {
  for (const [g, z] of [[90, 1.645], [95, 1.96], [99, 2.576]]) yakin(normalInv((1 + g / 100) / 2), z, 0.0006, `z %${g}`);
});

test("hata yüzdesi ve standart süre: elle hesaplanmış örnek", () => {
  // Gözlemler 10, 12, 11, 13, 9 sn → x̄ = 11, s = √(10/4) = 1,5811, t(4; %95) = 2,7764
  // hata % = t·s / (√n · x̄) · 100 = 2,7764·1,5811 / (2,2361·11) · 100 = %17,85 → hedef %5 için "Yetersiz"
  // Tempo %110 → normal = 11 · 1,10 = 12,1 sn; tolerans %15 → standart = 12,1 / 0,85 = 14,235 sn
  let t0 = 0;
  const obs = [10, 12, 11, 13, 9].map((s, i) => { const o = { StartMs: t0, EndMs: t0 + s * 1000, Step: "Toplama", Classification: "VA", Excluded: false, Cycle: i + 1 }; t0 += s * 1000 + 500; return o; });
  const study = newStudy({ Name: "R", Code: "R", Settings: { Confidence: 95, TargetError: 5, Pace: 110, Allowance: 15, RepeatedLow: false, GroupMs: 100, Stable: false }, Observations: obs });
  const [r] = analyzeSteps(study);
  yakin(r.Mean, 11, 1e-12, "ortalama");
  yakin(r.Deviation, Math.sqrt(2.5), 1e-12, "örneklem std sapma (n−1)");
  yakin(r.CriticalT, 2.7764, 0.0001, "t");
  yakin(r.ErrorPercent, 17.85, 0.01, "hata %");
  assert.equal(r.Sufficiency, "Yetersiz");
  yakin(r.Normal, 12.1, 1e-12, "normal");
  yakin(r.Standard, 12.1 / 0.85, 1e-12, "standart (tolerans vardiya payı olarak: N ÷ (1 − a))");
  // Varsayım notu: ILO/Niebel'in "normal × (1 + a)" yöntemi burada 13,915 sn verirdi (%2,3 düşük). Uygulama ÷(1−a) kullanır;
  // yardım metni bunu yazar. Kurum diğer yöntemi kullanıyorsa toleransı a' = a/(1+a) olarak girmelidir.
  yakin(12.1 * 1.15, 13.915, 1e-9, "alternatif yöntem karşılaştırması");
});

test("çeyrekler Excel PERCENTILE.INC (R tip 7) ile aynı; IQR aykırı sınırı", () => {
  const v = [1, 2, 3, 4, 100];
  // Excel: PERCENTILE.INC({1;2;3;4;100}; 0,25) = 2 ; 0,75 = 4 → üst sınır 4 + 1,5·2 = 7 → 100 aykırı
  assert.equal(quantile(v, 0.25), 2); assert.equal(quantile(v, 0.75), 4);
  // Çift sayılı örnek: {2;4;6;8} → %25 = 3,5 ; %75 = 6,5 (Excel aynı)
  assert.equal(quantile([2, 4, 6, 8], 0.25), 3.5); assert.equal(quantile([2, 4, 6, 8], 0.75), 6.5);
});

test("iş örneklemesi gereken gözlem sayısı: n = z²·p(1−p)/e² (yuvarlama yukarı)", () => {
  // p = %30, e = %5, %95 güven → 1,96²·0,3·0,7 / 0,05² = 322,7 → 323 (iş etüdü kitaplarındaki klasik örnek)
  const Samples = [...Array(30).fill("Bekleme"), ...Array(70).fill("İş")].map((Category, i) => ({ Category, Ms: i * 1000 }));
  const r = analyzeSampling({ Samples, Categories: [{ Name: "Bekleme", Classification: "NVA" }, { Name: "İş", Classification: "VA" }], Settings: { Confidence: 95 }, SampleError: 5 });
  assert.equal(r.Rows.find((x) => x.Category === "Bekleme").Required, 323);
  yakin(r.Rows[0].Half, 1.96 * Math.sqrt(0.3 * 0.7 / 100) * 100, 0.01, "güven aralığı yarı genişliği");
});
