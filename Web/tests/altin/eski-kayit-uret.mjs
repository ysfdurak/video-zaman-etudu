#!/usr/bin/env node
// Yayımlanmış bir sürümün KODUYLA eski kayıt dosyası yazar (Release indirilmez):
//   git worktree add --detach /tmp/v290 v2.9.0 && node Web/tests/altin/eski-kayit-uret.mjs /tmp/v290 v2.9.0 2026-12-24T12:00:00Z   (son: kaydın tarihi, sürümün kullanıldığı gün)
// Girdiler altin.json'dan; "beklenen" o sürümün o gün kullanıcıya gösterdiği sayılardır (doğru olup olmadığı ayrı sorudur: altın sorular).
// Dosya bir kez üretilir ve değişmez: soru seti yenilenince yeniden üretilmez.
import { readFileSync, writeFileSync } from "node:fs";
import { yukle, etutKur, ozetle } from "./uyarlayici.mjs";

const [kok, etiket, tarih] = process.argv.slice(2), burasi = new URL(".", import.meta.url);
const { sorular } = JSON.parse(readFileSync(new URL("altin.json", burasi), "utf8")), v = await yukle(kok);
const secilen = [], konular = new Set();
for (const s of sorular) { // zor ve defter konularından birer küçük etüt; o sürümde olmayan işaret ("g": süresi güvenilmez) kullanılmaz
  if (s.tur !== "etut" || !["zor", "defterden"].includes(s.kume) || s.beklenen.hata || s.girdi.dugme || s.girdi.kayit.length > 32 || s.girdi.kayit.some((k) => k[4] === "g") || konular.has(s.konu)) continue;
  konular.add(s.konu);
  secilen.push(s);
}
const etutler = secilen.map((s) => [s.konu, etutKur(v, s.girdi)]);
etutler.push(["iş örneklemesi", v.core.newStudy({ Name: "Örnekleme", Code: "O", StudyType: "sampling", SampleError: 5, Categories: [{ Name: "Çalışma", Classification: "VA" }, { Name: "Bekleme", Classification: "NVA" }],
  Samples: Array.from({ length: 40 }, (_, i) => ({ AtMs: i * 1000, Category: i % 4 ? "Çalışma" : "Bekleme" })) })]);
const satir = etutler.map(([konu, study], i) => {
  Object.assign(study, { Id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`, Updated: new Date(tarih).toISOString() });
  return JSON.stringify({ id: `${etiket}/${konu}`, beklenen: ozetle(v, study), paket: v.core.exportPackage(study), kayit: v.core.toRecord(study) });
});
writeFileSync(new URL(`eski-kayit/${etiket}.json`, burasi), `[\n${satir.join(",\n")}\n]\n`);
console.log(`${etiket}: ${satir.length} kayıt`);
