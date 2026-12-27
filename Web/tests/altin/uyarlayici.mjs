// "Bir soruyu koştur" uyarlayıcısı (bu projeye özgü tek JavaScript parçası; karşılaştırma ve karar yaris.mjs'te).
// yukle(kök): o klasördeki sürümün modülleri. kostur(sürüm, soru): { gorunum: { hesap: {…}, paket: {…}, … }, uyari } ya da { hata }.
// Yayındaki sürümde henüz olmayan bir işlevi kullanan alan koşullu yazılır (ör. unreliableTime); yoksa eski sürüm bütün soruyu koşamaz.
// Görünümler: aynı sayı hesapta, paketten ve tarayıcı kaydından açınca, Türkçe ve İngilizce Excel dosyasında aynı olmalı.
import { pathToFileURL } from "node:url";
import { join } from "node:path";

export async function yukle(kok) {
  const al = (ad) => import(pathToFileURL(join(kok, "Web", "js", ad)).href);
  const [core, adv, rapor, yedek, dil] = await Promise.all(["core.js", "advanced.js", "report.js", "backup.js", "i18n.js"].map(al));
  return { core, adv, rapor, yedek, t: dil.t };
}

const ISARET = { g: "unreliable", k: "loss", h: "error" };

export function etutKur({ core }, g) {
  const s = g.ayar, adim = g.adim.map((a) => ({ sinif: "", her: 1, ...a }));
  const Settings = { ...core.newSettings(), Confidence: s.guven ?? 95, TargetError: s.hedef ?? 5, Pace: s.tempo, Allowance: s.pay, AllowanceMethod: s.yontem,
    RepeatedLow: Boolean(s.tekrar), GroupMs: s.grup ?? 100, Stable: s.kararli === true,
    ...(s.tekrar === "lowest" ? { RepeatedRule: "lowest" } : {}), ...(s.makinePayi === false ? { MachineAllowance: false } : {}) };
  return core.newStudy({
    Name: "Altın soru", Code: "ALTIN", ExpectedVideoName: "video.mp4", Settings, Takt: g.takt ?? null, Basis: g.dayanak ?? "confirmed",
    ExtraVideos: Array.from({ length: (g.video ?? 1) - 1 }, (_, i) => ({ Name: `video${i + 2}.mp4` })),
    Observations: g.kayit.map(([Cycle, no, StartMs, EndMs, isaret, puan]) => {
      const o = core.newObservation({ Cycle, Step: adim[no].ad, Classification: adim[no].sinif, StartMs, EndMs, ...(puan ? { Rating: puan } : {}) });
      if (isaret) core.setRecordMark(o, ISARET[isaret]);
      if (isaret && !core.RECORD_MARKS.includes(ISARET[isaret])) o.Excluded = true; // işareti tanımayan sürümde kullanıcının yapabildiği tek şey
      return o;
    }),
    Steps: g.listesiz ? [] : adim.map((a) => ({ Name: a.ad, Classification: a.sinif, ...(a.tur ? { Type: a.tur } : {}), ...(a.es ? { Concurrent: true } : {}), ...(a.ist ? { Station: a.ist } : {}) })),
    Frequency: new Map(adim.filter((a) => a.her > 1).map((a) => [a.ad, a.her])),
    StepPace: new Map(adim.filter((a) => a.tempo).map((a) => [a.ad, a.tempo]))
  });
}

const YETER = { "Yeterli": "evet", "Yetersiz": "hayir", "Hesaplanamıyor": "na" };
const paylar = (o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => k && v > 0));

/** Etüdün ekranda kullanılan bütün sayıları, beklenen dosyasındaki alan adlarıyla. */
function hesap({ core, adv }, study) {
  const rows = core.analyzeSteps(study), sum = core.totalStandard(rows), adim = {};
  for (const r of rows) adim[r.Step] = {
    n: r.Count, disi: r.Excluded, ort: r.Mean, medyan: r.Median, enaz: r.Min, encok: r.Max, sapma: r.Deviation, t: r.CriticalT, hata: r.ErrorPercent,
    yeter: YETER[r.Sufficiency] ?? r.Sufficiency, gereken: r.Sufficiency === "Yetersiz" ? core.requiredObservations(r, study.Settings) : null,
    baz: r.Base, normal: r.Normal, std: r.Standard, tekrar: r.Count || r.Contribution !== null ? r.Times : null, katki: r.Contribution
  };
  const spread = core.studyCycleSpread(study), cycles = core.analyzeCycles(study), rec = core.recommendedCycles(study), shares = core.classShares(study);
  const say = core.sufficiencyCounts(rows), sn = (x) => x.Ms / 1000, ham = (liste) => liste.reduce((t, o) => t + o.EndMs - o.StartMs, 0) / 1000;
  const genel = {
    toplam: sum.Total, eszamanli: sum.Concurrent, eksik: sum.Incomplete, yetersiz: say.Insufficient, hesaplanamayan: say.NotComputable,
    kayip: sn(core.lossTime(study)), yanlisBasma: sn(core.errorTime(study)), ...(core.unreliableTime ? { guvenilmez: sn(core.unreliableTime(study)) } : {}),
    ham: ham(study.Observations), hamGiren: ham(study.Observations.filter((o) => !o.Excluded)), aykiri: adv.outliers(study).reduce((t, x) => t + x.Rows.length, 0),
    cevrim: { n: spread.Count, ort: spread.Mean, cv: spread.Variation, yarim: spread.Rows.filter((c) => c.Incomplete).map((c) => c.Cycle).join(" "),
      isyuku: cycles.reduce((t, c) => t + c.Workload, 0), gecen: cycles.reduce((t, c) => t + c.Elapsed, 0), tablo: rec.Table, taban: rec.Floor }
  };
  if (shares.AllMs) genel.pay = paylar(Object.fromEntries(Object.entries(shares.ByClass).map(([k, v]) => [k, (v / shares.AllMs) * 100])));
  const video = core.videoSpread(study).filter((v) => v.Cycles);
  if (video.length) genel.video = Object.fromEntries(video.map((v) => [`v${v.Clip + 1}`, v.Mean]));
  if (study.Takt) {
    const k = adv.taktCheck(study, rows);
    if (k.Operator !== null) genel.takt = { yuk: k.Operator, doluluk: k.Load, operator: k.Operators, enAz: adv.lineBalance(study).MinOperators, makine: k.MachineOver.join(" ") };
  }
  if (study.Takt) genel.dagitim = [...adv.autoBalance(study).values()].join(" ");
  const denge = adv.lineBalance(study);
  if (denge.Stations.length) genel.denge = { verim: denge.Efficiency, darbogaz: denge.Bottleneck, enb: denge.Max };
  if (sum.Total !== null) {
    const is = adv.standardWork(study);
    genel.operatorSuresi = is.Operator;
    if (sum.Concurrent === null) genel.isSuresi = is.Total;
  }
  return { genel, adim, uyari: rows.some((r) => r.UnsureCycles?.length) };
}

/** Yazılan .xlsx baytlarından sayfalar: sıralı [{ ad, satir: [[hücre…]…] }]. */
async function excel({ yedek }, bayt) {
  const metin = new Map((await yedek.unzip(bayt)).map((f) => [f.name, new TextDecoder().decode(f.data)]));
  const coz = (s) => s.replace(/&(lt|gt|quot|amp);/g, (_, k) => ({ lt: "<", gt: ">", quot: "\"", amp: "&" })[k]);
  const sutun = (ref) => [...ref.replace(/\d/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  return [...metin.get("xl/workbook.xml").matchAll(/<sheet name="([^"]*)"/g)].map(([, ad], i) => ({
    ad: coz(ad), satir: [...metin.get(`xl/worksheets/sheet${i + 1}.xml`).matchAll(/<row [^>]*>(.*?)<\/row>/gs)].map(([, r]) => {
      const cikti = [];
      for (const [, ref, v, m] of r.matchAll(/<c r="([A-Z]+\d+)"[^>]*?(?:\/>|>(?:<v>([^<]*)<\/v>|<is><t[^>]*>([^<]*)<\/t><\/is>)<\/c>)/g)) cikti[sutun(ref)] = v !== undefined ? Number(v) : m !== undefined ? coz(m) : null;
      return cikti;
    })
  }));
}

/** Excel dosyasındaki sayılar. Kullanıcı bu dosyayı paylaşır: hesap doğru, dosya yanlış olamaz. */
async function excelden(surum, study, lang) {
  const { rapor, t } = surum, tx = (k) => t(k, {}, lang), sayfa = await excel(surum, rapor.reportBytes(study, new Date(0), lang));
  const bul = (k) => sayfa.find((s) => s.ad === tx(k))?.satir ?? [];
  const ozet = bul("x.sheet.summary"), ayrac = ozet.findIndex((r) => r[0] === tx("x.o.steps").split("|")[0]);
  const hucre = (k) => ozet.slice(0, ayrac).find((r) => r[0] === k)?.[1];
  const deger = (k) => hucre(tx(k)) ?? null;
  const etiket = { standart: tx("x.o.total"), ortalama: tx("w.x.average"), gecici: tx("w.x.provisional") };
  const ad = Object.keys(etiket).find((k) => ozet.some((r) => r[0] === etiket[k])) ?? null;
  const genel = { etiket: ad, toplam: hucre(etiket[ad]) ?? null, eszamanli: deger("x.o.concurrent"), kapasite: deger("x.o.rate"), yetersiz: deger("x.o.insufficient"), hesaplanamayan: deger("x.o.notComputable"),
    kayip: deger("x.o.loss") ?? 0, yanlisBasma: deger("x.o.error") ?? 0, guvenilmez: deger("x.o.unreliable") ?? 0, aykiri: deger("x.o.outliers") ?? 0, cevrim: { n: deger("x.o.cycles"), cv: deger("x.o.cv") } };
  const pay = ozet.filter((r) => String(r[0]).startsWith(tx("x.o.share") + " ")).map((r) => [String(r[0]).slice(tx("x.o.share").length + 1), r[1]]);
  if (pay.length) genel.pay = Object.fromEntries(pay.filter(([k]) => ["VA", "SVA", "NVA"].includes(k)));
  if (study.Takt && ad === "standart" && genel.toplam !== null) genel.takt = { doluluk: deger("x.o.load"), operator: deger("x.o.operators"), makine: (deger("x.o.machineOver") ?? "").replaceAll(", ", " ") };
  if (deger("x.o.eff") !== null) genel.denge = { verim: deger("x.o.eff"), darbogaz: deger("x.o.bottleneck") };
  const ham = bul("x.sheet.raw").slice(1), topla = (l) => l.reduce((s, r) => s + r[6], 0);
  Object.assign(genel, { hamBitis: ham.reduce((s, r) => s + r[5], 0), ham: topla(ham), hamGiren: topla(ham.filter((r) => r[8] === tx("mark.short.in"))) });
  const cevrim = bul("x.sheet.cycles").slice(1);
  Object.assign(genel.cevrim, { gecen: cevrim.reduce((s, r) => s + r[1], 0), isyuku: cevrim.reduce((s, r) => s + r[2], 0) });
  const adim = {}, bos = (v) => v ?? null;
  for (const r of ozet.slice(ayrac + 1)) if (r.length) adim[r[0]] = { n: r[2], std: bos(r[4]), katki: bos(r[6]), gereken: bos(r[9]) };
  for (const r of bul("x.sheet.steps").slice(1)) {
    if (!adim[r[0]]) { adim[r[0]] = { n: "Özet sayfasında yok" }; continue; }
    if (bos(r[13]) !== adim[r[0]].std || bos(r[15]) !== adim[r[0]].katki) adim[r[0]].std = "Özet ve Adım analizi sayfaları farklı";
    Object.assign(adim[r[0]], { disi: r[2], ort: bos(r[3]), medyan: bos(r[4]), enaz: bos(r[5]), encok: bos(r[6]), sapma: bos(r[7]), t: bos(r[8]), hata: bos(r[9]), baz: bos(r[11]), normal: bos(r[12]) });
  }
  return { genel, adim };
}

const paketle = ({ core }, study) => core.importPackage(new TextEncoder().encode(core.exportPackage(study)));
const kaydet = ({ core }, study) => core.fromRecord(structuredClone(core.toRecord(study)));

async function gorunumler(surum, study) {
  const h = hesap(surum, study);
  return { uyari: h.uyari, gorunum: { hesap: h, paket: hesap(surum, paketle(surum, study)), kayıt: hesap(surum, kaydet(surum, study)),
    "Excel TR": await excelden(surum, study, "tr"), "Excel EN": await excelden(surum, study, "en") } };
}

const TUR = {
  async etut(v, g) {
    const study = etutKur(v, g);
    if (g.dugme) {
      if (v.adv.outlierMarks) for (const x of v.adv.outlierMarks(study)) v.core.setRecordMark(x.Row, x.Mark);
      else for (const x of v.adv.outliers(study)) x.Rows.forEach((o) => { o.Excluded = true; });
    }
    return gorunumler(v, study);
  },
  async paket(v, g) {
    const study = v.core.importPackage(new TextEncoder().encode(g.metin)), r = v.core.analyzeSteps(study);
    return { genel: { toplam: v.core.totalStandard(r).Total, n: r.reduce((s, x) => s + x.Count, 0) } };
  },
  sayi: (v, g) => ({ genel: { deger: v.core.parseNumber(g.metin, "Alan", g.dil) } }),
  konum: (v, g) => ({ genel: { deger: v.core.parseTime(g.metin, "Alan") } }),
  async ornekleme(v, g) {
    const study = v.core.newStudy({ Name: "Altın", Code: "ALTIN", StudyType: "sampling", SampleError: g.hedef, Settings: { ...v.core.newSettings(), Confidence: g.guven },
      Categories: g.kategori.map(([Name, Classification]) => ({ Name, Classification })), Samples: g.gozlem.map((k, i) => ({ AtMs: i * 1500, Category: g.kategori[k][0] })) });
    const oku = (s) => {
      const r = v.adv.analyzeSampling(s);
      return { genel: { n: r.N, hedef: v.adv.sampleGoal(r), kalan: v.adv.samplesLeft(s), listede: v.adv.measureCount(s), pay: paylar(r.ByClass) },
        adim: Object.fromEntries(r.Rows.map((x) => [x.Category, { sayi: x.Count, pay: x.Share, alt: x.Low, ust: x.High, gereken: x.Required }])) };
    };
    const tx = (k) => v.t(k, {}, "tr"), sayfa = await excel(v, v.rapor.reportBytes(study, new Date(0), "tr")), ozet = sayfa.find((s) => s.ad === tx("x.sheet.summary")).satir;
    const satir = sayfa.find((s) => s.ad === tx("x.sheet.sampling")).satir.slice(1);
    return { gorunum: { hesap: oku(study), paket: oku(paketle(v, study)), kayıt: oku(kaydet(v, study)), "Excel TR": { genel: { n: ozet.find((r) => r[0] === tx("x.o.n"))[1], hedef: ozet.find((r) => r[0] === tx("x.o.required"))[1] },
      adim: Object.fromEntries(satir.map((r) => [r[0], { sayi: r[2], pay: r[3], alt: r[4], ust: r[5], gereken: r[6] }])) } } };
  },
  karsilastirma(v, g) {
    const r = v.core.compareStudies(etutKur(v, g.once), etutKur(v, g.sonra));
    return { genel: { once: r.Before, sonra: r.After, fark: r.Diff, yuzde: r.DiffPercent, satir: r.Rows.length, ortak: r.Common },
      adim: Object.fromEntries(r.Rows.map((x) => [x.Step, { once: x.Before, sonra: x.After, fark: x.Diff }])) };
  },
  gozlemci(v, g) {
    const r = v.core.observerAgreement(etutKur(v, g.a), etutKur(v, g.b));
    return { genel: { satir: r.Rows.length, bakilacak: r.Checked }, adim: Object.fromEntries(r.Rows.map((x) => [x.Step,
      { ortA: x.MeanA, ortB: x.MeanB, yuzde: x.DiffPercent, bas: x.StartDiff, bit: x.EndDiff, cift: x.Pairs, essiz: x.Unmatched, durum: x.Status === "ok" ? "tamam" : "bak" }])) };
  },
  pay(v, g) {
    const r = v.core.suggestAllowance({ Weight: g.kg, Personal: g.kisisel, ...g.cevap });
    return { genel: { kisisel: r.Personal, yorgunluk: r.Fatigue, toplam: r.Total } };
  },
  yuvarla: (v, g) => ({ genel: { paylar: v.core.roundShares(g.paylar, g.basamak).join(" ") } }),
  kopya(v, g) {
    const s = v.core.copySteps(etutKur(v, g));
    return { genel: { ad: s.map((x) => x.Name).join(" "), eszamanli: s.filter((x) => x.Concurrent).map((x) => x.Name).join(" "), tur: s.map((x) => x.Type ?? "").join("") } };
  },
  yeniEtut(v, g) {
    const study = v.core.newStudy({ Settings: { ...v.core.newStudySettings(), Pace: g.tempo, Allowance: g.pay }, Observations: [v.core.newObservation({ Step: "Topla", EndMs: g.sure * 1000 })] });
    return { genel: { toplam: v.core.totalStandard(v.core.analyzeSteps(study)).Total } };
  },
  async yedek(v, g) {
    const liste = Array.from({ length: g.adet }, (_, i) => v.core.newStudy({ Name: `Etüt ${i + 1}`, Code: `E-${i + 1}`, Observations: [v.core.newObservation({ Step: "Topla", EndMs: (i + 1) * 1000 })] }));
    const y = v.yedek.makeBackup(liste, new Date(2026, 0, 1)), r = await v.yedek.readBackup(y.bytes);
    return { genel: { alinan: y.count, acilan: r.add.length, acilamayan: r.failed.length, sure: r.add.reduce((s, x) => s + v.core.analyzeSteps(x)[0].Mean, 0) } };
  },
  ortusme: (v, g) => ({ genel: { var: v.core.overlappingRecord(g.kayit.map(([StartMs, EndMs]) => v.core.newObservation({ StartMs, EndMs })), ...g.aralik) !== null } }),
  tamCevrim: (v, g) => ({ genel: { n: v.core.fullCycles(etutKur(v, g)) } })
};

/** Uygulamanın kendi hatası "red" (kullanıcı nedeni görür), başka her hata "çöktü". */
export async function kostur(surum, soru) {
  try {
    const { gorunum, uyari = false, ...tek } = await TUR[soru.tur](surum, soru.girdi);
    for (const g of Object.values(gorunum ?? {})) delete g.uyari;
    return { gorunum: gorunum ?? { hesap: tek }, uyari };
  } catch (e) {
    return { hata: e instanceof surum.core.ValidationError || e instanceof surum.core.PackageError ? "red" : `çöktü: ${e.message}` };
  }
}

/** Önceki sürümün yazdığı paket ve tarayıcı kaydı, bu sürümde açılınca. Beklenen: o sürümün gösterdiği sayılar (kayit.beklenen). */
export async function eskiKayit(surum, kayit) {
  try {
    const { core } = surum, ac = (s) => ozetle(surum, s);
    const paket = ac(core.importPackage(new TextEncoder().encode(kayit.paket))), yerel = ac(core.fromRecord(structuredClone(kayit.kayit)));
    return { gorunum: { paket, kayıt: yerel }, uyari: false };
  } catch (e) {
    return { hata: `açılmadı: ${e.message}` };
  }
}

/** Eski sürümlerde de bulunan az sayıda sonuç: toplam ve adım katkıları (iş örneklemesinde paylar). */
export function ozetle({ core, adv }, study) {
  if (study.StudyType === "sampling") {
    const r = adv.analyzeSampling(study);
    return { genel: { n: r.N, gereken: r.Required }, adim: Object.fromEntries(r.Rows.map((x) => [x.Category, { pay: x.Share, alt: x.Low, ust: x.High }])) };
  }
  const rows = core.analyzeSteps(study), s = core.studyCycleSpread(study), pay = core.classShares(study);
  return { genel: { toplam: core.totalStandard(rows).Total, cevrim: s.Count, ort: s.Mean, pay: paylar(Object.fromEntries(Object.entries(pay.ByClass).map(([k, v]) => [k, (v / pay.AllMs) * 100]))) },
    adim: Object.fromEntries(rows.map((r) => [r.Step, { n: r.Count, disi: r.Excluded, baz: r.Base, std: r.Standard, katki: r.Contribution, hata: r.ErrorPercent }])) };
}
