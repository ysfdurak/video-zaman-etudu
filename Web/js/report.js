// Desktop/StudyExport.cs karşılığı: aynı sayfalar, sütunlar ve ayar satırları.
// Türkçe (varsayılan) çıktı masaüstüyle birebir aynıdır; İngilizce seçildiğinde başlıklar ve metin değerleri çevrilir.
import { analyzeSteps, everyText, analyzeCycles, seconds, videoLabel, VERSION, INFO_FIELDS, inProcessOrder, totalStandard, splitTotal, studyCycleSpread, deriveSteps, ALLOWANCE_PARTS, matchingParts, requiredObservations, hasModule, sufficiencyCounts, allowanceMethod, concurrentSteps, lossTime, errorTime, unreliableTime, classShares, recordMark, localMs, clipOf, videoCount, clipName, videoSpread, measureScope, recommendedCycles, machineRate, allowanceMissing, standardPending, plainAverage, repeatedRule, allowanceBreakdown } from "./core.js";
import { workbook } from "./xlsx.js";
import { outliers, lineBalance, taktCheck, standardWork, improvements, analyzeSampling, sampleGoal } from "./advanced.js";
import { t, result } from "./i18n.js";

const int = (n) => ({ int: n });
/** v1.14: ILO önerisinin bir kalemi için okunur ad (ekran ve Excel aynı adı kullanır), ör. "Duruş: Ayakta", "Yük: 12,5 kg". */
export function allowanceLineLabel(line, lang = "tr") {
  if (line.Key === "Personal" || line.Key === "Basic") return t("w.al.line." + line.Key, {}, lang);
  if (line.Key === "Weight") { // tablodan seçilen satırın kg karşılığı uzun ondalıktır (2,26796185): iki basamak yazılır
    const kg = String(Math.round(line.Kg * 100) / 100);
    return t("w.al.line.Weight", { kg: lang === "tr" ? kg.replace(".", ",") : kg }, lang);
  }
  return `${t("w.al." + line.Key, {}, lang)}: ${t(`w.al.${line.Key}.${line.Index}`, {}, lang)}`;
}
/** Her çevrimde görülmeyen adımda hangi hesabın uygulandığı; yoksa boş. C#: StudyExport.SeenText. */
export const seenText = (r, lang = "tr") => (r.SeenAs ? t("seen." + r.SeenAs, { n: r.OutOf, k: r.Seen, m: r.OutOf - r.Seen, d: everyText({ ...r, Times: 1 }, lang) }, lang) : "");
/** Tek çevrimde birden çok kez ölçülen adım kaç kez sayıldı; yoksa boş. C#: StudyExport.TimesText. */
export const timesText = (r, lang = "tr") => (r.OneCycle ? t(r.TimesSet ? "times.singleSet" : "times.single", { k: r.Times }, lang) : "");
/** Adımın hesap adımları tablosundaki açıklaması: hangi sıklık hesabının uygulandığı, elle yazılan tekrar, toplama girmeyen eşzamanlı iş. C#: StudyExport.CalcNote. */
export function calcNote(r, lang = "tr") {
  return [seenText(r, lang), r.OneCycle ? timesText(r, lang) : r.TimesSet ? t("calc.timesSet", {}, lang) : "",
    r.Concurrent ? t("x.o.concNote", {}, lang) : ""].filter(Boolean).join(" · ");
}
const pad = (n) => String(n).padStart(2, "0");
export const formatDate = (d, lang = "tr") => {
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return lang === "tr" ? `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${time}` : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${time}`;
};

/** v1.9: etüt durumu satırları (taslakta yok; eski çıktılar aynı kalır). */
export function statusRows(study, lang = "tr") {
  const p = study.PriorApproval;
  if (!study.Status && !p) return [];
  const tx = (key) => t(key, {}, lang);
  return [...(study.Status ? [[tx("x.s.status"), tx("status." + study.Status)]] : []),
    ...(study.ApprovedBy ? [[tx("x.s.approvedBy"), study.ApprovedBy]] : []),
    ...(study.ApprovedAt ? [[tx("x.s.approvedAt"), study.ApprovedAt]] : []),
    ...(p ? [...(p.By ? [[tx("x.s.priorBy"), p.By]] : []), ...(p.At ? [[tx("x.s.priorAt"), p.At]] : []), [tx("x.s.priorTotal"), p.Total ?? tx("prior.unknown")]] : [])];
}

/** v1.13: ek videolar (ad ve operatör); yoksa satır yok. */
const extraVideoRows = (study, lang) => (study.ExtraVideos ?? []).map((v, i) => [t("x.s.extraVideo", { n: i + 2 }, lang), [clipName(study, i + 1), v.Operator].filter(Boolean).join(" · ")]);

export function reportSheets(study, now = new Date(), lang = "tr") {
  if (study.StudyType === "sampling") return samplingSheets(study, now, lang);
  const tx = (key) => t(key, {}, lang);
  const head = (key) => tx(key).split("|");
  const yesNo = (v) => tx(v ? "yes" : "no");

  // Not sütunu yalnız notlu kayıt varsa eklenir; yoksa sayfa Windows çıktısıyla aynıdır.
  // Not ve tempo puanı sütunları yalnız veri varsa (yoksa ham sayfa Windows v1.2 çıktısıyla aynıdır).
  const notes = study.Observations.some((o) => o.Note);
  const ratings = study.Observations.some((o) => o.Rating);
  const many = videoCount(study) > 1; // birden çok videoda konumlar videoya göredir; son sütun video numarası
  const raw = [[...head("x.raw"), ...(notes ? [tx("x.note")] : []), ...(ratings ? [tx("x.rating")] : []), ...(many ? [tx("x.rawVideo")] : [])]];
  for (const row of [...study.Observations].sort((a, b) => a.StartMs - b.StartMs || a.EndMs - b.EndMs))
    raw.push([int(row.Cycle), row.Step, int(localMs(row.StartMs)), int(localMs(row.EndMs)), localMs(row.StartMs) / 1000, localMs(row.EndMs) / 1000,
      seconds(row), row.Classification, tx("mark.short." + (recordMark(row) || "in")), ...(notes ? [row.Note ?? ""] : []), ...(ratings ? [row.Rating ?? null] : []), ...(many ? [int(clipOf(row.StartMs) + 1)] : [])]);

  // v1.13.4 (H2-2): yeterlilik ortalamanın güven aralığıdır; baz tekrar eden süreyse "(ortalamaya göre)" yazılır.
  const suff = (r) => (study.Settings.RepeatedLow && r.Sufficiency !== "Hesaplanamıyor" ? t("suff.ofMean", { s: result(r.Sufficiency, lang) }, lang) : result(r.Sufficiency, lang));
  const steps = [head("x.steps")];
  const groups = [head("x.groups")];
  // Süreç sırası (Özet sayfası ve ekranla aynı).
  for (const r of inProcessOrder(study, analyzeSteps(study))) {
    steps.push([r.Step, int(r.Count), int(r.Excluded), r.Mean, r.Median, r.Min, r.Max, r.Deviation, r.CriticalT, r.ErrorPercent,
      suff(r), r.Base, r.Normal, r.Standard, r.Times > 1 ? everyText(r, lang) : Number.isInteger(r.Every) ? int(r.Every) : r.Every, r.Contribution, result(r.Method, lang)]);
    for (const g of r.Groups) groups.push([r.Step, g.Seconds, int(g.Count)]);
  }
  // v2.3: eşzamanlı adım varsa Çevrimler sayfasına "Eşzamanlı iş (sn)" sütunu eklenir (yoksa sayfa eskisiyle aynı).
  const inner = concurrentSteps(study).size > 0;
  const cycles = [[...head("x.cycles"), ...(inner ? [tx("x.cycles.concurrent")] : [])]];
  for (const c of analyzeCycles(study)) cycles.push([int(c.Cycle), c.Elapsed, c.Workload, ...(inner ? [c.Concurrent] : [])]);

  const s = study.Settings, rec = recommendedCycles(study);
  const config = [head("x.settings"),
    [tx("x.s.name"), study.Name], [tx("x.s.code"), study.Code], [tx("x.s.video"), videoLabel(study)],
    ...(study.OriginalVideoName ? [[tx("x.s.originalVideo"), study.OriginalVideoName]] : []), ...extraVideoRows(study, lang),
    [tx("x.s.raw"), int(study.Observations.length)], [tx("x.s.excluded"), int(study.Observations.filter((x) => x.Excluded).length)],
    [tx("x.s.pace"), s.Pace], [tx("x.s.allowance"), s.Allowance], [tx("x.s.allowanceMethod"), tx("x.alm." + allowanceMethod(s))],
    ...(study.Steps?.some((x) => x.Type === "Machine") ? [[tx("x.s.machineAllowance"), yesNo(false)], [tx("x.s.machineRate"), machineRate(s)]] : []),
    [tx("x.s.confidence"), s.Confidence], [tx("x.s.target"), s.TargetError],
    [tx("x.s.method"), tx(!s.RepeatedLow ? "x.s.methodMean" : repeatedRule(s) === "lowest" ? "x.s.methodLowest" : "x.s.methodRepeated")], [tx("x.s.group"), int(s.GroupMs)],
    [tx("x.s.stable"), yesNo(s.Stable)], [tx("x.s.guide"), int(rec.Floor)], ...(rec.Table ? [[tx("x.s.table"), int(rec.Table)]] : []),
    [tx("x.s.exported"), formatDate(now, lang)], [tx("x.s.version"), `${VERSION} (${tx("x.s.edition")})`]];

  // v1.5: ilk sayfa özet (yalnız tarayıcı sürümü). Diğer sayfalar masaüstüyle aynı kalır.
  const rows = inProcessOrder(study, analyzeSteps(study));
  const { Total: total, Concurrent: concurrentTotal, Overrun: overrun } = totalStandard(rows);
  const split = splitTotal(rows); // bekleme adımı varsa toplamın iki kısmı, ekrandaki sayılarla
  const spread = studyCycleSpread(study);
  const defs = new Map(deriveSteps(study).map((x) => [x.Name, x]));
  const { ByClass: byClass, AllMs: all } = classShares(study);
  const outCount = outliers(study).reduce((sum, g) => sum + g.Rows.length, 0);
  const loss = lossTime(study), error = errorTime(study), unreliable = unreliableTime(study), scope = measureScope(study);
  const balance = lineBalance(study);
  const takt = taktCheck(study, rows);
  const pending = standardPending(study);
  const summary = [head("x.summary"),
    [tx("x.s.name"), study.Name], [tx("x.s.code"), study.Code], ...statusRows(study, lang),
    ...INFO_FIELDS.filter((k) => study.Info?.[k]).map((k) => [tx("info." + k), study.Info[k]]),
    // v1.12: tempo ve tolerans onaylanmadıysa toplam "standart" diye yazılmaz; ondan türeyen kapasite ve takt satırları da yazılmaz
    ...(allowanceMissing(study) ? [[tx(pending ? "w.x.state" : "x.s.note"), tx(pending ? "al.missingPending" : "al.missing")]] : pending ? [[tx("w.x.state"), tx("w.x.pending")]] : []),
    [tx(pending ? (plainAverage(study) ? "w.x.average" : "w.x.provisional") : "x.o.total"), total], ...(concurrentTotal !== null ? [[tx("x.o.concurrent"), concurrentTotal]] : []), ...(overrun > 0 ? [[tx("x.o.overrun"), overrun]] : []),
    ...(split ? [[tx("x.o.work"), split.Work], [tx("x.o.wait"), split.Waiting]] : []),
    ...(pending ? [] : [[tx("x.o.rate"), total ? 3600 / total : null]]),
    // v1.13.4 (H1-1): takt doluluğu ve gereken operatör yalnız operatör işiyle; taktı aşan makine adımı ayrı satırda
    ...(study.Takt && !pending ? [[tx("x.o.takt"), study.Takt], [tx("x.o.load"), total ? takt.Load : null], [tx("x.o.operators"), total ? takt.Operators : null],
      ...(takt.MachineOver.length ? [[tx("x.o.machineOver"), takt.MachineOver.join(", ")]] : [])] : []),
    [tx("x.o.cycles"), int(spread.Count)], [tx("x.o.cv"), spread.Variation],
    [tx("x.o.insufficient"), int(sufficiencyCounts(rows).Insufficient)],
    ...(outCount ? [[tx("x.o.outliers"), int(outCount)]] : []),
    ...(balance.Stations.length && hasModule(study, "Balance") ? [[tx("x.o.eff"), balance.Efficiency], [tx("x.o.bottleneck"), balance.Bottleneck]] : []),
    ...(balance.MinOperators !== null && hasModule(study, "Balance") ? [[tx("x.o.minOps"), int(balance.MinOperators)]] : []),
    [tx("x.o.notComputable"), int(sufficiencyCounts(rows).NotComputable)],
    ...Object.entries(byClass).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => [tx("x.o.share") + " " + (k || tx("x.o.noClass")), (v / all) * 100]),
    // C19: kayıp NVA payındadır, hatanın ve güvenilmez kaydın süresi hiç sayılmaz; hepsi ayrı satırda (yoksa satır yok)
    ...(loss.Ms > 0 ? [[tx("x.o.loss"), loss.Ms / 1000], [tx("x.o.lossShare"), (loss.Ms / loss.AllMs) * 100]] : []),
    ...(unreliable.Ms > 0 ? [[tx("x.o.unreliable"), unreliable.Ms / 1000]] : []),
    ...(error.Ms > 0 ? [[tx("x.o.error"), error.Ms / 1000]] : []),
    [tx("x.o.videos"), int(scope.Videos)], [tx("x.o.operatorNames"), int(scope.Operators)],
    ...videoSpread(study).filter((x) => x.Cycles).map((x) => [t("x.o.video", { n: x.Clip + 1 }, lang) + (x.Operator ? " · " + x.Operator : ""), x.Mean]),
    [tx("x.s.pace"), s.Pace], [tx("x.s.allowance"), s.Allowance], [tx("x.s.allowanceMethod"), tx("x.alm." + allowanceMethod(s))],
    ...ALLOWANCE_PARTS.filter((k) => matchingParts(study.AllowanceParts, s.Allowance)[k] !== undefined)
      .map((k) => [`${tx("x.o.al")} ${tx("al." + k)}`, matchingParts(study.AllowanceParts, s.Allowance)[k]]),
    // v1.14 / Windows v2.6: "Bu oranı yaz" ile gelen ILO önerisinin kalemleri, her biri ayrı satırda (kalemler değiştiyse yazılmaz)
    ...allowanceBreakdown(study).map((line) => [`${tx("x.o.alIlo")} · ${allowanceLineLabel(line, lang)}`, line.Value]),
    [],
    head("x.o.steps")];
  for (const r of rows)
    summary.push([r.Step, defs.get(r.Step)?.Classification ?? "", int(r.Count), r.Pace, r.Standard, r.Times > 1 ? everyText(r, lang) : Number.isInteger(r.Every) ? int(r.Every) : r.Every, r.Contribution,
      total && r.Contribution !== null && !r.Concurrent ? (r.Contribution / total) * 100 : null, suff(r),
      r.Sufficiency === "Yetersiz" ? int(requiredObservations(r, s)) : null,
      // v2.3: eşzamanlı adımın payı boş; açıklama sütununda "Eşzamanlı (iç iş), eklenmedi"
      [r.Concurrent ? tx("x.o.concNote") : "", seenText(r, lang), r.UnsureCycles.length ? `${tx("x.o.timesNote")} (${tx("times.cycle")} ${r.UnsureCycles.join(", ")})` : "", defs.get(r.Step)?.Note ?? ""].filter(Boolean).join(" · ")]);

  // v1.8 sayfaları (eski sayfaların ardından). v1.13.4: makine adımı Dengeleme sayfasında işaretli; istasyon yüküne girmez.
  const machineTag = (p) => (p.Machine ? `${p.Step} (${tx("x.machineTag")})` : p.Step);
  const extra = [];
  // Hesap adımları: her satır analyzeSteps'in kendi ara değerleri; son satır toplam (eşzamanlı iş girmez)
  if (rows.length) extra.push({ name: tx("x.sheet.calc"), rows: [head("x.calc"),
    ...rows.map((r) => [r.Step, r.Base, r.Pace, r.Normal, r.Rate, tx(r.Waiting ? "calc.waiting" : r.Machine ? "calc.kind.machine" : "calc.kind.human"), r.Standard, r.Times, r.Every, r.Contribution, calcNote(r, lang)]),
    [tx("calc.total"), null, null, null, null, "", null, null, null, total, tx("calc.method." + allowanceMethod(s))],
    ...[...(overrun > 0 ? [["calc.overrun", overrun]] : []), ...(split ? [["calc.work", split.Work], ["calc.wait", split.Waiting]] : [])].map(([k, v]) => [tx(k), null, null, null, null, "", null, null, null, v, ""])] });
  const work = standardWork(study);
  if (work.Rows.length && hasModule(study, "Work")) extra.push({ name: tx("x.sheet.work"), rows: [head("x.work"),
    // Tür girilmemiş adım el işi sayılır; bu, sayfada "(varsayılan)" diye belirtilir.
    ...work.Rows.map((r, i) => [int(i + 1), r.Step, defs.get(r.Step)?.Type ? tx("type." + r.Type) : tx("type.ManualDefault"), r.Start, r.End, r.Seconds])] });
  if (balance.Stations.length && hasModule(study, "Balance")) extra.push({ name: tx("x.sheet.balance"), rows: [head("x.balance"),
    ...balance.Stations.flatMap((st) => st.Steps.map((p, i) => [st.Station, machineTag(p), p.Classification, p.Contribution, i === 0 ? st.Load : null])),
    ...balance.Unassigned.map((p) => [tx("balance.unassigned"), machineTag(p), p.Classification, p.Contribution, null])] });
  const ideas = improvements(study);
  if (ideas.length && hasModule(study, "Ideas")) extra.push({ name: tx("x.sheet.ideas"), rows: [head("x.ideas"),
    ...ideas.map((x) => [x.Step, x.Classification, x.Waste ? tx("waste." + x.Waste) : "", x.Idea, x.Contribution, x.Share, x.Loss])] });

  return [
    { name: tx("x.sheet.summary"), rows: summary },
    { name: tx("x.sheet.raw"), rows: raw }, { name: tx("x.sheet.steps"), rows: steps }, { name: tx("x.sheet.cycles"), rows: cycles },
    { name: tx("x.sheet.groups"), rows: groups }, { name: tx("x.sheet.settings"), rows: config }, ...extra
  ];
}

/** İş örneklemesi raporu: Özet, kategori sonuçları, gözlemler, ayarlar. */
function samplingSheets(study, now, lang) {
  const tx = (key) => t(key, {}, lang);
  const head = (key) => tx(key).split("|");
  const r = analyzeSampling(study);
  const cls = new Map(study.Categories.map((c) => [c.Name, c.Classification]));
  const summary = [head("x.summary"),
    [tx("x.s.name"), study.Name], [tx("x.s.code"), study.Code], [tx("x.s.studyType"), tx("studyType.sampling")], ...statusRows(study, lang),
    ...INFO_FIELDS.filter((k) => study.Info?.[k]).map((k) => [tx("info." + k), study.Info[k]]),
    [tx("x.o.n"), int(r.N)], [tx("x.o.required"), r.Required === null ? null : int(sampleGoal(r))],
    [tx("x.s.confidence"), study.Settings.Confidence], [tx("x.s.sampleError"), r.Error], [tx("x.o.z"), r.Z],
    ...(r.ByClass ? ["VA", "SVA", "NVA", ""].filter((c) => r.ByClass[c] > 0).map((c) => [tx("x.o.share") + " " + (c || tx("x.o.noClass")), r.ByClass[c]]) : [])];
  const results = [head("x.sampling"), ...r.Rows.map((x) => [x.Category, x.Classification, int(x.Count), x.Share, x.Low, x.High, x.Required === null ? null : int(x.Required)])];
  const many = videoCount(study) > 1;
  const samples = [[...head("x.samples"), ...(many ? [tx("x.rawVideo")] : [])], ...[...study.Samples].sort((a, b) => a.AtMs - b.AtMs).map((x) => [int(localMs(x.AtMs)), localMs(x.AtMs) / 1000, x.Category, cls.get(x.Category) ?? "", x.Note ?? "", ...(many ? [int(clipOf(x.AtMs) + 1)] : [])])];
  const config = [head("x.settings"), [tx("x.s.name"), study.Name], [tx("x.s.code"), study.Code], [tx("x.s.video"), videoLabel(study)],
    ...(study.OriginalVideoName ? [[tx("x.s.originalVideo"), study.OriginalVideoName]] : []), ...extraVideoRows(study, lang),
    [tx("x.s.confidence"), study.Settings.Confidence], [tx("x.s.sampleError"), r.Error],
    [tx("x.s.exported"), formatDate(now, lang)], [tx("x.s.version"), `${VERSION} (${tx("x.s.edition")})`]];
  return [
    { name: tx("x.sheet.summary"), rows: summary }, { name: tx("x.sheet.sampling"), rows: results },
    { name: tx("x.sheet.samples"), rows: samples }, { name: tx("x.sheet.settings"), rows: config }
  ];
}

export const reportBytes = (study, now, lang = "tr") => workbook(reportSheets(study, now, lang));
