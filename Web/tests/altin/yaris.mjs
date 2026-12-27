#!/usr/bin/env node
// Sürekli kontrol yarışı: aynı altın sorular iki sürümde koşar, sonuçlar uygulamadan bağımsız hesapla karşılaştırılır.
// ORTAK DOSYA: projeye özgü hiçbir şey içermez (hedef yeri ysfdurak.com/sablonlar/surekli-kontrol). Bağımlılık yok.
//
//   node yaris.mjs --uyarlayici u.mjs --sorular altin.json --yeni . --eski ../yayinda [--bilinen bilinen.json]
//                  [--eski-sorular ../yayinda/…/altin.json] [--eski-kayit klasör] [--ozet dosya] [--yakalanan dosya] [--saniye 60]
//
// Uyarlayıcı: yukle(kök) → sürüm; kostur(sürüm, soru) → { gorunum: { ad: iç içe sonuç }, uyari } ya da { hata: "red" | "çöktü: …" };
// eskiKayit(sürüm, kayıt) → aynı biçim. Soru: { id, kume, konu, girdi, beklenen } (beklenen: iç içe sonuç ya da { hata: "red" }).
// Görünüm beklenenin bir bölümünü verebilir; beklenen her alan en az bir görünümde bulunmalıdır.
// KIRMIZI: gündelikte yalnız eski doğru; öteki kümede yalnız eski doğru ve bilinen.json "kabul"de gerekçesi yok; yeni sessiz yanlış;
// eski kayıtta "eskiKayit"ta gerekçesi olmayan sessiz fark; sürümün koşamaması. Çıkış: 0 yeşil, 1 kırmızı, 2 kurulum hatası.
import { readFileSync, writeFileSync, appendFileSync, existsSync, readdirSync, mkdtempSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

export function duz(nesne, on = "", cikti = {}) {
  for (const [k, v] of Object.entries(nesne ?? {})) {
    const ad = on ? `${on} › ${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) duz(v, ad, cikti);
    else cikti[ad] = Array.isArray(v) ? JSON.stringify(v) : v;
  }
  return cikti;
}

export function esit(beklenen, gelen, ad = "", tolerans = {}) {
  if (typeof beklenen !== "number" || typeof gelen !== "number") return beklenen === gelen;
  const mutlak = tolerans.mutlak?.[ad.split(" › ").at(-1)] ?? 1e-9;
  return Math.abs(beklenen - gelen) <= Math.max(mutlak, (tolerans.goreli ?? 1e-7) * Math.abs(beklenen));
}

/** Bir sürümün bir soruya cevabı: { dogru, sessiz, yanlis: [{ alan, beklenen, gelen }] }. alan = "görünüm › …". */
export function denetle(beklenen, cevap, tolerans) {
  if (!cevap) return { dogru: false, sessiz: false, yanlis: [{ alan: "koşmadı", beklenen: "cevap", gelen: "yok" }] };
  if (beklenen.hata) {
    const dogru = cevap.hata === beklenen.hata;
    return { dogru, sessiz: !cevap.hata, yanlis: dogru ? [] : [{ alan: "hata", beklenen: `hata (${beklenen.hata})`, gelen: cevap.hata ?? "uyarısız sonuç" }] };
  }
  if (cevap.hata) return { dogru: false, sessiz: false, yanlis: [{ alan: "hata", beklenen: "sonuç", gelen: cevap.hata }] };
  const bek = duz(beklenen), yanlis = [], gorulen = new Set();
  for (const [ad, sonuc] of Object.entries(cevap.gorunum)) for (const [alan, gelen] of Object.entries(duz(sonuc))) {
    if (!(alan in bek)) continue;
    gorulen.add(alan);
    if (!esit(bek[alan], gelen ?? null, alan, tolerans)) yanlis.push({ alan: `${ad} › ${alan}`, beklenen: bek[alan], gelen: gelen ?? null });
  }
  for (const alan of Object.keys(bek)) if (!gorulen.has(alan)) yanlis.push({ alan, beklenen: bek[alan], gelen: "alan yok" });
  return { dogru: !yanlis.length, sessiz: yanlis.length > 0 && !cevap.uyari, yanlis };
}

/** İki sürümün cevabından tek sınıf. Eskide doğru olan bir alan yenide yanlışsa, başka alanlar iki sürümde yanlış olsa da "yalnizEski"dir. */
export function sinifla(eski, yeni) {
  if (yeni.dogru) return { sinif: eski.dogru ? "ikisi" : "yalnizYeni", alan: null };
  const once = new Set(eski.yanlis.map((y) => y.alan)), kotu = yeni.yanlis.find((y) => !once.has(y.alan));
  const genelHata = eski.yanlis.some((y) => y.alan === "hata" || y.alan === "koşmadı");
  return kotu && !genelHata ? { sinif: "yalnizEski", alan: kotu } : { sinif: "ikisiYanlis", alan: yeni.yanlis[0] };
}

export function yarisi({ sorular, eski, yeni, tolerans, bilinen = {} }) {
  let coken = 0;
  const kume = {}, satir = [], kabul = new Map((bilinen.kabul ?? []).map((x) => [x.soru, x.neden])), acik = new Map((bilinen.acik ?? []).map((x) => [x.soru, x.neden]));
  for (const soru of sorular) {
    const e = denetle(soru.beklenen, eski[soru.id], tolerans), y = denetle(soru.beklenen, yeni[soru.id], tolerans), s = sinifla(e, y);
    const k = (kume[soru.kume] ??= { ikisi: 0, yalnizYeni: 0, yalnizEski: 0, ikisiYanlis: 0, sessizEski: 0, sessizYeni: 0 });
    k[s.sinif]++;
    k.sessizEski += e.sessiz;
    k.sessizYeni += y.sessiz;
    const gerekce = soru.kume !== "gundelik" && Boolean(kabul.get(soru.id)?.trim());
    const eskiCoktu = e.yanlis.find((x) => x.alan === "hata" || x.alan === "koşmadı"); // yeni eklenen işlev yayındaki sürümde yoktur: "eskiden söylüyordu" denemez
    const kirmizi = (s.sinif === "yalnizEski" || (y.sessiz && !e.sessiz && !(eskiCoktu && acik.has(soru.id)))) && !gerekce;
    const eskiGelen = s.alan && (e.yanlis.find((x) => x.alan === s.alan.alan)?.gelen ?? eskiCoktu?.gelen ?? s.alan.beklenen);
    if (eskiCoktu && !soru.beklenen.hata) coken++;
    satir.push({ soru, sinif: s.sinif, kirmizi, alan: s.alan, eskiGelen, sessiz: y.sessiz, yanlisAlan: y.yanlis.length, aciklama: acik.get(soru.id) ?? null });
  }
  return {
    kume, satir, coken, kirmizi: satir.filter((x) => x.kirmizi),
    bilinenAcik: satir.filter((x) => x.sinif === "ikisiYanlis" && x.aciklama), yeniAcik: satir.filter((x) => x.sinif === "ikisiYanlis" && !x.kirmizi && !x.aciklama),
    duzelen: satir.filter((x) => acik.has(x.soru.id) && ["ikisi", "yalnizYeni"].includes(x.sinif)).map((x) => x.soru.id)
  };
}

/** Önceki sürümlerin kayıtları: sonuç aynı mı, değilse kullanıcıya söyleniyor mu? */
export function eskiKayitlar({ kayitlar, cevap, tolerans, bilinen = {} }) {
  const neden = new Map((bilinen.eskiKayit ?? []).map((x) => [x.kayit, x.neden]));
  const satir = kayitlar.map((k) => ({ kayit: k, ...denetle(k.beklenen, cevap[k.id], tolerans) }));
  const fark = satir.filter((x) => !x.dogru && (x.sessiz || cevap[x.kayit.id]?.hata || !cevap[x.kayit.id]));
  return { toplam: satir.length, ayni: satir.filter((x) => x.dogru).length, kirmizi: fark.filter((x) => !neden.get(x.kayit.id)?.trim()), gerekceli: fark.filter((x) => neden.get(x.kayit.id)?.trim()).length };
}

/** Soru setindeki değişiklik gizlenemez: silinen soru, değişen girdi ya da beklenen. */
export function setFarki(eskiSorular, yeniSorular) {
  const yeni = new Map(yeniSorular.map((s) => [s.id, s])), ayni = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const eskiler = new Set(eskiSorular.map((s) => s.id));
  return {
    silinen: eskiSorular.filter((s) => !yeni.has(s.id)).map((s) => s.id),
    beklenen: eskiSorular.filter((s) => yeni.has(s.id) && ayni(s.girdi, yeni.get(s.id).girdi) && !ayni(s.beklenen, yeni.get(s.id).beklenen)).map((s) => s.id),
    girdi: eskiSorular.filter((s) => yeni.has(s.id) && !ayni(s.girdi, yeni.get(s.id).girdi)).map((s) => s.id),
    eklenen: yeniSorular.filter((s) => !eskiler.has(s.id)).length
  };
}

const say = (v) => (typeof v === "number" ? String(Number(v.toPrecision(7))) : v === null ? "boş" : String(v)).slice(0, 60);
const kisa = (l, n = 6) => l.slice(0, n).join(", ") + (l.length > n ? ` ve ${l.length - n} soru daha` : "");

/** En çok 12 satır Türkçe özet; yeşilse tek satır (soru silinmiş ya da beklenen değişmişse o uyarı da yazılır). */
export function ozet({ yaris, eskiKayit, fark, sure, durdu = [] }) {
  const cikti = [], n = yaris.satir.length, kirmizi = durdu.length > 0 || yaris.kirmizi.length > 0 || (eskiKayit?.kirmizi.length ?? 0) > 0;
  const buyuk = fark && [fark.silinen.length && `SİLİNEN SORU: ${fark.silinen.length} (${kisa(fark.silinen, 4)})`, fark.beklenen.length && `BEKLENENİ DEĞİŞEN SORU: ${fark.beklenen.length} (${kisa(fark.beklenen, 4)})`,
    fark.girdi.length && `GİRDİSİ DEĞİŞEN SORU: ${fark.girdi.length} (${kisa(fark.girdi, 4)})`].filter(Boolean);
  if (buyuk?.length) cikti.push(`⚠️ **SORU SETİ DEĞİŞTİ. ${buyuk.join(" · ")}**`);
  if (yaris.coken && !durdu.length) cikti.push(`⚠️ Yayındaki sürüm ${yaris.coken} soruyu koşamadı: o sorularda geriye gidiş görülemez. Uyarlayıcı eksik işlevi atlamalı (\`?.\`).`);
  const acik = yaris.bilinenAcik.length + yaris.yeniAcik.length;
  if (!kirmizi) {
    const duzelen = yaris.duzelen.length ? ` Düzelen açık, bilinen.json'dan düşür: ${kisa(yaris.duzelen)}.` : "", yeni = yaris.yeniAcik.length ? ` Listede olmayan açık: ${kisa(yaris.yeniAcik.map((x) => x.soru.id))}.` : "";
    cikti.push(`✅ Sürekli kontrol: ${n} soruda yayındaki sürümden geriye gidiş yok (yeni doğrulan ${yaris.satir.filter((x) => x.sinif === "yalnizYeni").length}, iki sürümün de yanlış yaptığı ${acik}).${eskiKayit ? ` ${eskiKayit.toplam} eski kayıt açıldı, gerekçesiz sessiz fark yok.` : ""}${duzelen}${yeni} ${sure} sn.`);
    return { kirmizi, metin: cikti.join("\n") + "\n" };
  }
  cikti.push(`❌ **Sürekli kontrol kırmızı** (${n} soru, ${sure} sn)${durdu.length ? `: ${durdu.join("; ")}` : ""}`);
  if (!durdu.length) for (const [ad, k] of Object.entries(yaris.kume))
    cikti.push(`- ${ad}: ikisi doğru ${k.ikisi}, yalnız yeni ${k.yalnizYeni}, **yalnız eski ${k.yalnizEski}**, ikisi yanlış ${k.ikisiYanlis}, sessiz yanlış ${k.sessizEski} → ${k.sessizYeni}`);
  for (const x of durdu.length ? [] : yaris.kirmizi.slice(0, 5))
    cikti.push(`- \`${x.soru.id}\` ${x.soru.konu}: ${x.alan.alan} · beklenen ${say(x.alan.beklenen)}, eski ${say(x.eskiGelen)}, **yeni ${say(x.alan.gelen)}**${x.yanlisAlan > 1 ? ` (+${x.yanlisAlan - 1} alan)` : ""}`);
  if (eskiKayit?.kirmizi.length) {
    const x = eskiKayit.kirmizi[0], y = x.yanlis[0];
    cikti.push(`- Eski kayıt ${eskiKayit.kirmizi.length}/${eskiKayit.toplam} sessiz farklı: \`${x.kayit.id}\` ${y.alan}: kaydedildiğinde ${say(y.beklenen)}, şimdi ${say(y.gelen)}`);
  }
  return { kirmizi, metin: cikti.slice(0, 12).join("\n") + "\n" };
}

// ---------------------------------------------------------------- komut satırı

/** Her sürüm ayrı süreçte koşar: sonsuz döngü ya da çökme ötekini durdurmaz. */
function surec(uyarlayici, kok, sorular, eski, saniye) {
  const klasor = mkdtempSync(join(tmpdir(), "yaris-")), girdi = join(klasor, "girdi.json"), cikti = join(klasor, "cikti.json");
  try {
    writeFileSync(girdi, JSON.stringify({ sorular, eski }));
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--isci", uyarlayici, kok, girdi, cikti], { timeout: saniye * 1000, encoding: "utf8", maxBuffer: 1e8 });
    if (r.error?.code === "ETIMEDOUT") return { hata: `${saniye} saniyede bitmedi` };
    if (r.status !== 0) return { hata: (r.stderr || r.error?.message || "çöktü").trim().split("\n").filter((s) => /Error/.test(s)).at(-1)?.slice(0, 200) ?? "çöktü" };
    return JSON.parse(readFileSync(cikti, "utf8"));
  } finally { rmSync(klasor, { recursive: true, force: true }); }
}

async function isci([uyarlayici, kok, girdi, cikti]) {
  const u = await import(pathToFileURL(uyarlayici).href), is = JSON.parse(readFileSync(girdi, "utf8")), surum = await u.yukle(kok), sonuc = { cevap: {}, eski: {} };
  for (const s of is.sorular) sonuc.cevap[s.id] = await u.kostur(surum, s);
  for (const k of is.eski) sonuc.eski[k.id] = await u.eskiKayit(surum, k);
  writeFileSync(cikti, JSON.stringify(sonuc)); // JSON'da NaN ve Infinity null olur: beklenen sayıysa yanlış sayılır
}

function ana(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i += 2) a[argv[i].replace(/^--/, "")] = argv[i + 1];
  for (const k of ["uyarlayici", "sorular", "yeni", "eski"]) if (!a[k]) { console.error(`--${k} gerekli`); return 2; }
  const oku = (d) => JSON.parse(readFileSync(d, "utf8")), basla = Date.now(), saniye = Number(a.saniye ?? 60);
  const set = oku(a.sorular), bilinen = a.bilinen && existsSync(a.bilinen) ? oku(a.bilinen) : {}, uyarlayici = resolve(a.uyarlayici);
  if (new Set(set.sorular.map((s) => s.id)).size !== set.sorular.length) { console.error("Aynı kimlikli iki soru var."); return 2; }
  const kayitlar = a["eski-kayit"] ? readdirSync(a["eski-kayit"]).filter((d) => d.endsWith(".json")).sort().flatMap((d) => oku(join(a["eski-kayit"], d))) : [];
  const y = surec(uyarlayici, resolve(a.yeni), set.sorular, kayitlar, saniye), e = surec(uyarlayici, resolve(a.eski), set.sorular, [], saniye);
  const durdu = [y.hata && `yeni sürüm koşmadı: ${y.hata}`, e.hata && `yayındaki sürüm koşmadı: ${e.hata}`].filter(Boolean);
  const yaris = yarisi({ sorular: set.sorular, eski: e.cevap ?? {}, yeni: y.cevap ?? {}, tolerans: set.tolerans, bilinen });
  const eskiKayit = kayitlar.length && !y.hata ? eskiKayitlar({ kayitlar, cevap: y.eski, tolerans: set.tolerans, bilinen }) : null;
  const fark = a["eski-sorular"] && existsSync(a["eski-sorular"]) ? setFarki(oku(a["eski-sorular"]).sorular, set.sorular) : null;
  const r = ozet({ yaris, eskiKayit, fark, durdu, sure: Math.round((Date.now() - basla) / 1000) });
  process.stdout.write(r.metin);
  if (a.ozet) appendFileSync(a.ozet, r.metin);
  const yakalanan = durdu.length ? [] : [...yaris.kirmizi, ...yaris.yeniAcik.filter((x) => x.sessiz)].map((x) => x.soru); // taze soruda iki sürümün de sessizce yanlış yaptığı da yakalanmış sayılır
  if (a.yakalanan && yakalanan.length) writeFileSync(a.yakalanan, JSON.stringify({ tolerans: set.tolerans, sorular: yakalanan }, null, 1));
  if (a.ayrintili) for (const x of yaris.satir) if (x.sinif !== "ikisi") console.log(x.sinif, x.kirmizi ? "KIRMIZI" : "", x.soru.id, x.soru.konu, JSON.stringify(x.alan), "eski", x.eskiGelen, x.sessiz ? "sessiz" : "söyledi", x.yanlisAlan);
  if (a.ayrintili && eskiKayit) for (const x of eskiKayit.kirmizi) console.log("eski kayıt", x.kayit.id, JSON.stringify(x.yanlis.slice(0, 3)));
  return r.kirmizi ? 1 : 0;
}

if (process.argv[2] === "--isci") await isci(process.argv.slice(3));
else if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = ana(process.argv.slice(2));
