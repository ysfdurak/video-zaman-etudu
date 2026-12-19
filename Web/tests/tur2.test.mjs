// Tur 2 (19 Aralık 2026): kötü niyetli / olamayacak değerli etüt paketi.
// Tempo 1e308 gibi paket değeri sonlu olmayan sonuç üretince Excel'e <v>Infinity</v> yazılıyor, dosya bozuk açılıyordu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importPackage } from "../js/core.js";
import { reportBytes } from "../js/report.js";

const paket = (degistir) => {
  const d = JSON.parse(readFileSync(new URL("../../demo/sentetik-depo-etudu.vzetud", import.meta.url), "utf8"));
  degistir(d);
  return importPackage(new TextEncoder().encode(JSON.stringify(d)));
};
const sayfalar = async (bytes) => {
  // zip içindeki sayfa XML'lerini açmadan ham baytta ara: sıkıştırma yoksa metin görünür; varsa DecompressionStream ile aç
  const { unzipEntries } = await import("./yardimci-zip.mjs");
  return (await unzipEntries(bytes)).filter((e) => e.name.startsWith("xl/worksheets/")).map((e) => e.text).join("");
};

test("tempo 1e308: Excel raporunda sonlu olmayan sayı yazılmaz (dosya bozulmaz), iki dilde", async () => {
  // Karar 19 Aralık 2026: paket bu tempoyu artık reddeder (kararlar.test.mjs), rapora ulaşamaz.
  assert.throws(() => paket((d) => { d.Settings.Pace = 1e308; }));
  // Excel yazıcısının kendi koruması: sonlu olmayan sayı hücreye yazılmaz.
  const { workbook } = await import("../js/xlsx.js");
  const { unzipEntries } = await import("./yardimci-zip.mjs");
  const xml = (await unzipEntries(workbook([{ name: "S", rows: [["a", Infinity, -Infinity, NaN, { int: Infinity }, 1.5]] }])))
    .filter((e) => e.name.startsWith("xl/worksheets/")).map((e) => e.text).join("");
  assert.match(xml, /<v>1\.5<\/v>/, "sonlu sayı yazıldı");
  assert.doesNotMatch(xml, /<v>(-?Infinity|NaN)<\/v>/, "sonlu olmayan sayı hücresi");
});

test("paketteki HTML ve formül metni Excel'de metin hücresi kalır (formül değil)", async () => {
  const s = paket((d) => { d.Name = '=HYPERLINK("http://x","t")<b>'; d.Observations.forEach((o) => { o.Step = "=CMD|' /C calc'!A0"; }); });
  const xml = await sayfalar(reportBytes(s, new Date("2026-12-19T09:00:00Z"), "tr"));
  assert.doesNotMatch(xml, /<f>/, "formül etiketi yok");
  assert.match(xml, /t="inlineStr"><is><t xml:space="preserve">=CMD\|/, "metin hücresi");
  assert.doesNotMatch(xml, /<b>/, "HTML kaçışlandı");
});
