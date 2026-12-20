// Gerçek videolu demo (Aralık 2026). Sitedeki "Demo etüdü aç" ve "Hazır sonucu gör" artık sentetik animasyonu değil,
// gerçek bir iş videosunu (Pexels, paket etiketleme) açar. Sentetik depo etüdü yalnız test fikstürü olarak kalır (?demo=sentetik).
// Hata defteri: "Gerçek video kararı Duruş'ta uygulandı, Zaman Etüdü'nde demo sentetik kaldı" (20 Aralık 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importPackage, analyzeSteps, analyzeCycles, totalStandard, incompleteCycles, classShares, INFO_FIELDS } from "../js/core.js";

const root = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root));
const load = (f) => importPackage(new Uint8Array(read(`demo/${f}`)));
const FILES = { tr: "gercek-etiketleme-etudu.vzetud", en: "real-labelling-study.vzetud" };

test("sitenin açtığı demo gerçek video paketidir, sentetik fikstür yalnız ?demo=sentetik ile açılır", () => {
  const app = read("Web/js/app.js").toString("utf8");
  const real = app.slice(app.indexOf("const REAL_DEMOS"), app.indexOf("const FIXTURE_DEMOS"));
  assert.match(real, /gercek-etiketleme-etudu\.vzetud/);
  assert.match(real, /real-labelling-study\.vzetud/);
  assert.doesNotMatch(real, /sentetik|synthetic/i, "sitenin varsayılan demosu sentetik dosyaya dönmüş");
  assert.match(app, /get\("demo"\) === "sentetik" \? FIXTURE_DEMOS : REAL_DEMOS/);
  const desktop = read("Desktop/MainWindow.xaml.cs").toString("utf8");
  assert.match(desktop, /: \(L\.Lang == "tr" \? \("gercek-etiketleme-etudu\.vzetud"/, "Windows sürümünün demosu da gerçek video");
});

test("demo videosu gerçek çekim: sentetik üreticinin başlığını taşımaz, sitedeki kopya kökle aynı", () => {
  const video = read("demo/gercek-etiketleme.mp4");
  assert.ok(video.length > 500_000, "video çok küçük; animasyon olabilir");
  for (const header of ["SENTETİK DEPO DEMOSU", "SYNTHETIC WAREHOUSE DEMO"])
    assert.ok(!video.includes(Buffer.from(header, "utf8")), `videoda sentetik başlık var: ${header}`);
  for (const f of ["gercek-etiketleme.mp4", ...Object.values(FILES)])
    assert.ok(read(`demo/${f}`).equals(read(`Web/demo/${f}`)), `Web/demo/${f} kökteki demo/ ile aynı değil`);
});

test("iki dildeki gerçek demo aynı ölçümleri taşır; adım tanımı ve etüt bilgileri dolu, kaynak yazılı", () => {
  const [tr, en] = [load(FILES.tr), load(FILES.en)];
  for (const [lang, st] of [["tr", tr], ["en", en]]) {
    assert.equal(st.Code, "DEMO-02");
    assert.equal(st.ExpectedVideoName, "gercek-etiketleme.mp4");
    assert.equal(st.Steps.length, 4, lang);
    for (const s of st.Steps) assert.ok(s.Note && s.Note.length > 5, `${lang}: ${s.Name} bitiş anı boş`);
    for (const k of INFO_FIELDS) assert.ok(st.Info[k], `${lang}: ${k} boş`);
    assert.match(st.Info.Note, /Pexels/, `${lang}: video kaynağı yazılı değil`);
  }
  assert.deepEqual(tr.Observations.map((o) => [o.StartMs, o.EndMs, o.Cycle, o.Excluded]), en.Observations.map((o) => [o.StartMs, o.EndMs, o.Cycle, o.Excluded]));
});

test("gerçek demonun sonuçları (README tablosu bu sayılara dayanır)", () => {
  const st = load(FILES.tr);
  const rows = analyzeSteps(st);
  const by = Object.fromEntries(rows.map((r) => [r.Step, r]));
  assert.equal(by["Etiketi hazırla"].Mean, 3.975);
  assert.equal(by["Etiketi yapıştır"].Mean, 1.775);
  assert.equal(by["Paketi düzelt"].Mean, 1.2);
  assert.equal(by["Paketi düzelt"].Excluded, 1, "video bitince kesilen adım standarda girmez");
  assert.equal(by["Paketi yığına koy"].Mean, 1.1);
  assert.ok(rows.every((r) => r.Sufficiency === "Yetersiz"), "iki çevrim yetersiz: uygulama bunu söylemeli");
  assert.ok(Math.abs(totalStandard(rows).Total - 9.2575) < 1e-9);
  assert.deepEqual(analyzeCycles(st).map((c) => c.Elapsed), [8.6, 7.5]);
  assert.deepEqual(incompleteCycles(st), []);
  const shares = classShares(st);
  assert.equal(shares.ByClass.VA, 3550);
  assert.equal(shares.AllMs, 16100);
});
