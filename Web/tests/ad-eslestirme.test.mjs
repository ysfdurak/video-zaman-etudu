// Ad eşleştirme (K3 "Harf", 27 Aralık 2026): KİL adımı KIL ile birleşip önce/sonra karşılaştırmasından düşüyordu.
// Ayni ve Farkli çiftleri elle yazıldı (Tools/EkAlanlar/uret.mjs); masaüstü aynı dosyayı Checks/V2Checks.cs ile sınar.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sameName, nameKeys, compareStudies, measureScope, importPackage, newStudy } from "../js/core.js";

const P = JSON.parse(readFileSync(new URL("../../Shared/ek-alanlar.json", import.meta.url), "utf8")).AdEslestirme;
const oku = (t) => importPackage(new TextEncoder().encode(t));

test("aynı ve ayrı adlar", () => {
  assert.ok(P.Ayni.length >= 40 && P.Farkli.length >= 40);
  for (const [a, b] of P.Ayni) assert.ok(sameName(a, b) && sameName(b, a), `${a} = ${b}`);
  for (const [a, b] of P.Farkli) assert.ok(!sameName(a, b) && !sameName(b, a), `${a} ≠ ${b}`);
});

test("KIL ve KİL iki satır; ölçülen hiçbir adım listeden düşmez", () => {
  const [k] = P.Karsilastirma, r = compareStudies(oku(k.A), oku(k.B));
  assert.deepEqual(r.Rows.map((x) => x.Step), ["KIL", "KİL"]);
  assert.ok(Math.abs(r.Rows[1].Before - 9.02) < 0.05 && Math.abs(r.Rows[1].After - 9.52) < 0.05);
  for (const x of P.Karsilastirma) {
    const c = compareStudies(oku(x.A), oku(x.B)), top = (alan) => c.Rows.reduce((s, y) => s + (y[alan] ?? 0), 0);
    assert.ok(Math.abs(top("Before") - c.Before) < 1e-9 && Math.abs(top("After") - c.After) < 1e-9, "satırların toplamı genel toplam");
  }
});

test("operatör sayısı: Ali SIK ile Ali SİK iki kişi, IZMIR ile İzmir tek", () => {
  const st = newStudy({ Name: "x", Video: "a.mp4" });
  st.Info = { Operator: "Ali SIK" }; st.ExtraVideos = [{ Name: "b.mp4", Operator: "Ali SİK" }];
  st.Observations = [{ StartMs: 0, EndMs: 5, Step: "a" }];
  assert.equal(measureScope(st).Operators, 1);
  assert.equal(new Set(["Ali SIK", "Ali SİK", "ali sık"].map(nameKeys([["Ali SIK", "Ali SİK", "ali sık"]]))).size, 2);
  assert.equal(new Set(["IZMIR", "İzmir"].map(nameKeys([["IZMIR"], ["İzmir"]]))).size, 1);
});

test("ad kümeye ancak kümedeki HER adla aynıysa girer: Kil ile KIL birleşince KİL ayrı kalır", () => {
  const kume = (...l) => { const k = nameKeys(l); return l.flat().map(k); };
  // KİL, Kil ile aynı ama KIL ile ayrıdır; biriyle aynı olması yetmez
  for (const sira of [["Kil", "KIL", "KİL"], ["KIL", "Kil", "KİL"]]) {
    const [a, b, c] = kume(...sira.map((x) => [x]));
    assert.equal(a, b, sira.join()); assert.notEqual(c, a, sira.join());
  }
  const [x, y, z] = kume(["Kil", "KİL"], ["KIL"]);
  assert.equal(x, y); assert.notEqual(z, x);
  assert.equal(new Set(kume(["DIKIM"], ["Dikim"], ["dikim"])).size, 1);
});
