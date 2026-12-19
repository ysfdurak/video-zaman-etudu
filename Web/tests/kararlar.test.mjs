// Kullanıcı kararları (19 Aralık 2026): tempo %10–%300 dışı reddedilir (ekran, paket, Windows), 50–150 dışı uyarı kalır;
// pay %40'ın üstündeyse "olağan dışı yüksek" uyarısı çıkar (hesap değişmez).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as core from "../js/core.js";
import { DICT as strings } from "../js/i18n.js";

const paket = (degistir) => {
  const d = JSON.parse(readFileSync(new URL("../../demo/sentetik-depo-etudu.vzetud", import.meta.url), "utf8"));
  degistir(d);
  return core.importPackage(new TextEncoder().encode(JSON.stringify(d)));
};

test("genel tempo %10–%300 dışında ekranda (alan hatası) ve ayar denetiminde reddedilir", () => {
  for (const pace of [9.99, 5, 300.01, 1000, 1e308]) {
    const s = { ...core.newSettings(), Pace: pace };
    assert.deepEqual(core.settingsFieldError(s)?.field, "Pace", `${pace} alan hatası`);
    assert.throws(() => core.validateSettings(s), `${pace} ayar reddi`);
  }
  for (const pace of [10, 20, 100, 300]) {
    const s = { ...core.newSettings(), Pace: pace };
    assert.equal(core.settingsFieldError(s), null, `${pace} kabul`);
    core.validateSettings(s);
  }
});

test("paketteki tempo %10–%300 dışındaysa paket reddedilir", () => {
  for (const pace of [5, 350]) assert.throws(() => paket((d) => { d.Settings.Pace = pace; }), core.PackageError, `${pace}`);
  assert.equal(paket((d) => { d.Settings.Pace = 300; }).Settings.Pace, 300);
});

test("kayıt ve adım temposu da %10–%300: 10'un altı yok sayılır", () => {
  assert.equal(core.cleanRating(5), null);
  assert.equal(core.cleanRating(10), 10);
  assert.equal(core.cleanRating(301), null);
  assert.deepEqual([...core.cleanStepPace({ A: 5, B: 10, C: 300, D: 301 }).keys()], ["B", "C"]);
});

test("pay %40'ın üstünde olağan dışı yüksek uyarısı; hesap değişmez", () => {
  assert.equal(core.ALLOWANCE_HIGH, 40);
  assert.equal(core.allowanceHigh({ Allowance: 40 }), false);
  assert.equal(core.allowanceHigh({ Allowance: 41 }), true);
  assert.equal(core.allowanceHigh({ Allowance: 99 }), true);
  assert.equal(core.withAllowance(10, { Allowance: 51, AllowanceMethod: "normal" }), 10 * 1.51);
  for (const dil of ["tr", "en"]) assert.match(strings[dil]["w.al.high"] ?? "", /\{v\}/, dil + ": uyarı metni");
  assert.match(strings.tr["set.err.pace"], /10/);
  assert.match(strings.en["set.err.pace"], /10/);
});
