// "Bir soruyu koştur" uyarlayıcısı (bu projeye özgü tek JavaScript parçası; karşılaştırma ve karar yaris.mjs'te).
// yukle(kök): o klasördeki sürümün modülleri. kostur(sürüm, soru): { gorunum: { hesap: {…}, paket: {…}, … }, uyari } ya da { hata }.
// Yayındaki sürümde henüz olmayan bir işlevi kullanan alan koşullu yazılır (ör. unreliableTime); yoksa eski sürüm bütün soruyu koşamaz.
// Görünümler: aynı sayı hesapta, paketten ve tarayıcı kaydından açınca, Türkçe ve İngilizce Excel dosyasında aynı olmalı.
import { pathToFileURL } from "node:url";
import { join } from "node:path";

export async function yukle(kok) {
  const al = (ad) => import(pathToFileURL(join(kok, "Web", "js", ad)).href);
  const [core, adv, rapor, yedek, dil] = await Promise.all(["core.js", "advanced.js", "report.js", "backup.js", "i18n.js"].map(al));
  return { core, adv, rapor, yedek, t: dil.t, result: dil.result };
}

const ISARET = { g: "unreliable", k: "loss", h: "error" };

export function etutKur({ core }, g) {
  const s = g.ayar, adim = g.adim.map((a) => ({ sinif: "", her: 1, ...a }));
  const Settings = { ...core.newSettings(), Confidence: s.guven ?? 95, TargetError: s.hedef ?? 5, Pace: s.tempo, Allowance: s.pay, AllowanceMethod: s.yontem,
    RepeatedLow: Boolean(s.tekrar), GroupMs: s.grup ?? 100, Stable: s.kararli === true,
    ...(s.tekrar === "lowest" ? { RepeatedRule: "lowest" } : {}), ...(s.makinePayi === false ? { MachineAllowance: false } : {}), ...(s.makineOrani ? { MachineRate: s.makineOrani } : {}), ...(typeof s.payGirildi === "boolean" ? { AllowanceEntered: s.payGirildi } : {}) };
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
    Frequency: new Map(adim.filter((a) => a.her > 1 || a.herElle).map((a) => [a.ad, a.her])),
    StepPace: new Map(adim.filter((a) => a.tempo).map((a) => [a.ad, a.tempo])),
    StepTimes: new Map(adim.filter((a) => a.elle).map((a) => [a.ad, a.elle]))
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
Object.assign(SUTUN, {
  grup: ["ad sure n", { tr: "Adım|Grup ortalaması (sn)|Tekrar", en: "Step|Group mean (s)|Count" }],
  is: ["no ad tur bas bit sure", { tr: "Sıra|Adım|Tür|Başlangıç (sn)|Bitiş (sn)|Süre (sn)", en: "Order|Step|Type|Start (s)|End (s)|Duration (s)" }],
  denge: ["ist ad sinif katki yuk", { tr: "İstasyon|Adım|Sınıf|Katkı (sn/çevrim)|İstasyon yükü, operatör işi (sn/çevrim)", en: "Station|Step|Class|Contribution (s/cycle)|Station load, operator work (s/cycle)" }],
  iyi: ["ad sinif israf fikir katki pay kayip", { tr: "Adım|Sınıf|İsraf|İyileştirme fikri|Katkı (sn/çevrim)|Pay (%)|Kayıp olarak ölçülen (sn)", en: "Step|Class|Waste|Improvement idea|Contribution (s/cycle)|Share (%)|Measured as lost time (s)" }],
  gozlem: ["ms sn kategori sinif not", { tr: "An (ms)|An (sn)|Kategori|Sınıf|Not", en: "Moment (ms)|Moment (s)|Category|Class|Note" }]
});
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
    n: r.Count, disi: r.Excluded, tempo: r.Pace, ort: r.Mean, medyan: r.Median, enaz: r.Min, encok: r.Max, sapma: r.Deviation, t: r.CriticalT, hata: r.ErrorPercent,
    yeter: YETER[r.Sufficiency] ?? r.Sufficiency, gereken: r.Sufficiency === "Yetersiz" ? core.requiredObservations(r, study.Settings) : null,
    baz: r.Base, normal: r.Normal, std: r.Standard, tekrar: r.Count || r.Contribution !== null ? r.Times : null, katki: r.Contribution,
    ...(r.SeenAs === "split" ? { gorulen: `${r.Seen}/${r.OutOf}` } : r.SeenAs === "assumed" ? { kaydiYok: `${r.OutOf - r.Seen}/${r.OutOf}` } : {})
  };
  const bolum = core.splitTotal?.(rows);
  const spread = core.studyCycleSpread(study), cycles = core.analyzeCycles(study), rec = core.recommendedCycles(study), shares = core.classShares(study);
  const say = core.sufficiencyCounts(rows), sn = (x) => x.Ms / 1000, ham = (liste) => liste.reduce((t, o) => t + o.EndMs - o.StartMs, 0) / 1000;
  const genel = {
    toplam: sum.Total, eszamanli: sum.Concurrent, eksik: sum.Incomplete, yetersiz: say.Insufficient, hesaplanamayan: say.NotComputable,
    kayip: sn(core.lossTime(study)), yanlisBasma: sn(core.errorTime(study)), ...(core.unreliableTime ? { guvenilmez: sn(core.unreliableTime(study)) } : {}),
    ham: ham(study.Observations), hamGiren: ham(study.Observations.filter((o) => !o.Excluded)), aykiri: adv.outliers(study).reduce((t, x) => t + x.Rows.length, 0),
    cevrim: { n: spread.Count, ort: spread.Mean, cv: spread.Variation, yarim: spread.Rows.filter((c) => c.Incomplete).map((c) => c.Cycle).join(" "),
      isyuku: cycles.reduce((t, c) => t + c.Workload, 0), gecen: cycles.reduce((t, c) => t + c.Elapsed, 0), tablo: rec.Table, taban: rec.Floor }
  };
  if (core.allowanceMissing) genel.payEksik = core.allowanceMissing(study);
  if (bolum) genel.bekleme = { is: bolum.Work, bekle: bolum.Waiting };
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
async function excelden(surum, study, lang, g) {
  const { rapor, t, result } = surum, tx = (k) => t(k, {}, lang), sayfa = await excel(surum, rapor.reportBytes(study, new Date(0), lang));
  const bul = (k) => sayfa.find((s) => s.ad === tx(k))?.satir ?? [];
  const ozet = bul("x.sheet.summary"), ayrac = ozet.findIndex((r) => r[0] === tx("x.o.steps").split("|")[0]);
  const hucre = (k) => ozet.slice(0, ayrac).find((r) => r[0] === k)?.[1];
  const deger = (k) => hucre(tx(k)) ?? null;
  const etiket = { standart: tx("x.o.total"), ortalama: tx("w.x.average"), gecici: tx("w.x.provisional") };
  const ad = Object.keys(etiket).find((k) => ozet.some((r) => r[0] === etiket[k])) ?? null;
  const genel = { etiket: ad, toplam: hucre(etiket[ad]) ?? null, eszamanli: deger("x.o.concurrent"), kapasite: deger("x.o.rate"), yetersiz: deger("x.o.insufficient"), hesaplanamayan: deger("x.o.notComputable"),
    kayip: deger("x.o.loss") ?? 0, yanlisBasma: deger("x.o.error") ?? 0, guvenilmez: deger("x.o.unreliable") ?? 0, aykiri: deger("x.o.outliers") ?? 0, cevrim: { n: deger("x.o.cycles"), cv: deger("x.o.cv") } };
  genel.payEksik = ozet.slice(0, ayrac).some((r) => [tx("al.missing"), tx("al.missingPending")].includes(r[1]));
  if (deger("x.o.wait") !== null) genel.bekleme = { is: deger("x.o.work"), bekle: deger("x.o.wait") };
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
  const herYaz = (v) => (typeof v === "number" ? v.toLocaleString(lang === "tr" ? "tr-TR" : "en-GB", { maximumFractionDigits: 2, useGrouping: false }) : String(v)); // 3,5 artık sayı hücresi
  for (const r of tablo(ozet.slice(ayrac), "ozet", lang)) adim[r.ad] = { n: r.n, std: r.std, katki: r.katki, katkiPayi: r.pay, gereken: r.gereken, [her]: herYaz(r.her) };
  for (const { ad, n, std, katki, her: hucre, yeter, yontem, ...r } of tablo(bul("x.sheet.steps"), "adim", lang)) {
    if (!adim[ad]) { adim[ad] = { n: "Özet sayfasında yok" }; continue; }
    if (std !== adim[ad].std || katki !== adim[ad].katki || n !== adim[ad].n || herYaz(hucre) !== adim[ad][her]) adim[ad].std = "Özet ve Adım analizi sayfaları farklı";
    // Sayı hücresi yuvarlanmadan durmalı: standart ÷ hücre = katkı (yazılan iki basamak bunu göstermez)
    if (typeof hucre === "number" && typeof std === "number" && Math.abs(std / hucre - katki) > 1e-9) adim[ad].std = "Her N çevrimde hücresi katkıyı vermiyor";
    Object.assign(adim[ad], r);
  }
  // Hesap sayfası (yayındaki sürümde yoksa sorulmaz): ara değerler öteki sayfalarla aynı, son satır toplam
  const hesapSayfasi = bul("x.sheet.calc"), sonSira = hesapSayfasi.findIndex((r) => r[0] === tx("calc.total")), govde = hesapSayfasi.slice(1, sonSira), esit = (a, b) => (a ?? null) === (b ?? null) || Math.abs(a - b) < 1e-9;
  for (const [ad, baz, , normal, , , std, tekrar, kacta, katki] of govde) {
    const r = adim[ad];
    if (!r || !esit(baz, r.baz) || !esit(normal, r.normal) || !esit(std, r.std) || !esit(katki, r.katki) || (std !== null && std !== undefined && !esit((std * tekrar) / kacta, katki))) genel.toplam = `Hesap sayfası farklı: ${ad}`;
  }
  if (hesapSayfasi.length && (govde.length !== Object.keys(adim).length || !esit(hesapSayfasi[sonSira][9], genel.toplam) || !esit(hesapSayfasi[sonSira + 1]?.[9], genel.bekleme?.is) || !esit(hesapSayfasi[sonSira + 2]?.[9], genel.bekleme?.bekle))) genel.toplam = "Hesap sayfasının toplamı farklı";
  // Kalan sütunlar. Metin hücreleri dilden bağımsız koda çevrilir; çevrilemeyen hücre "?" olur ve yanlış sayılır.
  const satirlar = tablo(ozet.slice(ayrac), "ozet", lang), analiz = tablo(bul("x.sheet.steps"), "adim", lang), sayi = (l, k) => l.reduce((s, r) => s + (r[k] ?? 0), 0);
  const kod = (hucre, tablo_) => Object.keys(tablo_).find((k) => tablo_[k].includes(hucre)) ?? `? ${hucre}`, tekrarli = study.Settings.RepeatedLow;
  const yeter = Object.fromEntries(Object.entries(YETER).map(([k, v]) => [v, [tekrarli && v !== "na" ? t("suff.ofMean", { s: result(k, lang) }, lang) : result(k, lang)]]));
  for (const r of satirlar) if (adim[r.ad]) Object.assign(adim[r.ad], { tempo: r.tempo, yeter: kod(r.yeter, yeter) });
  for (const r of analiz) if (adim[r.ad] && kod(r.yeter, yeter) !== adim[r.ad].yeter) adim[r.ad].yeter = "iki sayfada farklı";
  const yontem = { ortalama: [result("Ortalama", lang)], lowest: [result("En düşük tekrar eden süre", lang)], mode: [result("Tekrarlanan düşük süre", lang)], yok: [result("Tekrar yok; ortalamayı seçebilirsiniz", lang)] };
  const gruplar = tablo(bul("x.sheet.groups"), "grup", lang), isler = tablo(bul("x.sheet.work"), "is", lang), denge = tablo(bul("x.sheet.balance"), "denge", lang), iyi = tablo(bul("x.sheet.ideas"), "iyi", lang);
  Object.assign(genel, {
    sira: satirlar.map((r) => r.ad).join(" | "), siniflar: satirlar.map((r) => r.sinif || "-").join(" "), esNotu: satirlar.filter((r) => String(r.aciklama ?? "").includes(tx("x.o.concNote"))).map((r) => r.ad).join(" | "),
    yontem: [...new Set(analiz.map((r) => kod(r.yontem, yontem)))].sort().join(" "), videoSayisi: deger("x.o.videos"), kayipPayi: deger("x.o.lossShare") ?? 0,
    grup: { n: gruplar.length, ozet: gruplar.reduce((s, r) => s + r.sure * r.n * r.n, 0) }, hamFark: hamFarki(ham, g, (k) => tx(`mark.short.${k}`)), ayarFark: ayarFarki(bul("x.sheet.settings"), study, g, tx),
    iyilestirme: { adim: iyi.map((r) => r.ad).join(" | "), katki: sayi(iyi, "katki"), kayip: sayi(iyi, "kayip") }
  });
  if (iyi.some((r) => Math.abs((r.pay ?? 0) - (adim[r.ad]?.katkiPayi ?? 0)) > 1e-9 || (r.sinif || "-") !== (satirlar.find((x) => x.ad === r.ad)?.sinif || "-"))) genel.iyilestirme.adim = "pay ya da sınıf Özet'ten farklı";
  const es = (bul("x.sheet.cycles")[0] ?? []).indexOf(tx("x.cycles.concurrent"));
  Object.assign(genel.cevrim, { nolar: cevrim.map((r) => r.no).join(" "), enUzun: Math.max(...cevrim.map((r) => r.gecen)), eszamanliCevrim: es < 0 ? 0 : bul("x.sheet.cycles").slice(1).reduce((s, r) => s + (r[es] ?? 0), 0) });
  const ayarlar = new Map(bul("x.sheet.settings").slice(1));
  Object.assign(genel.cevrim, { taban: ayarlar.get(tx("x.s.guide")), tablo: ayarlar.get(tx("x.s.table")) });
  if (isler.length) {
    genel.isToplam = isler.some((r) => Math.abs(r.bit - r.bas - r.sure) > 1e-9) ? "bitiş - başlangıç ≠ süre" : sayi(isler, "sure");
    if (genel.eszamanli === null) genel.isSuresi = Math.max(...isler.map((r) => r.bit));
  }
  if (denge.length && genel.denge) Object.assign(genel.denge, { enb: Math.max(...denge.map((r) => r.yuk ?? 0)), yuk: sayi(denge, "yuk") });
  if (denge.some((r) => r.katki !== adim[String(r.ad).replace(` (${tx("x.machineTag")})`, "")]?.katki)) genel.denge = { verim: "Dengeleme ve Özet sayfaları farklı" };
  if (genel.takt) Object.assign(genel.takt, { sure: deger("x.o.takt"), enAz: deger("x.o.minOps") });
  const kalem = ozet.slice(0, ayrac).filter((r) => String(r[0]).startsWith(tx("x.o.al") + " ")), oneri = ozet.slice(0, ayrac).filter((r) => String(r[0]).startsWith(tx("x.o.alIlo") + " · "));
  if (kalem.length) genel.payKalemi = ["Personal", "Fatigue"].map((k) => kalem.find((r) => r[0] === `${tx("x.o.al")} ${tx("al." + k)}`)?.[1] ?? "yok").join(" ");
  if (oneri.length) {
    const ad_ = (r) => String(r[0]).slice(tx("x.o.alIlo").length + 3), kalemKodu = (m) => ["Personal", "Basic"].find((k) => m === tx("w.al.line." + k)) ?? ["Posture", "Light", "Noise", "Attention", "Monotony"].find((k) => m === `${tx("w.al." + k)}: ${tx(`w.al.${k}.${g.oneri.cevap[k]}`)}`)
      ?? (/\d kg/.test(m) ? "Weight" : `? ${m}`);
    genel.oneriKalemi = oneri.map((r) => `${kalemKodu(ad_(r))}:${r[1]}`).join(" ");
    const kg = oneri.map(ad_).map((m) => m.match(/([\d.,]+) kg/)?.[1]).find(Boolean);
    if (kg) genel[lang === "tr" ? "kgTR" : "kgEN"] = kg;
  }
  return { genel, adim };
}

/** Ham sayfa kullanıcının yazdığı kayıtlarla hücre hücre aynı mı? Düğmeye basılan soruda işaret değiştiği için "hesaptaki yeri" sorulmaz. */
function hamFarki(ham, g, yer) {
  const DILIM = 1e9, girdi = [...g.kayit].sort((a, b) => a[2] - b[2] || a[3] - b[3]);
  let fark = Math.abs(ham.length - girdi.length);
  girdi.forEach(([cevrim, no, bas, bit, isaret], i) => {
    const r = ham[i], b = bas % DILIM, s = bit % DILIM, ad = g.adim[no];
    if (!r) return;
    const bek = { cevrim, adim: ad.ad, basMs: b, bitMs: s, bas: b / 1000, bit: s / 1000, sure: (bit - bas) / 1000, sinif: ad.sinif ?? "", ...(g.dugme ? {} : { yer: yer(ISARET[isaret] ?? "in") }), ...(g.video > 1 ? { video: Math.floor(bas / DILIM) + 1 } : {}) };
    for (const [k, v] of Object.entries(bek)) if ((r[k] ?? "") !== v) fark++;
  });
  return fark;
}

function ayarFarki(satirlar, study, g, tx) {
  const s = g.ayar, m = new Map(satirlar.slice(1)), disi = g.dugme ? study.Observations.filter((o) => o.Excluded).length : g.kayit.filter((k) => k[4]).length;
  const bek = { "x.s.name": "Altın soru", "x.s.code": "ALTIN", "x.s.raw": g.kayit.length, "x.s.excluded": disi, "x.s.pace": s.tempo, "x.s.allowance": s.pay, "x.s.allowanceMethod": tx(`x.alm.${s.yontem}`), "x.s.confidence": s.guven ?? 95,
    "x.s.target": g.hedefEsit ? study.Settings.TargetError : s.hedef ?? 5, "x.s.method": tx(!s.tekrar ? "x.s.methodMean" : s.tekrar === "lowest" ? "x.s.methodLowest" : "x.s.methodRepeated"), "x.s.group": s.grup ?? 100, "x.s.stable": tx(s.kararli ? "yes" : "no"),
    ...(s.makinePayi === false ? { "x.s.machineAllowance": tx("no") } : {}), ...(s.makineOrani ? { "x.s.machineRate": s.makineOrani } : {}) };
  return Object.entries(bek).filter(([k, v]) => m.get(tx(k)) !== v).length;
}

const paketle = ({ core }, study) => core.importPackage(new TextEncoder().encode(core.exportPackage(study)));
const kaydet = ({ core }, study) => core.fromRecord(structuredClone(core.toRecord(study)));

async function gorunumler(surum, study, g) {
  const h = hesap(surum, study);
  return { uyari: h.uyari, gorunum: { hesap: h, paket: hesap(surum, paketle(surum, study)), kayıt: hesap(surum, kaydet(surum, study)),
    "Excel TR": await excelden(surum, study, "tr", g), "Excel EN": await excelden(surum, study, "en", g) } };
}

const NEDEN = { start: "başlangıç", end: "bitiş", duration: "süre", unmatched: "eşi olmayan ölçüm", nopair: "hiç eşleşme yok" };

const TUR = {
  // Eski sürümde alanı olmayan girdi (elle yazılan tekrar, makine payı): alanı bilmeyen sürüm soruyu koşamaz, yanlış sayıyla doğru görünemez.
  saha(v, g) {
    if (!v.core.machineRate) throw new Error("elle tekrar ve makine payı alanları yok");
    return TUR.etut(v, g);
  },
  async etut(v, g) {
    const study = etutKur(v, g);
    if (g.hedefEsit) study.Settings.TargetError = v.core.analyzeSteps(study).find((r) => r.Step === g.hedefEsit[0]).ErrorPercent * g.hedefEsit[1];
    if (g.dugme) {
      if (v.adv.outlierMarks) for (const x of v.adv.outlierMarks(study)) v.core.setRecordMark(x.Row, x.Mark);
      else for (const x of v.adv.outliers(study)) x.Rows.forEach((o) => { o.Excluded = true; });
    }
    if (g.oneri) { // "Bu oranı yaz" düğmesinin etüde yazdığı alanlar
      const o = v.core.suggestAllowance({ Personal: g.oneri.kisisel, Weight: g.oneri.kg, ...g.oneri.cevap });
      Object.assign(study, { AllowanceParts: { Personal: o.Personal, Fatigue: o.Fatigue }, AllowanceAnswers: v.core.cleanAllowanceAnswers({ Personal: g.oneri.kisisel, Weight: g.oneri.kg, ...g.oneri.cevap }) });
    }
    return gorunumler(v, study, g);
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
    const dosya = async (lang) => {
      const tx = (k) => v.t(k, {}, lang), sayfa = await excel(v, v.rapor.reportBytes(study, new Date(0), lang)), bul = (k) => sayfa.find((s) => s.ad === tx(k)).satir, ozet = bul("x.sheet.summary");
      const gozlem = tablo(bul("x.sheet.samples"), "gozlem", lang);
      return { genel: { n: ozet.find((r) => r[0] === tx("x.o.n"))[1], hedef: ozet.find((r) => r[0] === tx("x.o.required"))[1], ornekFark: Math.abs(gozlem.length - g.gozlem.length)
          + g.gozlem.filter((k, i) => gozlem[i]?.ms !== i * 1500 || gozlem[i].sn !== i * 1.5 || gozlem[i].kategori !== g.kategori[k][0] || gozlem[i].sinif !== g.kategori[k][1]).length },
        adim: Object.fromEntries(tablo(bul("x.sheet.sampling"), "ornek", lang).map(({ ad, sinif, ...r }) => [ad, { ...r, sayi: sinif === g.kategori.find((k) => k[0] === ad)?.[1] ? r.sayi : "sınıfı yanlış" }])) };
    };
    return { gorunum: { hesap: oku(study), paket: oku(paketle(v, study)), kayıt: oku(kaydet(v, study)), "Excel TR": await dosya("tr"), "Excel EN": await dosya("en") } };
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
