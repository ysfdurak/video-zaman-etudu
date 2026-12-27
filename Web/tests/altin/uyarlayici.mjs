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
    Observations: g.kayit.map(([Cycle, no, StartMs, EndMs, isaret, puan, not]) => {
      const o = core.newObservation({ Cycle, Step: adim[no].ad, Classification: adim[no].sinif, StartMs, EndMs, ...(puan ? { Rating: puan } : {}), ...(not ? { Note: not } : {}) });
      if (isaret) core.setRecordMark(o, ISARET[isaret]);
      if (isaret && !core.RECORD_MARKS.includes(ISARET[isaret])) o.Excluded = true; // işareti tanımayan sürümde kullanıcının yapabildiği tek şey
      return o;
    }),
    Steps: g.listesiz ? [] : adim.map((a) => ({ Name: a.ad, Classification: a.sinif, ...(a.tur ? { Type: a.tur } : {}), ...(a.es ? { Concurrent: true } : {}), ...(a.ist ? { Station: a.ist } : {}) })),
    Frequency: new Map(adim.filter((a) => a.her > 1).map((a) => [a.ad, a.her])),
    StepPace: new Map(adim.filter((a) => a.tempo).map((a) => [a.ad, a.tempo]))
  });
}

// Excel sütunları başlık adıyla bulunur: araya sütun eklenmesi zararsızdır. Adı değişmiş sütun, sütun sayısı aynıysa eski yerinden okunur.
const SUTUN = {
  ham: ["cevrim adim basMs bitMs bas bit sure sinif yer", { tr: "Çevrim|Adım|Başlangıç (ms)|Bitiş (ms)|Başlangıç (sn)|Bitiş (sn)|Süre (sn)|Sınıf|Hesaptaki yeri", en: "Cycle|Step|Start (ms)|End (ms)|Start (s)|End (s)|Duration (s)|Class|In the calculation" }],
  adim: ["ad n disi ort medyan enaz encok sapma t hata yeter baz normal std her katki yontem", {
    tr: "Adım|Geçerli n|Dışlanan n|Ortalama (sn)|Medyan (sn)|Min (sn)|Maks (sn)|Örneklem std sapması|Kritik t|Bağıl hata (%)|Yeterlilik|Baz (sn)|Normal (sn)|Standart (sn)|Her N çevrimde|Standart katkı (sn/çevrim)|Yöntem",
    en: "Step|Valid n|Excluded n|Mean (s)|Median (s)|Min (s)|Max (s)|Sample std dev|Critical t|Relative error (%)|Sufficiency|Base (s)|Normal (s)|Standard (s)|Every N cycles|Standard contribution (s/cycle)|Method" }],
  cevrim: ["no gecen isyuku", { tr: "Çevrim|Ölçülen geçen süre (sn)|İş yükü (sn)", en: "Cycle|Measured elapsed time (s)|Workload (s)" }],
  ozet: ["ad sinif n tempo std her katki pay yeter gereken aciklama", { tr: "Adım|Sınıf|Geçerli n|Tempo (%)|Standart (sn)|Her N çevrimde|Katkı (sn/çevrim)|Pay (%)|Yeterlilik|Gereken n (yaklaşık)|Bitiş anı / açıklama",
    en: "Step|Class|Valid n|Pace (%)|Standard (s)|Every N cycles|Contribution (s/cycle)|Share (%)|Sufficiency|Required n (approx.)|End point / description" }],
  ornek: ["ad sinif sayi pay alt ust gereken", { tr: "Kategori|Sınıf|Gözlem|Pay (%)|Alt sınır (%)|Üst sınır (%)|Gereken gözlem", en: "Category|Class|Observations|Share (%)|Lower bound (%)|Upper bound (%)|Required observations" }]
};
/** Başlık satırı ve altındaki satırlar → [{ alan: değer }]. Bulunamayan sütun "sütun yok" okunur ve yanlış sayılır. */
function tablo(satirlar, tur, lang, ek = {}) {
  const bas = satirlar[0] ?? [], alan = SUTUN[tur][0].split(" "), ad = SUTUN[tur][1][lang].split("|"), yer = {}, ekAdlari = Object.values(ek);
  const asil = bas.filter((x) => !ekAdlari.includes(x)).length;
  alan.forEach((a, i) => { const j = bas.indexOf(ad[i]); yer[a] = j >= 0 ? j : asil === ad.length && !ad.includes(bas[i]) ? i : -1; });
  for (const [a, x] of Object.entries(ek)) if (bas.includes(x)) yer[a] = bas.indexOf(x);
  return satirlar.slice(1).filter((r) => r.length).map((r) => Object.fromEntries(Object.entries(yer).map(([a, j]) => [a, j < 0 ? "sütun yok" : r[j] ?? null])));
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
  const sirali = [...study.Observations].sort((a, b) => a.StartMs - b.StartMs || a.EndMs - b.EndMs), dizi = (alan) => sirali.map((o) => o[alan] || "-").join(" | ");
  Object.assign(genel, { notlar: dizi("Note"), puanlar: dizi("Rating") });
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
  const ham = tablo(bul("x.sheet.raw"), "ham", lang, { not: tx("x.note"), puan: tx("x.rating"), video: tx("x.rawVideo") }), topla = (l) => l.reduce((s, r) => s + r.sure, 0);
  Object.assign(genel, { notlar: ham.map((r) => r.not || "-").join(" | "), puanlar: ham.map((r) => r.puan || "-").join(" | ") });
  Object.assign(genel, { hamBitis: ham.reduce((s, r) => s + r.bit, 0), ham: topla(ham), hamGiren: topla(ham.filter((r) => r.yer === tx("mark.short.in"))) });
  const cevrim = tablo(bul("x.sheet.cycles"), "cevrim", lang);
  Object.assign(genel.cevrim, { gecen: cevrim.reduce((s, r) => s + r.gecen, 0), isyuku: cevrim.reduce((s, r) => s + r.isyuku, 0) });
  const adim = {}, her = lang === "tr" ? "herTR" : "herEN";
  for (const r of tablo(ozet.slice(ayrac), "ozet", lang)) adim[r.ad] = { n: r.n, std: r.std, katki: r.katki, katkiPayi: r.pay, gereken: r.gereken, [her]: String(r.her) };
  for (const { ad, n, std, katki, her: hucre, yeter, yontem, ...r } of tablo(bul("x.sheet.steps"), "adim", lang)) {
    if (!adim[ad]) { adim[ad] = { n: "Özet sayfasında yok" }; continue; }
    if (std !== adim[ad].std || katki !== adim[ad].katki || n !== adim[ad].n || String(hucre) !== adim[ad][her]) adim[ad].std = "Özet ve Adım analizi sayfaları farklı";
    Object.assign(adim[ad], r);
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

const NEDEN = { start: "başlangıç", end: "bitiş", duration: "süre", unmatched: "eşi olmayan ölçüm", nopair: "hiç eşleşme yok" };

const TUR = {
  async etut(v, g) {
    const study = etutKur(v, g);
    if (g.hedefEsit) study.Settings.TargetError = v.core.analyzeSteps(study).find((r) => r.Step === g.hedefEsit[0]).ErrorPercent * g.hedefEsit[1];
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
    const satir = tablo(sayfa.find((s) => s.ad === tx("x.sheet.sampling")).satir, "ornek", "tr");
    return { gorunum: { hesap: oku(study), paket: oku(paketle(v, study)), kayıt: oku(kaydet(v, study)), "Excel TR": { genel: { n: ozet.find((r) => r[0] === tx("x.o.n"))[1], hedef: ozet.find((r) => r[0] === tx("x.o.required"))[1] },
      adim: Object.fromEntries(satir.map(({ ad, sinif, ...r }) => [ad, r])) } } };
  },
  karsilastirma(v, g) {
    const r = v.core.compareStudies(etutKur(v, g.once), etutKur(v, g.sonra));
    return { genel: { once: r.Before, sonra: r.After, fark: r.Diff, yuzde: r.DiffPercent, satir: r.Rows.length, ortak: r.Common },
      adim: Object.fromEntries(r.Rows.map((x) => [x.Step, { once: x.Before, sonra: x.After, fark: x.Diff }])) };
  },
  gozlemci(v, g) {
    const r = v.core.observerAgreement(etutKur(v, g.a), etutKur(v, g.b)), metni = (k) => (["tr", "en"].every((l) => ![undefined, "", `obs.reason.${k}`].includes(v.t(`obs.reason.${k}`, {}, l))) ? NEDEN[k] ?? k : `${k}: metni yok`);
    return { genel: { satir: r.Rows.length, bakilacak: r.Checked }, adim: Object.fromEntries(r.Rows.map((x) => [x.Step,
      { ortA: x.MeanA, ortB: x.MeanB, yuzde: x.DiffPercent, bas: x.StartDiff, bit: x.EndDiff, cift: x.Pairs, essiz: x.Unmatched, durum: x.Status === "ok" ? "tamam" : "bak", neden: x.Reasons.map(metni).join(", ") }])) };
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
    const { core } = surum, paket = core.importPackage(new TextEncoder().encode(kayit.paket)), yerel = core.fromRecord(structuredClone(kayit.kayit));
    // Açılınca "önceki sürümde X idi" yazıyorsa ve X gerçekten o gün gösterilen sayıysa fark söylenmiş sayılır.
    // Paket tarih taşımaz: orada sayı yazmadan "değişmiş olabilir" demek yeter. Yanlış bir "önceki sayı" söylenmemiş sayılır.
    const soyler = (s) => { const c = core.resultChange?.(s); return Boolean(c) && (c.Before === null || Math.abs(c.Before - kayit.beklenen.genel.toplam) < 0.0005); };
    return { gorunum: { paket: ozetle(surum, paket), kayıt: ozetle(surum, yerel) }, uyari: { paket: soyler(paket), kayıt: soyler(yerel) } };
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
