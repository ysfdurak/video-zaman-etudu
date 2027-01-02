// Video İş Etüdü — tarayıcı arayüzü. Desktop/MainWindow.xaml.cs ile aynı akış ve mesajlar.
import {
  newStudy, newObservation, seconds, videoLabel, everyText, analyzeSteps, analyzeCycles, studentInv, validateSettings,
  exportPackage, importPackage, suggestedFileName, parseNumber, parsePositiveInt, EXTENSION,
  INFO_FIELDS, cleanInfo, cleanSteps, deriveSteps, inProcessOrder, studyCycleSpread, fullCycles, totalStandard, splitTotal, shown, compareStudies, cleanTakt, stepOrder, VERSION, resultChange, RULE, requiredObservations,
  ALLOWANCE_PARTS, cleanAllowanceParts, allowanceSum,
  cleanRating, cleanCategories, cleanSampleError, WORK_TYPES, WASTES,
  MODULES, hasModule, cleanModules, copySteps, observerAgreement, toRecord, fromRecord,
  sufficiencyCounts, recordAt, overlappingRecord, editableCycleMax, freeCode, settingsFieldError, parseTime,
  approvalIssues, losesNewFields, approverName, revokeApproval, newStudySettings, allowanceMethod, cleanAllowanceMethod, concurrentSteps,
  lossTime, errorTime, unreliableTime, unsureSteps, classShares, roundShares, recordMark, setRecordMark, relinkVideoName, standardPending, plainAverage,
  clipOf, localMs, clipBase, clipName, clipOperator, videoCount, videoSpread, measureScope, cleanExtraVideos, MAX_VIDEOS,
  recommendedCycles, suggestAllowance, machineAllowance, machineRate, allowanceMissing, personalValid, STEP_TIMES_MAX, WEIGHT_TABLE, LB_KG, ALLOWANCE_FACTORS, cleanAllowanceAnswers, repeatedRule, cleanRepeatedRule, paceWarnings, PACE_MAX, paceValid, allowanceHigh
} from "./core.js";
import { outliers, outlierMarks, histogram, lineBalance, autoBalance, taktCheck, standardWork, improvements, analyzeSampling, sampleGoal, samplesLeft, measureCount, SAMPLE_ROUGH, SAMPLE_MIN, randomMoment, stepFrame } from "./advanced.js";
import { stepChart, cycleChart, CLASS_COLORS, histogramChart, yamazumiChart, workChart, samplingChart } from "./charts.js";
import { reportBytes, allowanceLineLabel, calcNote, seenText, timesText } from "./report.js";
import { makeBackup, readBackup, isZip } from "./backup.js";
import { StudyStore } from "./store.js";
import { t, result, getLang, setLang, locale, applyStatic } from "./i18n.js";
import { sayiAlaniKoru } from "./ortak-arayuz.js";

sayiAlaniKoru();   // sayfayı kaydırmak odaktaki sayı alanını değiştirmesin
let homeOwn = false; // ilk girişte "Kendin ölç" seçildi mi (form ve tablo açılır)

/** Siteye konulduğunda Windows sürümünün indirme adresi (boşsa bağlantı gizlenir). */
const DESKTOP_URL = document.documentElement.dataset.desktopUrl ?? "";
const NUDGE_MAX_MS = 1000;
/** Sitede yayınlanan demolar (Web/demo/, kökteki demo/ klasörünün kopyası); arayüz diline göre seçilir.
 *  Demo gerçek bir iş videosudur (Pexels, paket etiketleme). Sentetik depo etüdü yalnız test fikstürüdür:
 *  testler ?demo=sentetik ile onu açar, çünkü hesap denetimleri onun bilinen sonuçlarına dayanır. */
const REAL_DEMOS = {
  tr: { package: "demo/gercek-etiketleme-etudu.vzetud", video: "demo/gercek-etiketleme.mp4", code: "DEMO-02", videoName: "gercek-etiketleme.mp4" },
  en: { package: "demo/real-labelling-study.vzetud", video: "demo/gercek-etiketleme.mp4", code: "DEMO-02", videoName: "gercek-etiketleme.mp4" },
};
const FIXTURE_DEMOS = {
  tr: { package: "demo/sentetik-depo-etudu.vzetud", video: "demo/sentetik-depo-etudu.mp4", code: "DEMO-01", videoName: "sentetik-depo-etudu.mp4" },
  en: { package: "demo/synthetic-warehouse-study.vzetud", video: "demo/synthetic-warehouse-study.mp4", code: "DEMO-01", videoName: "synthetic-warehouse-study.mp4" },
};
const DEMOS = new URLSearchParams(location.search).get("demo") === "sentetik" ? FIXTURE_DEMOS : REAL_DEMOS;

const $ = (id) => document.getElementById(id);
const store = new StudyStore();

const state = {
  studies: [], selectedStudyId: null, current: null,
  anchor: null, selectedStart: null, ready: false,
  selectedRow: null, selectedResult: null, internalSeek: false,
  stepIndex: 0,              // sıradaki kaydın adımı (state.current.Steps içindeki sıra)
  resume: null,              // elle başka adıma geçilmeden önceki adım (kapsam dışı kayıttan sonra dönülür)
  undo: [],                  // bu oturumda eklenen kayıtlar: {row, stepIndex, cycle}
  newVideo: null,            // {file, handle}
  clip: 0,                   // oynatıcıdaki video (0: ilk video; v1.13 bir etütte birden çok video)
  videos: new Map(),         // videoKey → {file, url} (bu oturumda bağlanan videolar)
  selectedSample: null, sampleUndo: [],   // iş örneklemesi (v1.8)
  checked: new Set(), visibleRows: [],     // v1.9: toplu düzenleme için işaretli kayıtlar
  saving: Promise.resolve()
};

const video = $("video");
const timeline = $("timeline");

// ------------------------------------------------------------ biçimlendirme

const fmt3 = (v) => (v === null || v === undefined ? "" : shown(v).toLocaleString(locale(), { minimumFractionDigits: 3, maximumFractionDigits: 3 }));
const fmtNum = (v) => v.toLocaleString(locale(), { useGrouping: false, maximumFractionDigits: 10 });
const pad = (n, w = 2) => String(n).padStart(w, "0");
const fmtDate = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return getLang() === "tr" ? `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${time}` : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${time}`;
};
/** Ek videodaki konumun önüne video numarası gelir ("2. video · 00:00:12,000"); ilk videoda yalnız konum. */
const clipMark = (ms) => (clipOf(ms) > 0 ? t("w.clip.short", { n: clipOf(ms) + 1 }) + " · " : "");
const fmtClock = (at) => clipMark(at) + fmtLocalClock(localMs(at));
const fmtTime = (at) => clipMark(at) + fmtLocalTime(localMs(at));
const fmtLocalClock = (ms) => {
  const t = Math.max(0, Math.round(ms));
  // Ondalık ayırıcı tablodakiyle aynı: Türkçede virgül.
  return `${pad(Math.floor(t / 3600000))}:${pad(Math.floor(t / 60000) % 60)}:${pad(Math.floor(t / 1000) % 60)}${getLang() === "tr" ? "," : "."}${pad(t % 1000, 3)}`;
};

/** Tablodaki konum: d:ss,SSS (saat varsa s:dd:ss,SSS). */
const fmtLocalTime = (ms) => {
  const t = Math.max(0, Math.round(ms));
  const sep = getLang() === "tr" ? "," : ".";
  const h = Math.floor(t / 3600000), m = Math.floor(t / 60000) % 60, sec = Math.floor(t / 1000) % 60;
  return `${h ? h + ":" + pad(m) : m}:${pad(sec)}${sep}${pad(t % 1000, 3)}`;
};
const pct = (v, digits = 0) => {
  if (v === null || v === undefined) return "";
  const n = v.toLocaleString(locale(), { maximumFractionDigits: digits, minimumFractionDigits: digits, signDisplay: "exceptZero" });
  return getLang() === "tr" ? (n.startsWith("+") || n.startsWith("-") || n.startsWith("−") ? n[0] + "%" + n.slice(1) : "%" + n) : n + "%";
};

// ------------------------------------------------------------ iletişim kutusu

const dialog = $("dialog");
let dialogOpen = false;

function showDialog(text, { confirm = false, pre = null, title = t("app.title") } = {}) {
  return openDialog(text, { pre, title, yes: confirm ? t("dialog.yes") : t("dialog.ok"), no: confirm ? t("dialog.no") : null }).then((v) => v === "yes");
}
/** İletişim kutusu: yes (birincil), isteğe bağlı alt ve no düğmeleri; seçilen düğmenin değeri döner (Esc: ""). */
function openDialog(text, { pre = null, title = t("app.title"), yes, alt = null, no = null, focus = "yes" }) {
  $("dialog-title").textContent = title;
  $("dialog-text").textContent = text;
  $("dialog-pre").hidden = pre === null;
  $("dialog-pre").textContent = pre ?? "";
  $("dialog-no").hidden = no === null;
  $("dialog-no").textContent = no ?? "";
  $("dialog-alt").hidden = alt === null;
  $("dialog-alt").textContent = alt ?? "";
  $("dialog-yes").textContent = yes;
  dialog.returnValue = "";
  dialogOpen = true;
  dialog.showModal();
  $("dialog-" + focus).focus();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => { dialogOpen = false; resolve(dialog.returnValue); }, { once: true });
  });
}
const ask = (text, title) => showDialog(text, { confirm: true, title });
const setStatusText = (id, text) => { $(id).textContent = text; $(id).hidden = !text; };

/** MainWindow.Guard: hatayı kullanıcıya gösterir, uygulamayı durdurmaz. */
async function guard(action) {
  try { await action(); }
  catch (error) {
    if (error?.key === "store.full" || error?.key === "store.writeFailed") await saveFailed(error);
    else await showDialog(errorText(error));
  }
}
/** Kayıt depoya yazılamadı: değişiklik yalnız bu pencerede. Ne olduğu ve tek adım (yedek) söylenir. */
async function saveFailed(error) {
  const choice = await openDialog(errorText(error), { title: t("title.saveFailed"), yes: t("btn.backupNow"), no: t("dialog.close") });
  if (choice === "yes") await guard(downloadBackup);
}
/** Çekirdek hataları anahtarla gelir (core.js); anahtarsız hata mesajı olduğu gibi gösterilir. */
function errorText(error) {
  if (!error?.key) return error?.message || String(error);
  const params = Object.fromEntries(Object.entries(error.params ?? {}).map(([k, v]) => [k, v && typeof v === "object" && v.key ? t(v.key) : v]));
  return t(error.key, params);
}
// Ölçüm (yalnız resmî demoda, js/olcum.js ile aynı koşul): ekran adı ve işlemin adı gider, etüt verisi ve video gitmez.
// Sık tekrarlanan işlemler (ölçüm, örnek kaydı) oturumda bir kez sayılır: "kaç kişi denedi" sorusu için yeterli.
const OLCUM_ACIK = location.hostname === "zaman-etudu.ysfdurak.com";
const olcGiden = new Set();
function olc(tur, ad) {
  if (!OLCUM_ACIK) return;
  if (tur === "olay") { if (olcGiden.has(ad)) return; olcGiden.add(ad); }
  (window.olcumKuyruk ||= []).push([tur, ad]);
}
/** Düğme → ölçüm olayı. Olay, işlem hatasız bittiğinde sayılır. */
const OLCUM_OLAY = {
  "demo": "islem:demo", "start-demo": "islem:demo", "create": "islem:etut_olustur", "import": "islem:ice_aktar",
  "pick-new-video": "islem:video_sec", "relink": "islem:video_sec", "excel": "islem:excel", "print": "islem:yazdir",
  "print-story": "islem:yazdir", "export": "islem:disa_aktar", "backup": "islem:yedek", "compare": "islem:karsilastir",
  "observer": "islem:gozlemci", "auto-balance": "islem:denge", "random-moment": "islem:ornekleme",
  "resume-last-btn": "islem:kaldigi_yer",
};
const on = (id, action, event = "click") => $(id).addEventListener(event, () => guard(async () => {
  await action();
  if (OLCUM_OLAY[id]) olc("olay", OLCUM_OLAY[id]);
}));

// ------------------------------------------------------------ tablolar

/**
 * rows: veri; cells(row) → [{text, num}]; isSelected(row); onSelect(row); onOpen(row)
 */
function renderTable(id, rows, cells, { isSelected = () => false, onSelect = null, onOpen = null, empty = "" } = {}) {
  const body = $(id).tBodies[0];
  body.replaceChildren();
  if (rows.length === 0 && empty) {
    const tr = body.insertRow();
    tr.className = "empty";
    const td = tr.insertCell();
    td.colSpan = $(id).tHead.rows[0].cells.length;
    td.textContent = empty;
    return;
  }
  for (const row of rows) {
    const tr = body.insertRow();
    tr.tabIndex = -1;
    tr.setAttribute("aria-selected", String(isSelected(row)));
    for (const cell of cells(row)) {
      const td = tr.insertCell();
      if (cell.check) {
        // Satır seçiminden bağımsız işaret (toplu düzenleme); tıklama satırı seçmez.
        const box = Object.assign(document.createElement("input"), { type: "checkbox", checked: cell.checked });
        box.setAttribute("aria-label", cell.label);
        box.addEventListener("click", (e) => e.stopPropagation());
        box.addEventListener("change", () => guard(() => cell.onCheck(box.checked)));
        td.className = "check-cell";
        td.append(box);
        continue;
      }
      td.textContent = cell.text;
      if (cell.num) td.className = "num";
    }
    if (onSelect) tr.addEventListener("click", () => guard(() => onSelect(row)));
    if (onOpen) tr.addEventListener("dblclick", () => guard(() => onOpen(row)));
  }
}
const txt = (text) => ({ text: String(text ?? "") });
const num = (text) => ({ text: String(text ?? ""), num: true });

// ------------------------------------------------------------ sekmeler

// v1.9: 1 Çalışmalar · 2 Hazırlık · 3 Ölçüm · 4 Analiz · 5 İyileştirme
const TABS = 5, TAB = { studies: 0, setup: 1, measure: 2, analysis: 3, improve: 4 };
let activeTab = 0;
const OLCUM_EKRAN = ["etutler", "tanim", "olcum", "analiz", "iyilestirme"];
function selectTab(index) {
  olc("ekran", OLCUM_EKRAN[index]);
  activeTab = index;
  for (let i = 0; i < TABS; i++) {
    $(`tab-${i}`).setAttribute("aria-selected", String(i === index));
    $(`tab-${i}`).tabIndex = i === index ? 0 : -1;
    $(`panel-${i}`).hidden = i !== index;
  }
  $("edition").hidden = index !== TAB.studies; // sürüm ve gizlilik satırı yalnız ilk ekranda
  if (index !== TAB.measure) pause();
  if (index === TAB.setup && state.current) renderStepTable();
  if (index === TAB.measure && state.current) renderSteps();
  if ((index === TAB.analysis || index === TAB.improve) && state.current) guard(refreshAnalysis);
}
for (let i = 0; i < TABS; i++) $(`tab-${i}`).addEventListener("click", () => selectTab(i));
olc("ekran", OLCUM_EKRAN[TAB.studies]); // açılış ekranı; kaldığı yerden açılırsa selectTab üzerine yazar
// Sekme listesinde ok tuşlarıyla gezinme (WAI-ARIA sekme deseni).
for (const list of document.querySelectorAll('[role="tablist"]'))
  list.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const tabs = [...list.querySelectorAll('[role="tab"]')].filter((b) => !b.disabled && !b.hidden && b.offsetParent !== null);
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    const next = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    e.preventDefault(); e.stopPropagation();
    tabs[next].focus(); tabs[next].click();
  });

function setTabsEnabled(enabled) {
  for (let i = 1; i < TABS; i++) $(`tab-${i}`).disabled = !enabled;
  applyModules();
}

/** Alt sekmeler (Analiz ve İyileştirme içinde). */
function selectSub(button) {
  for (const b of document.querySelectorAll(`.subtabs [data-group="${button.dataset.group}"]`)) {
    const on_ = b === button;
    b.setAttribute("aria-selected", String(on_));
    b.tabIndex = on_ ? 0 : -1;
    $(b.getAttribute("aria-controls")).hidden = !on_;
  }
}
for (const b of document.querySelectorAll(".subtabs [role=tab]"))
  b.addEventListener("click", () => { selectSub(b); if (state.current) guard(refreshAnalysis); });

/** Ölçüm sekmesindeki iki görünüm: ölçme ve kayıt düzeltme. */
const showRecorder = () => selectSub($("st-rec"));
const showRecords = () => { selectTab(TAB.measure); selectSub($("st-list")); };

/** Modüller: kapalı araçlar ve sütunlar gövde sınıflarıyla gizlenir; İyileştirme sekmesi araç yoksa görünmez. */
function applyModules() {
  const study = state.current;
  for (const m of MODULES) document.body.classList.toggle(`no-mod-${m}`, !!study && (isSampling() || !hasModule(study, m)));
  const anyTool = !!study && !isSampling() && MODULES.some((m) => hasModule(study, m));
  $("tab-4").hidden = !anyTool;
  if (!anyTool && activeTab === TAB.improve) selectTab(TAB.analysis);
  // Seçili alt sekme gizlendiyse ilk görünene geç.
  const group = [...document.querySelectorAll('.subtabs [data-group="im"]')];
  const visible = group.filter((b) => !study || hasModule(study, MODULE_OF[b.id]));
  if (visible.length && !visible.some((b) => b.getAttribute("aria-selected") === "true")) selectSub(visible[0]);
  if (study) for (const box of $("modules").querySelectorAll("input")) box.checked = hasModule(study, box.value);
}
const MODULE_OF = { "st-balance": "Balance", "st-work": "Work", "st-ideas": "Ideas", "st-story": "Cards" };

function updateHeader() {
  const h = $("header");
  h.replaceChildren(t("header.brand") + " ");
  const sep = document.createElement("span");
  sep.className = "sep";
  sep.textContent = "/";
  h.append(sep, state.current ? `${state.current.Code} · ${state.current.Name}` : t("header.studies"));
  document.title = state.current ? `${state.current.Code} · ${t("app.title")}` : t("app.docTitle");
  const c = state.resultChange; // eski kuralla kaydedilmiş etütte sonuç değiştiyse tek satır; fark yoksa görünmez
  setStatusText("result-note", !c ? "" : c.Before === null ? t("result.maybe", { after: fmt3(c.After) }) : t("result.changed", { before: fmt3(c.Before), after: fmt3(c.After), why: c.Why.map((k, i) => t("result.part", { why: t("result.why." + k), d: (c.Parts[i] > 0 ? "+" : "−") + fmt3(Math.abs(c.Parts[i])) })).join(", ") }));
  document.querySelector('meta[name="description"]')?.setAttribute("content", t("app.docDesc"));
}

// ------------------------------------------------------------ çalışmalar

/** Video adı; farklı adlı video bağlandıysa ilk ad da yazılır (inceleme C51). */
const videoWithOriginal = (s) => videoLabel(s) + (s.OriginalVideoName ? ` (${t("video.originalShort", { name: s.OriginalVideoName })})` : "") + (videoCount(s) > 1 ? ` +${videoCount(s) - 1}` : "");

async function reloadStudies() {
  state.studies = await store.readAll();
  renderTable("studies", state.studies,
    (s) => [txt(s.Code), txt(s.Name), txt([s.Info?.Station, s.Info?.Operator].filter(Boolean).join(" · ")),
      num(measureCount(s)), num(new Set(s.Observations.map((o) => o.Cycle)).size || ""), txt(studyState(s)), txt(statusLabel(s)), txt(videoWithOriginal(s)), txt(fmtDate(s.Updated))],
    {
      isSelected: (s) => s.Id === state.selectedStudyId,
      onSelect: (s) => { state.selectedStudyId = s.Id; reloadStudiesView(); },
      onOpen: (s) => openStudy(s),
      empty: t("list.empty")
    });
  const none = !selectedStudy();
  for (const id of ["open", "export", "delete"]) $(id).disabled = none;
  $("compare").disabled = state.studies.length < 2;
  $("purpose-compare-btn").hidden = state.studies.length < 2;
  // Hiç etüt yokken etüt satırı işlemleri gizlenir (yalnız oluştur ve içe al kalır).
  for (const id of ["open", "export", "backup", "compare", "delete"]) $(id).hidden = state.studies.length === 0;
  $("studies-hint").hidden = state.studies.length === 0;
  fillStepSources($("new-steps-from"), null);
  // Son açılan etüde dönüş bağlantısı (etüt açık değilken).
  let lastId = null;
  try { lastId = localStorage.getItem(LAST_KEY); } catch { /* gizli pencere */ }
  const last = state.studies.find((s) => s.Id === lastId);
  $("resume-last").hidden = !last || !!state.current;
  // İlk giriş: hiç etüt yoksa iki net seçenek (hazır sonucu gör / kendin ölç)
  $("start-choice").hidden = state.studies.length > 0 || !!state.current;
  $("demo").closest("p").hidden = !$("start-choice").hidden; // aynı demo bağlantısı kartta zaten var
  // İlk girişte yalnız iki seçenek: form, düğmeler ve tablo "Kendin ölç" seçilince açılır (kayıtlı etüdü olan her şeyi görür).
  $("home-work").hidden = !$("start-choice").hidden && !homeOwn;
  $("start-import").hidden = $("start-choice").hidden || homeOwn;
  if (last) {
    $("resume-last-btn").textContent = t("resume.last", { code: last.Code, name: last.Name });
    if (!state.selectedStudyId) { state.selectedStudyId = last.Id; for (const id of ["open", "export", "delete"]) $(id).disabled = false; }
  }
}
on("resume-last-btn", async () => {
  let lastId = null;
  try { lastId = localStorage.getItem(LAST_KEY); } catch { /* gizli pencere */ }
  const last = state.studies.find((s) => s.Id === lastId);
  if (last) await openStudy(last);
});
/** Durum: Taslak / Tamamlandı / Onaylandı (onaylayan ve tarih ile). */
function statusLabel(study) {
  const label = t("status." + (study.Status || "draft"));
  return study.Status === "approved" ? [label, study.ApprovedBy, study.ApprovedAt ? fmtDay(study.ApprovedAt) : ""].filter(Boolean).join(" · ")
    : study.Status === "reapprove" ? `${label} · ${priorText(study)}` : label;
}
/** "Önceki onay: M. Yıldız · 20.12.2026 · 153,900 sn"; böyle bir onay yoksa boş. */
function priorText(study) {
  const p = study.PriorApproval;
  return p ? t("prior.approval", { detail: [p.By, p.At ? fmtDay(p.At) : "", p.Total === null ? t("prior.unknown") : t("prior.total", { s: fmt3(p.Total) })].filter(Boolean).join(" · ") }) : "";
}
const fmtDay = (iso) => { const [y, m, d] = iso.slice(0, 10).split("-"); return getLang() === "tr" ? `${d}.${m}.${y}` : `${y}-${m}-${d}`; };
/** Adım kaynağı olabilecek zaman etütleri (adım listesi ya da ölçümü olan). */
const stepSources = (exceptId) => state.studies.filter((s) => s.Id !== exceptId && s.StudyType !== "sampling" && copySteps(s).length > 0);
function fillStepSources(select, exceptId, withNone = true) {
  const keep = select.value;
  const list = stepSources(exceptId);
  select.replaceChildren(...(withNone ? [new Option(t("stepsFrom.none"), "")] : []),
    ...list.map((s) => new Option(`${s.Code} · ${s.Name} (${copySteps(s).length})`, s.Id)));
  if (list.some((s) => s.Id === keep)) select.value = keep;
  return list;
}
const reloadStudiesView = () => reloadStudies();
/** Listede kısa durum: ölçüm yok / tüm adımlar yeterli / k adım yetersiz · m adım hesaplanamıyor (Analiz ve Excel ile aynı sayım). */
function studyState(study) {
  if (study.StudyType === "sampling") {
    const left = samplesLeft(study);
    return left === null ? t("state.sampleEmpty") : left === 0 ? t("state.ok") : t("state.sampleNeed", { k: left });
  }
  if (study.Observations.length === 0) return t("state.empty");
  const { Insufficient: bad, NotComputable: na } = sufficiencyCounts(analyzeSteps(study));
  if (!bad && !na) return t("state.ok");
  return [bad ? t("state.need", { k: bad }) : "", na ? t("state.na", { k: na }) : ""].filter(Boolean).join(" · ");
}
const selectedStudy = () => state.studies.find((s) => s.Id === state.selectedStudyId) ?? null;

/** Video seçimi: destekleyen tarayıcıda dosya tutamacı da alınır (sonraki oturumda yeniden bağlamak için). */
async function pickVideo() {
  if (window.showOpenFilePicker) {
    try {
      const [handle] = await window.showOpenFilePicker({
        types: [{ description: t("picker.videos"), accept: { "video/*": [".mp4", ".m4v", ".mov", ".webm", ".mkv", ".avi", ".wmv", ".mpg", ".mpeg"] } }],
        excludeAcceptAllOption: false, multiple: false
      });
      return { file: await handle.getFile(), handle };
    } catch (error) {
      if (error?.name === "AbortError") return null;
      // izin veya güvenlik hatasında klasik dosya seçiciye düş
    }
  }
  const file = await chooseFile($("video-file"));
  return file ? { file, handle: null } : null;
}

/** Gizli dosya girişini açar; seçim veya iptal ile sonuçlanır. */
function chooseFile(input) {
  input.value = "";
  return new Promise((resolve) => {
    const finish = () => {
      input.removeEventListener("change", finish);
      input.removeEventListener("cancel", finish);
      resolve(input.files?.[0] ?? null);
    };
    input.addEventListener("change", finish);
    input.addEventListener("cancel", finish);
    input.click();
  });
}

on("pick-new-video", async () => {
  const picked = await pickVideo();
  if (!picked) return;
  state.newVideo = picked;
  $("new-video").value = picked.file.name;
  // Ad boşsa dosya adından önerilir (kullanıcı değiştirebilir).
  if (!$("new-name").value.trim()) { $("new-name").value = picked.file.name.replace(/\.[^.]+$/, "").slice(0, 120); $("new-name").dispatchEvent(new Event("input")); }
  $("new-video").removeAttribute("aria-invalid"); $("new-video").classList.remove("invalid");
  // Boş, bozuk ya da desteklenmeyen video seçildiği anda söylenir; etüt açılana kadar beklenmez (hoyrat testi, Aralık 2026).
  setStatusText("create-error", "");
  const playable = await canPlay(picked.file);
  if (state.newVideo === picked && !playable) { $("new-video").setAttribute("aria-invalid", "true"); $("new-video").classList.add("invalid"); setStatusText("create-error", t("status.videoError")); }
});

/** Tarayıcı dosyayı video olarak açabiliyor mu? Yalnız kesin hata "hayır" sayılır; yavaş açılan büyük dosya sayılmaz. */
function canPlay(file) {
  return new Promise((resolve) => {
    const v = document.createElement("video"), url = URL.createObjectURL(file);
    const done = (ok) => { clearTimeout(late); v.removeAttribute("src"); URL.revokeObjectURL(url); resolve(ok); };
    const late = setTimeout(done, 8000, true);
    v.onloadedmetadata = () => done(true);
    v.onerror = () => done(false);
    v.preload = "metadata";
    v.src = url;
  });
}

/** Yeni etüt formunda eksik alanlar: alan işaretlenir (aria-invalid), formun altında hangi alanların eksik olduğu yazılır. */
const CREATE_FIELDS = [["new-name", "field.name"], ["new-video", "field.video"]];
function markCreateMissing(missing) {
  for (const [id] of CREATE_FIELDS) { $(id).removeAttribute("aria-invalid"); $(id).classList.remove("invalid"); }
  for (const id of missing) { $(id).setAttribute("aria-invalid", "true"); $(id).classList.add("invalid"); }
  setStatusText("create-error", missing.length ? t("msg.createMissingList", { list: CREATE_FIELDS.filter(([id]) => missing.includes(id)).map(([, k]) => t(k)).join(", ") }) : "");
}
for (const id of ["new-name"]) $(id).addEventListener("input", () => { if ($(id).value.trim()) { $(id).removeAttribute("aria-invalid"); $(id).classList.remove("invalid"); } });

/** Kod girilmediyse sıradaki boş numara: E-01, E-02… */
function autoCode() {
  const used = new Set(state.studies.map((s) => s.Code));
  let n = 1;
  while (used.has("E-" + pad(n))) n++;
  return "E-" + pad(n);
}

// Çift tık: ilk tık video tutamacını ve etüdü yazarken ikincisi aynı etüdü bir daha açmasın.
on("create", async () => {
  if (state.creating) return;
  state.creating = true;
  $("create").disabled = true;
  try { await createStudy(); } finally { state.creating = false; $("create").disabled = false; }
});
async function createStudy() {
  const name = $("new-name").value.trim(), code = $("new-code").value.trim() || autoCode();
  const missing = [!state.newVideo && "new-video", !name && "new-name"].filter(Boolean);
  markCreateMissing(missing);
  if (missing.length) { $(missing[0] === "new-video" ? "pick-new-video" : missing[0]).focus(); return; }
  const lines = $("new-steps").value.split("\n").map((x) => ({ Name: x, Classification: "" }));
  const info = readInfo("new-info");
  const sampling = purpose() === "sampling";
  // v1.9: adımlar başka etütten alınabilir (yazılan satırlar sona eklenir); kapsam (modüller) seçilir.
  const source = sampling ? null : state.studies.find((x) => x.Id === $("new-steps-from").value);
  const fromSource = source ? copySteps(source) : [];
  // v1.12: araçlar amaçtan gelir (sonradan Tanım sekmesinden değişir).
  const modules = purpose() === "balance" ? ["Balance"] : [];
  // v2.3: yeni etütte pay normal sürenin yüzdesi (× (1 + p)); eski ve içe alınan etütler kendi yöntemiyle kalır.
  const study = newStudy({ Name: name, Code: code, Video: state.newVideo.file.name, Info: info, Settings: newStudySettings(), Basis: sampling ? "" : "pending",
    ...(sampling ? { StudyType: "sampling", Categories: cleanCategories(lines.some((l) => l.Name.trim()) ? lines : t("w.s.defaults").split("|").map((x) => ({ Name: x, Classification: "" }))) }
      : { Steps: cleanSteps([...fromSource, ...lines.filter((l) => !fromSource.some((x) => x.Name === l.Name.trim()))]), Modules: cleanModules(modules) }) });
  attachVideo(study, state.newVideo.file);
  if (state.newVideo.handle) await store.saveHandle(study.Id, state.newVideo.handle);
  await store.save(study);
  requestPersistence();
  state.newVideo = null;
  $("new-name").value = ""; $("new-code").value = ""; $("new-video").value = ""; $("new-steps").value = ""; document.querySelector('input[name="purpose"][value="standard"]').checked = true; syncNewType();
  $("new-steps-from").value = "";
  renderInfoFields("new-info", {});
  await openStudy(study);
}

on("open", async () => { const s = selectedStudy(); if (s) await openStudy(s); });

/** Demo etüdü: zaten varsa onu açar, yoksa içe alır. Video sunucudan değil sitenin kendi dosyasından gelir. */
/** Demo etüdünü açar; analiz=true ise doğrudan Analiz sekmesine geçer (ilk giriş: "Hazır sonucu gör"). */
async function openDemo(analiz = false) {
  const demo = DEMOS[getLang()];
  let study = state.studies.find((s) => s.Code === demo.code && s.ExpectedVideoName === demo.videoName);
  if (!study) {
    const response = await fetch(demo.package);
    if (!response.ok) throw new Error(t("msg.demoFailed"));
    study = importPackage(new Uint8Array(await response.arrayBuffer()));
    study.Modules ??= []; // v1.12: demo yalnız temel alanlarla açılır; araçlar Tanım'dan eklenir
    await store.save(study);
    requestPersistence();
  }
  await openStudy(study);
  if (analiz) selectTab(TAB.analysis);
}
on("demo", () => openDemo(false));
on("start-demo", () => openDemo(true));
on("start-import-btn", () => $("import").click());
on("start-own", () => { homeOwn = true; $("home-work").hidden = false; $("start-import").hidden = true; $("purposes").scrollIntoView({ block: "start", behavior: "smooth" }); $("purposes").querySelector("input:checked").focus({ preventScroll: true }); });

/** Demo videosu bağlı değilse sitenin kendi kopyasından bağlar. */
async function attachDemoVideo(study) {
  const demo = [...Object.values(REAL_DEMOS), ...Object.values(FIXTURE_DEMOS)].find((d) => d.videoName === videoLabel(study));
  if (!demo) return false;
  try {
    const response = await fetch(demo.video);
    if (!response.ok) return false;
    attachVideo(study, new File([await response.blob()], demo.videoName, { type: "video/mp4" }));
    return true;
  } catch { return false; }
}

on("import", async () => {
  const file = await chooseFile($("package-file"));
  if (!file) return;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (isZip(bytes)) return restoreBackup(bytes);
  const study = importPackage(bytes);
  // Aynı kodlu etüt varsa: değiştir / ikisini de tut (kod sonuna sıra no eklenir) / vazgeç.
  const same = state.studies.find((s) => s.Code === study.Code);
  if (same) {
    const choice = await openDialog(t("msg.importDuplicate", { code: same.Code, name: same.Name }) + (losesNewFields(same, study) ? "\n\n" + t("import.oldVersion") : ""), { title: t("title.import"),
      yes: t("import.keepBoth", { code: freeCode(study.Code, state.studies) }), alt: t("import.replace"), no: t("dialog.cancel"), focus: "yes" });
    if (choice === "alt") {
      study.Id = same.Id; // aynı kayıt: bağlı video ve liste yeri korunur
      if (state.current?.Id === same.Id) closeStudy();
    } else if (choice === "yes") study.Code = freeCode(study.Code, state.studies);
    else return;
  } else if (!(await ask(t("msg.importConfirm", { name: study.Name, code: study.Code }), t("title.import")))) return;
  await store.save(study);
  requestPersistence();
  await openStudy(study);
});

on("export", async () => {
  await reloadStudies(); // liste açılışta okunur; öteki sekmenin ölçümleri dosyaya girsin
  const s = selectedStudy();
  if (!s) throw new Error(t("msg.selectToExport"));
  download(new Blob([exportPackage(s)], { type: "application/octet-stream" }), suggestedFileName(s, EXTENSION));
});

/** Bütün etütler tek .zip: içinde her etüt ayrı .vzetud paketi. */
on("backup", downloadBackup);
async function downloadBackup() {
  // Liste açılışta okunur: öteki sekmede yapılan ölçümler yedeğe girsin diye depo yeniden okunur (okunamazsa bellektekiyle sürer).
  try { await reloadStudies(); } catch { /* depo kapalıysa bellekteki liste yedeklenir */ }
  // Açık etütte yazılmamış değişiklik varsa son hâli bellekten alınır; yoksa depodaki yeğdir: öteki sekme onu ilerletmiş olabilir.
  const current = state.current, stored = current && state.studies.find((s) => s.Id === current.Id);
  const open = current && (!stored || current.Updated !== state.base) ? current : null;
  // İki sekmede de değiştiyse (uyarı kapatıldıysa) iki hâli de yedeğe girer; bu sekmedeki, kodunun sonuna (2) alır.
  const both = open && stored && stored.Updated !== state.base;
  const studies = both ? [{ ...open, Code: freeCode(open.Code, state.studies) }, ...state.studies] : open ? [open, ...state.studies.filter((s) => s.Id !== open.Id)] : state.studies;
  if (!studies.length) throw new Error(t("msg.backupNone"));
  const { bytes, count, skipped } = makeBackup(studies);
  const d = new Date(), pad2 = (n) => String(n).padStart(2, "0");
  download(new Blob([bytes], { type: "application/zip" }), `${t("backup.file")}-${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}.zip`);
  const done = t(skipped ? "msg.backupDoneSkipped" : "msg.backupDone", { count, skipped });
  setStatusText("studies-status", both ? `${done} ${t("msg.backupBoth", { name: open.Name, code: studies[0].Code })}` : done);
}

async function restoreBackup(bytes) {
  const { add, same, failed } = await readBackup(bytes, state.studies);
  const parts = [t("msg.restoreFound", { add: add.length, same })];
  if (failed.length) parts.push(t("msg.restoreFailed", { count: failed.length, names: failed.slice(0, 5).join(", ") }));
  if (!add.length) { await showDialog(parts.join(" "), { title: t("title.restore") }); return; }
  if (!(await ask(parts.join(" ") + " " + t("msg.restoreConfirm", { add: add.length }), t("title.restore")))) return;
  for (const study of add) await store.save(study);
  requestPersistence();
  await reloadStudies();
  setStatusText("studies-status", t("msg.restoreDone", { add: add.length }));
}

on("delete", async () => {
  const s = selectedStudy();
  if (!s) throw new Error(t("msg.selectToDelete"));
  if (!(await ask(t("msg.deleteConfirm", { name: s.Name, code: s.Code }), t("title.delete")))) return;
  if (state.current?.Id === s.Id) closeStudy();
  for (let i = 0; i < videoCount(s); i++) detachVideo(videoKey(s, i));
  await store.delete(s.Id);
  state.selectedStudyId = null;
  await reloadStudies();
});

function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

let persistenceAsked = false;
function requestPersistence() {
  if (persistenceAsked || !navigator.storage?.persist) return;
  persistenceAsked = true;
  navigator.storage.persist().catch(() => {});
}

// ------------------------------------------------------------ etüt açma / kapama

const LAST_KEY = "vze-last-study";
async function openStudy(study) {
  try { localStorage.setItem(LAST_KEY, study.Id); } catch { /* gizli pencere */ }
  state.current = study;
  state.base = study.Updated; // başka sekmenin kaydını ezmemek için: bu sekmenin bildiği son kayıt
  state.selectedStudyId = study.Id;
  state.resultChange = resultChange(study);
  study.Rule = RULE; // bilgi gösterildi; ilk değişiklikte kaydedilir
  updateHeader();
  stopMeasure();
  state.selectedStart = null;
  state.selectedRow = null;
  state.selectedResult = null;
  state.undo = [];
  // Adım listesi yoksa ölçümlerden çıkarılır; ilk değişiklikte kaydedilir.
  study.Steps = deriveSteps(study).map((x) => ({ ...x }));
  state.resume = null;
  // Kaldığı yerden devam: son kaydın ardındaki adım ve çevrim; video son kaydın bitişine gider (video hazır olunca).
  const point = resumePoint(study);
  state.stepIndex = point.step;
  state.resumeAt = point.at;
  state.clip = point.at === null ? 0 : Math.min(clipOf(point.at), videoCount(study) - 1);
  $("cycle").value = String(point.cycle);
  $("excluded").checked = false;
  document.body.classList.toggle("sampling-study", isSampling());
  syncShortcuts();
  $("sampling-side").hidden = !isSampling();
  $("time-side").hidden = isSampling();
  renderSteps();
  renderSampling();
  renderInfoFields("info-fields", study.Info);
  $("show-step-adv").checked = study.Steps.some((x) => x.Classification || x.Concurrent || x.Type);
  syncStepAdv();
  $("setup-more").open = false; setStatusText("setup-error", "");
  state.checked.clear();
  $("settings-box").open = false;
  showRecorder();
  $("add-step-box").open = !isSampling() && study.Steps.length === 0;
  setTabsEnabled(true);
  loadStatus();
  // Yeni etüt (adım ve ölçüm yok): Hazırlık; aksi halde ölçüm.
  selectTab(!isSampling() && study.Steps.length === 0 && study.Observations.length === 0 ? TAB.setup : TAB.measure);
  $("filter-step").value = ""; $("filter-cycle").value = "";
  refreshObservations();
  loadSettings();
  await loadVideo();
  await reloadStudies();
}

/** Son kayıttan sonraki adım/çevrim ve videoda kaldığı konum. */
function resumePoint(study) {
  const list = study.Steps.map((x) => x.Name);
  const rows = [...study.Observations].sort((a, b) => a.EndMs - b.EndMs || a.StartMs - b.StartMs);
  const at = rows.length ? rows[rows.length - 1].EndMs : null;
  const last = [...rows].reverse().find((o) => !o.Excluded && list.includes(o.Step));
  if (!last) return { step: 0, cycle: Math.max(1, ...study.Observations.map((o) => o.Cycle)), at };
  const i = list.indexOf(last.Step);
  return i + 1 < list.length ? { step: i + 1, cycle: last.Cycle, at } : { step: 0, cycle: last.Cycle + 1, at };
}

function closeStudy() {
  pause();
  stopMeasure();
  state.selectedStart = null;
  unloadVideo();
  state.current = state.resultChange = null;
  state.selectedRow = state.selectedResult = null;
  state.undo = [];
  for (const id of ["observations", "results", "cycles", "groups"]) $(id).tBodies[0].replaceChildren();
  $("steps").replaceChildren(); $("segments").replaceChildren(); $("charts").replaceChildren(); $("segment-legend").replaceChildren();
  $("row-editor").hidden = true;
  state.checked.clear(); $("bulk-editor").hidden = true;
  $("step-table").tBodies[0].replaceChildren();
  selectTab(0);
  setTabsEnabled(false);
  updateHeader();
}

/** Videonun anahtarı: ilk video etüdün Id'si (eski kayıtlarla aynı), ek videolar "Id#n". */
const videoKey = (study, clip = 0) => study.Id + (clip ? "#" + clip : "");
function attachVideo(study, file, clip = 0) {
  detachVideo(videoKey(study, clip));
  state.videos.set(videoKey(study, clip), { file, url: URL.createObjectURL(file) });
}

function detachVideo(key) {
  const v = state.videos.get(key);
  if (v) { URL.revokeObjectURL(v.url); state.videos.delete(key); }
}
/** Bağlı video; değilse daha önce izin verilmiş tutamaçtan ya da demodan sormadan bağlanır. */
async function attachedVideo(study, clip) {
  const key = videoKey(study, clip);
  if (!state.videos.has(key)) {
    const handle = await store.readHandle(key);
    if (handle && (await handle.queryPermission?.({ mode: "read" })) === "granted") {
      try { attachVideo(study, await handle.getFile(), clip); } catch { /* dosya taşınmış olabilir */ }
    }
  }
  if (!state.videos.has(key) && clip === 0) await attachDemoVideo(study);
  return state.videos.get(key) ?? null;
}

function unloadVideo() {
  pause();
  state.ready = false;
  timeline.disabled = true;
  video.removeAttribute("src");
  video.load();
}

async function loadVideo() {
  unloadVideo();
  $("position").textContent = fmtClock(0);
  timeline.value = "0";
  const study = state.current;
  if (!study) return;
  renderClips();
  const clip = state.clip, attached = await attachedVideo(study, clip);
  if (state.current !== study || state.clip !== clip) return; // bu arada başka etüde ya da videoya geçildi
  if (!attached) {
    const expected = clipName(study, clip);
    if (expected) say("status.noVideoExpected", { name: expected }); else say("status.noVideo");
    return;
  }
  say("status.opening");
  video.src = attached.url;
  video.load();
}

on("relink", async () => {
  const study = state.current, clip = state.clip, key = study ? videoKey(study, clip) : "";
  if (!study) return;
  let picked = null;
  // Kayıtlı tutamaç varsa önce izin iste: dosyayı yeniden aramaya gerek kalmaz.
  const handle = await store.readHandle(key);
  if (handle?.requestPermission && !state.videos.has(key)) {
    try {
      if ((await handle.requestPermission({ mode: "read" })) === "granted") picked = { file: await handle.getFile(), handle };
    } catch { /* dosya bulunamazsa seçiciye geç */ }
  }
  picked ??= await pickVideo();
  if (!picked) return;
  const expected = clipName(study, clip);
  const used = clipObservations().length > 0;
  const differs = expected && picked.file.name !== expected ? t("relink.differs", { name: picked.file.name }) : "";
  const note = expected ? t("relink.note", { name: expected }) + (clip === 0 && study.OriginalVideoName ? t("relink.original", { name: study.OriginalVideoName }) : "") : "";
  if (used && !(await ask(t("relink.confirm", { note, differs }), t("title.relink")))) return;
  // Ölçüm yokken de farklı adlı dosya için sorulur (beklenen ad sessizce değişmesin).
  if (!used && differs && !(await ask(t("relink.differsOnly", { name: picked.file.name, expected }), t("title.relink")))) return;
  // İlk ad korunur: farklı adlı video bağlanınca beklenen adın yerine geçer ama ilk ad kaybolmaz (C51).
  if (clip === 0) relinkVideoName(study, picked.file.name); else study.ExtraVideos[clip - 1].Name = picked.file.name;
  attachVideo(study, picked.file, clip);
  if (picked.handle) await store.saveHandle(key, picked.handle);
  await save();
  stopMeasure();
  state.selectedStart = null;
  await loadVideo();
});

// ------------------------------------------------------------ v1.13: bir etütte birden çok video

/** Oynatıcıdaki videonun kayıtları (üst üste kayıt uyarısı, zaman çizgisi ve yeniden bağlama yalnız bunlara bakar). */
const clipObservations = () => (state.current?.Observations ?? []).filter((o) => clipOf(o.StartMs) === state.clip);
const clipSamples = () => (state.current?.Samples ?? []).filter((x) => clipOf(x.AtMs) === state.clip);
/** Oynatıcıdaki videonun sonu (etüt zamanında). */
const endMs = () => clipBase(state.clip) + Number(timeline.max);

function renderClips() {
  const study = state.current;
  if (!study) return;
  const n = videoCount(study);
  $("clip-row").hidden = n < 2;
  $("clip").replaceChildren(...Array.from({ length: n }, (_, i) => new Option(t("w.clip.option", { n: i + 1, name: clipName(study, i) }), String(i))));
  $("clip").value = String(state.clip);
  $("clip-operator").value = clipOperator(study, state.clip);
  $("clip-remove").hidden = state.clip === 0;
}

/** Başka videoya geçer (süren ölçüm biter); at verilirse video açılınca o konuma gider. */
async function switchClip(clip, at = null) {
  stopMeasure();
  state.selectedStart = null;
  state.clip = clip;
  state.resumeAt = at;
  await loadVideo();
}
$("clip").addEventListener("change", () => guard(() => {
  const clip = Number($("clip").value);
  const own = state.current.Observations.filter((o) => clipOf(o.StartMs) === clip);
  return switchClip(clip, own.length ? Math.max(...own.map((o) => o.EndMs)) : null);
}));
$("clip-operator").addEventListener("change", () => guard(async () => {
  const study = state.current, name = $("clip-operator").value.trim().slice(0, 200);
  if (state.clip === 0) { study.Info = cleanInfo({ ...study.Info, Operator: name }); renderInfoFields("info-fields", study.Info); }
  else { study.ExtraVideos[state.clip - 1].Operator = name; study.ExtraVideos = cleanExtraVideos(study.ExtraVideos); }
  await save();
}));
on("clip-add", async () => {
  const study = state.current;
  if (!study) return;
  if (videoCount(study) >= MAX_VIDEOS) throw new Error(t("w.clip.max", { n: MAX_VIDEOS }));
  const picked = await pickVideo();
  if (!picked || state.current !== study) return;
  pause();
  study.ExtraVideos = cleanExtraVideos([...(study.ExtraVideos ?? []), { Name: picked.file.name }]);
  const clip = videoCount(study) - 1;
  attachVideo(study, picked.file, clip);
  if (picked.handle) await store.saveHandle(videoKey(study, clip), picked.handle);
  // Yeni videoda ölçüm ilk adımdan ve yeni bir çevrimden başlar.
  state.stepIndex = 0;
  if (study.Observations.length) setCycle(Math.max(...study.Observations.map((o) => o.Cycle)) + 1);
  renderSteps();
  await switchClip(clip);
  state.clipNote = { n: clip + 1, cycle: $("cycle").value }; // video açılınca durum satırında gösterilir
  $("clip-operator").focus();
  await save();
});
on("clip-remove", async () => {
  const study = state.current, clip = state.clip;
  if (!study || clip === 0) return;
  const n = clipObservations().length + clipSamples().length;
  if (n) throw new Error(t("w.clip.removeUsed", { n }));
  // Sonraki videoların kayıtları bir dilim geri kayar.
  const back = (ms) => (clipOf(ms) > clip ? ms - clipBase(1) : ms);
  for (const o of study.Observations) { o.StartMs = back(o.StartMs); o.EndMs = back(o.EndMs); }
  for (const x of study.Samples) x.AtMs = back(x.AtMs);
  for (const st of study.Steps) if (Number.isFinite(st.FrameMs)) { if (clipOf(st.FrameMs) === clip) delete st.FrameMs; else st.FrameMs = back(st.FrameMs); }
  const last = videoCount(study) - 1;
  for (let i = clip; i <= last; i++) {
    detachVideo(videoKey(study, i));
    const next = i < last ? state.videos.get(videoKey(study, i + 1)) : null;
    if (next) { state.videos.set(videoKey(study, i), next); state.videos.delete(videoKey(study, i + 1)); }
    await store.saveHandle(videoKey(study, i), i < last ? await store.readHandle(videoKey(study, i + 1)) : null);
  }
  study.ExtraVideos = study.ExtraVideos.filter((_, i) => i !== clip - 1);
  await switchClip(0);
  refreshObservations();
  renderSampling();
  say("w.clip.removed");
  await save();
});

// ------------------------------------------------------------ video

video.addEventListener("loadedmetadata", () => {
  state.ready = Number.isFinite(video.duration) && video.duration > 0;
  timeline.disabled = !state.ready;
  if (state.ready) timeline.max = String(Math.max(1, Math.round(video.duration * 1000)));
  say(state.ready ? (isSampling() ? "s.ready" : state.current?.Steps.length ? "status.ready" : "status.addSteps") : "status.noDuration");
  if (state.ready && state.resumeAt !== null && state.resumeAt !== undefined) {
    const at = Math.min(state.resumeAt, endMs());
    state.resumeAt = null;
    setPosition(at);
    const step = currentStep();
    if (step) say("status.resume", { at: () => fmtClock(at), step: step.Name, cycle: cycleValue() });
  }
  if (state.ready && state.clipNote) { say(isSampling() ? "w.clip.addedS" : "w.clip.added", state.clipNote); state.clipNote = null; }
  // İş örneklemesi videonun başından değil rastgele bir andan başlar.
  if (state.ready && isSampling() && state.current.Categories.length && !clipSamples().length) goRandomMoment();
  renderSegments();
});
video.addEventListener("error", () => {
  if (!video.getAttribute("src")) return;
  state.ready = false;
  timeline.disabled = true;
  stopMeasure();
  say("status.videoError");
});
video.addEventListener("ended", () => { pause(); updatePosition(); });
// v1.5: konum değişikliği ardışık ölçümü kesmez. Kullanıcı adım sınırını zaman çizgisinde arayıp Ölç’e basabilir;
// Ölç başlangıcın gerisindeyse kayıt eklenmez ve uyarı verilir.
video.addEventListener("seeked", () => { state.internalSeek = false; });
// Ölçerken çizgi sürüklenirse video durur: kullanıcı adımın bittiği kareyi arıyordur.
timeline.addEventListener("input", () => { if (!state.ready) return; const at = clipBase(state.clip) + Number(timeline.value); if (state.anchor !== null) pause(); seek(at); });
$("speed").addEventListener("change", () => { video.playbackRate = selectedSpeed(); });
setInterval(updatePosition, 80);

/** Etüt zamanındaki konum: videodaki konum + videonun dilimi. */
const positionMs = () => clipBase(state.clip) + Math.round(video.currentTime * 1000);
const selectedSpeed = () => Number($("speed").value) || 1;

function updatePosition() {
  if (!state.ready) return;
  const ms = positionMs();
  timeline.value = String(localMs(ms));
  $("position").textContent = fmtLocalClock(localMs(ms));
  updateLiveSegment(ms);
  updateLive(ms);
}

function play() {
  if (!state.ready) return;
  video.playbackRate = selectedSpeed();
  video.play().catch(() => {});
}

function pause() {
  if (state.ready && !video.paused) video.pause();
}

function setPosition(ms) {
  // Kayıt başka bir videodaysa önce o videoya geçilir.
  if (clipOf(ms) !== state.clip) { guard(() => switchClip(clipOf(ms), ms)); return; }
  state.internalSeek = true;
  video.currentTime = localMs(ms) / 1000;
  $("position").textContent = fmtLocalClock(localMs(ms));
  timeline.value = String(localMs(ms));
}

function seek(ms) {
  setPosition(ms);
  if (state.anchor !== null)
    say(ms > state.anchor ? "status.measuring" : ms === state.anchor ? "status.atStart" : "status.nudgeBehind", { s: ((a) => () => fmt3(localMs(a) / 1000))(state.anchor) });
}

/** İnce konumlama: en fazla 1 sn, videoyu duraklatır. */
function nudge(deltaMs) {
  requireVideo();
  const delta = Math.max(-NUDGE_MAX_MS, Math.min(NUDGE_MAX_MS, deltaMs));
  pause();
  const target = Math.max(clipBase(state.clip), Math.min(positionMs() + delta, endMs()));
  setPosition(target);
  if (state.anchor !== null && target <= state.anchor)
    say(target === state.anchor ? "status.atStart" : "status.nudgeBehind", { s: ((a) => () => fmt3(localMs(a) / 1000))(state.anchor) });
}

on("play", () => (video.paused ? play() : pause()));
/** Tek düğme: oynarken "Duraklat", dururken "Oynat". */
const syncPlay = () => { $("play").textContent = t(video.paused ? "btn.play" : "btn.pause"); };
for (const e of ["play", "pause", "emptied"]) video.addEventListener(e, syncPlay);
// Yalnız Oynat'a basılırsa hiçbir şey kaydedilmez; bunu ekranda söyle.
video.addEventListener("play", () => { if (state.anchor === null && state.current && !isSampling() && steps().length) say("w.status.watching"); });
on("back", () => nudge(-100));
on("forward", () => nudge(100));

// ------------------------------------------------------------ ölçüm

/** Ölçüm durumu satırı. say(anahtar, değerler) dil değişince yeniden çevrilebilsin diye anahtarı da saklar. */
function setStatus(text, memo = null) { $("status").textContent = text; state.statusMemo = memo; }
function say(key, params = {}) {
  // İşlev olan değerler (sayı biçimleri) her çizimde yeniden biçimlenir: dil değişince ondalık ayırıcı da değişir.
  const values = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, typeof v === "function" ? v() : v]));
  setStatus(t(key, values), { key, params });
}

function stopMeasure() {
  state.anchor = null;
  state.overlapOk = false; // çakışma onayı yalnız o ölçüm oturumu için
  if ($("now-live")) $("now-live").hidden = true;
  syncMeasure();
  $("measure").classList.remove("on");
  $("stop").hidden = true;
  updateLiveSegment();
}

function requireVideo() {
  if (!state.ready || !state.current) throw new Error(t("msg.needVideo"));
}

// ---- adım listesi

const steps = () => state.current?.Steps ?? [];
const currentStep = () => steps()[state.stepIndex] ?? null;

function renderSteps() {
  const box = $("steps");
  box.replaceChildren();
  const list = steps();
  if (state.stepIndex >= list.length) state.stepIndex = Math.max(0, list.length - 1);
  if (list.length === 0) {
    const p = document.createElement("p");
    p.className = "hint empty-steps";
    p.textContent = t("steps.empty");
    box.append(p);
  }
  // v1.9.1: adım düğmesinde yeterlilik göstergesi (geçerli ölçüm / gereken; yeterliyse ✓)
  const progress = new Map(state.current && !isSampling() ? analyzeSteps(state.current).map((r) => [r.Step, r]) : []);
  list.forEach((st, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "step-chip";
    b.setAttribute("aria-pressed", String(i === state.stepIndex));
    const k = document.createElement("span"); k.className = "key"; k.textContent = i < 9 ? String(i + 1) : "·";
    const n = document.createElement("span"); n.className = "name"; n.textContent = st.Name;
    b.append(k, n);
    if (st.Classification) {
      const c = document.createElement("span");
      c.className = "cls"; c.textContent = st.Classification;
      c.style.setProperty("--cls", CLASS_COLORS[st.Classification]);
      b.append(c);
    }
    const r = progress.get(st.Name);
    let tip = "";
    if (r && r.Count > 0) {
      const g = document.createElement("span");
      g.className = "prog";
      if (r.Sufficiency === "Yeterli") { g.textContent = "✓ " + r.Count; g.classList.add("ok"); tip = t("steps.progressOk", { n: r.Count }); }
      else if (r.Sufficiency === "Yetersiz") { const req = requiredObservations(r, state.current.Settings); g.textContent = `${r.Count}/${req}`; tip = t("steps.progress", { n: r.Count, req }); }
      else { g.textContent = String(r.Count); tip = t("steps.progressNa", { n: r.Count }); }
      b.append(g);
    }
    b.title = [st.Note, tip].filter(Boolean).join("\n");
    b.addEventListener("click", () => guard(() => selectStep(i)));
    box.append(b);
  });
  $("step-names").replaceChildren(...list.map((x) => Object.assign(document.createElement("option"), { value: x.Name })));
  updateNow();
}

/** Ölçüm düğmesi: ölçmeden önce "Başla", ölçerken biten adımın adı ("Koliyi al" bitti). */
function syncMeasure() {
  const st = currentStep(), label = state.anchor === null ? t("btn.start") : st ? t("w.measureStep", { step: st.Name }) : t("btn.measure");
  $("measure").textContent = label;
  $("measure").title = label;
}

/** Ölçerken ilerleme: kaç tam çevrim ölçüldü, önerilen en az sayı ve sonuca geçiş. */
function renderProgress() {
  const st = state.current, any = !!st && !isSampling() && st.Observations.length > 0;
  $("measure-progress").hidden = !any;
  if (!any) return;
  const n = fullCycles(st), { Floor: min, Table: table } = recommendedCycles(st);
  $("measure-progress-text").textContent = t(n >= min ? "w.progress.enough" : "w.progress.more", { n, min }) +
    (table > Math.max(min, n) ? " " + t("w.progress.table", { n: table }) : "");
  $("go-result").classList.toggle("primary", n >= min);
}
for (const id of ["go-result", "go-result-s"]) on(id, () => { pause(); selectTab(TAB.analysis); });

function updateNow() {
  const st = currentStep();
  syncMeasure();
  const cycle = $("cycle").value.trim() || "?";
  $("now-step").textContent = st ? t("now.value", { step: st.Name, cycle }) + ($("excluded").checked ? " · " + t("now.excluded") : "") : t("now.none");
  $("now-note").hidden = !st?.Note;
  $("now-note").textContent = st?.Note ? t("now.note", { note: st.Note }) : "";
}

/** Süren ölçümün geçen süresi (Sıradaki kayıt kutusunda). */
function updateLive(now) {
  const el = $("now-live");
  if (state.anchor === null) { el.hidden = true; return; }
  el.hidden = false;
  el.textContent = t(now > state.anchor ? "now.live" : now === state.anchor ? "now.liveAtStart" : "now.liveBehind", { s: fmt3(Math.max(0, now - state.anchor) / 1000) });
}

/** Elle adım seçimi. Önceki adım hatırlanır: araya giren kapsam dışı kayıttan sonra sıra oraya döner. */
function selectStep(i) {
  if (i < 0 || i >= steps().length) return;
  if (i !== state.stepIndex) state.resume = state.stepIndex;
  state.stepIndex = i;
  renderSteps();
}

/** table: false iken adım tablosu yeniden çizilmez (alan değişikliğinde odak kaybolmasın). */
async function saveSteps({ table = true } = {}) {
  state.current.Steps = cleanSteps(state.current.Steps);
  if (steps().length) setStatusText("setup-error", "");
  renderSteps();
  if (table) renderStepTable();
  await save();
}

async function addStep(inputId, classId, { quiet = false } = {}) {
  if (!state.current) return;
  const name = $(inputId).value.trim();
  // Boş kutuda Enter sessizce yok sayılır (ölçerken Enter alışkanlığı).
  if (!name) { if (quiet) return; throw new Error(t("msg.stepEmpty")); }
  if (steps().some((x) => x.Name === name)) throw new Error(t("msg.stepExists", { step: name }));
  steps().push({ Name: name, Classification: $(classId).value });
  $(inputId).value = "";
  // Ölçüm başladıysa yeni adım seçilir; araya giren bir kayıtsa (kapsam dışı) sonra önceki adıma dönülür.
  // Henüz ölçüm yokken (liste kuruluyor) seçim ilk adımda kalır.
  if (state.current.Observations.length > 0) {
    if (steps().length > 1) state.resume = state.stepIndex;
    state.stepIndex = steps().length - 1;
  }
  await saveSteps();
  if (state.ready && state.anchor === null) say("status.ready");
}
on("add-step", () => addStep("new-step", "new-step-class"));
on("setup-add-step", async () => { await addStep("setup-new-step", "setup-new-step-class"); $("setup-new-step").focus(); });
// Yeni adım kutusunda Enter adımı ekler (kısayollar metin kutusunda çalışmaz).
$("new-step").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); guard(() => addStep("new-step", "new-step-class", { quiet: true })); } });
$("setup-new-step").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); guard(() => addStep("setup-new-step", "setup-new-step-class", { quiet: true })); } });
on("edit-steps", () => selectTab(TAB.setup));
on("go-measure-setup", () => {
  // Adımsız ölçüm yapılamaz; kullanıcı eksik olanı burada, düğmenin yanında görür.
  const missing = !isSampling() && steps().length === 0;
  setStatusText("setup-error", missing ? t("w.setup.needStep") : "");
  if (missing) return $("setup-new-step").focus();
  if (!isSampling()) $("add-step-box").open = false; // adımlar yazıldı: ölçüm ekranı sade açılsın
  selectTab(TAB.measure);
});
const syncStepAdv = () => document.body.classList.toggle("no-step-adv", !$("show-step-adv").checked);
$("show-step-adv").addEventListener("change", syncStepAdv);

function moveStep(i, delta) {
  const list = steps(), j = i + delta;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  if (state.stepIndex === i) state.stepIndex = j; else if (state.stepIndex === j) state.stepIndex = i;
  return saveSteps();
}

// ---- Hazırlık: adım tablosu (v1.9; ölçüm ekranındaki adım araçlarının yerini alır)

const selectOf = (values, value, label) => {
  const sel = document.createElement("select");
  sel.append(new Option(t("class.none"), ""), ...values.map((v) => new Option(label(v), v)));
  sel.value = value ?? "";
  return sel;
};
function renderStepTable() {
  const body = $("step-table").tBodies[0];
  body.replaceChildren();
  if (!state.current || isSampling()) return;
  const list = steps();
  if (!list.length) {
    const tr = body.insertRow(); tr.className = "empty";
    const td = tr.insertCell(); td.colSpan = $("step-table").tHead.rows[0].cells.length; td.textContent = t("steps.empty");
    return;
  }
  const counts = new Map();
  for (const o of state.current.Observations) counts.set(o.Step, (counts.get(o.Step) ?? 0) + 1);
  // Telefonda satır kart olur; her hücre sütun adını data-label ile taşır (CSS ::before).
  const heads = [...$("step-table").tHead.rows[0].cells].map((th) => th.textContent);
  list.forEach((st, i) => {
    const tr = body.insertRow();
    const cell = (el, cls = "") => { const td = tr.insertCell(); td.dataset.label = heads[td.cellIndex] ?? ""; if (cls) td.className = cls; td.append(el); return el; };
    cell(document.createTextNode(String(i + 1)), "num");
    // Kaydetme adım nesnelerini yeniler (cleanSteps); bu yüzden adım her seferinde sırasından okunur.
    const cur = () => steps()[i];
    const name = cell(Object.assign(document.createElement("input"), { type: "text", value: st.Name, maxLength: 80, autocomplete: "off" }));
    name.setAttribute("aria-label", `${t("th.r.step")} ${i + 1}`);
    name.addEventListener("change", () => guard(() => renameStep(cur(), name)));
    const cls = cell(selectOf(["VA", "SVA", "NVA"], st.Classification, (v) => v), "step-adv");
    cls.setAttribute("aria-label", `${t("field.class")} · ${st.Name}`);
    cls.addEventListener("change", () => guard(() => setStepClass(cur(), cls.value)));
    const field = (el, key, clean, cssClass, label, affects = null) => {
      cell(el, cssClass);
      el.setAttribute("aria-label", `${label} · ${st.Name}`);
      el.addEventListener("change", () => guard(async () => {
        const v = clean(el.value), target = cur();
        // Makineye ve beklemeye tempo uygulanmaz: türün bunlara ya da bunlardan değişmesi standart süreyi değiştirir.
        if (affects?.some((x) => (v === x) !== (target[key] === x)) && stepUsed(target.Name) && !(await allowChange("step"))) { el.value = target[key] ?? ""; return; }
        if (v) target[key] = v; else delete target[key];
        await saveSteps({ table: false });
      }));
    };
    field(selectOf(WORK_TYPES, st.Type, (v) => t("type." + v)), "Type", (v) => (WORK_TYPES.includes(v) ? v : ""), "step-type", t("field.workType"), ["Machine", "Wait"]);
    // v2.3: eşzamanlı (iç iş) — başka adımın içinde yapılır, operatör süresine eklenmez
    const conc = cell(Object.assign(document.createElement("input"), { type: "checkbox", checked: st.Concurrent === true, title: t("concurrent.hint") }), "center step-adv");
    conc.setAttribute("aria-label", `${t("field.concurrent")} · ${st.Name}`);
    conc.addEventListener("change", () => guard(async () => {
      const target = cur();
      if (stepUsed(target.Name) && !(await allowChange("step"))) { conc.checked = target.Concurrent === true; return; }
      if (conc.checked) target.Concurrent = true; else delete target.Concurrent;
      await saveSteps({ table: false });
      refreshAnalysis();
    }));
    // Örnek metin yalnız ilk satırda (her satırda tekrar etmesin).
    field(Object.assign(document.createElement("input"), { type: "text", value: st.Note ?? "", maxLength: 200, autocomplete: "off", placeholder: i === 0 ? t("placeholder.stepNote") : "" }),
      "Note", (v) => v.trim().slice(0, 200), "", t("field.stepNote"));
    field(selectOf(WASTES, st.Waste, (v) => t("waste." + v)), "Waste", (v) => (WASTES.includes(v) ? v : ""), "mod-Ideas", t("field.waste"));
    field(Object.assign(document.createElement("input"), { type: "text", value: st.Idea ?? "", maxLength: 200, autocomplete: "off", placeholder: i === 0 ? t("placeholder.idea") : "" }),
      "Idea", (v) => v.trim().slice(0, 200), "mod-Ideas", t("field.idea"));
    cell(document.createTextNode(String(counts.get(st.Name) ?? 0)), "num");
    const actions = document.createElement("span");
    actions.className = "row-actions";
    for (const [text, label, action, disabled, danger] of [
      ["▲", t("setup.up"), () => moveStep(i, -1), i === 0, false],
      ["▼", t("setup.down"), () => moveStep(i, 1), i === list.length - 1, false],
      ["✕", t("setup.remove"), () => removeStep(i), false, true]]) {
      const b = Object.assign(document.createElement("button"), { type: "button", textContent: text, disabled, title: label });
      b.setAttribute("aria-label", `${label} · ${st.Name}`);
      if (danger) b.className = "danger";
      b.addEventListener("click", () => guard(action));
      actions.append(b);
    }
    cell(actions);
  });
}

/** Ad değişikliği kayıtlara, sıklığa ve adım temposuna da yansır. */
async function renameStep(st, input) {
  const next = input.value.trim();
  if (!next) { input.value = st.Name; throw new Error(t("msg.stepEmpty")); }
  if (next === st.Name) { input.value = st.Name; return; }
  if (steps().some((x) => x !== st && x.Name === next)) { input.value = st.Name; throw new Error(t("msg.stepExists", { step: next })); }
  const old = st.Name;
  if (stepUsed(old) && !(await allowChange("step"))) { input.value = old; return; }
  st.Name = next;
  for (const o of state.current.Observations) if (o.Step === old) o.Step = next;
  for (const map of [state.current.Frequency, state.current.StepPace, state.current.StepTimes])
    if (map.has(old)) { map.set(next, map.get(old)); map.delete(old); }
  refreshObservations();
  await saveSteps();
}
/** Adımın kaydı var mı (C12: kaydı olmayan adımın değişikliği standart süreyi etkilemez, onay korunur). */
const stepUsed = (name) => state.current.Observations.some((o) => o.Step === name);
async function setStepClass(target, value) {
  if (target.Classification !== value && stepUsed(target.Name) && !(await allowChange("step"))) { renderStepTable(); return; }
  target.Classification = value;
  const name = target.Name;
  await saveSteps({ table: false });
  const st = steps().find((x) => x.Name === name);
  // Kayıtlar da güncellensin mi: her değişiklikte sormak yerine tablonun altındaki tek seçenek (varsayılan açık).
  const others = state.current.Observations.filter((o) => o.Step === st.Name && o.Classification !== st.Classification);
  if (others.length && $("class-to-records").checked) {
    for (const o of others) o.Classification = st.Classification;
    refreshObservations();
    await save();
  }
}
async function removeStep(i) {
  const st = steps()[i];
  const used = state.current.Observations.filter((o) => o.Step === st.Name).length;
  if (!(await ask(used ? t("msg.stepRemoveUsed", { step: st.Name, n: used }) : t("msg.stepRemove", { step: st.Name }), t("title.stepRemove")))) return;
  if (used && !(await allowChange("step"))) return;
  steps().splice(i, 1);
  if (state.stepIndex > i) state.stepIndex--;
  await saveSteps();
}

on("step-frame", async () => {
  requireVideo();
  const st = currentStep();
  if (!st) throw new Error(t("msg.noSteps"));
  st.FrameMs = positionMs();
  await saveSteps({ table: false });
  const frame = st.FrameMs;
  say("status.frameSet", { step: st.Name, at: () => fmtClock(frame) });
});

// ---- Hazırlık: kapsam (modüller)

for (const box of document.querySelectorAll("#modules input"))
  box.addEventListener("change", () => guard(async () => {
    if (!state.current) return;
    state.current.Modules = cleanModules([...document.querySelectorAll("#modules input:checked")].map((x) => x.value));
    applyModules();
    await save();
  }));

// ---- Hazırlık: adımları başka etütten al

function copyPreview() {
  const src = state.studies.find((s) => s.Id === $("copy-source").value);
  const list = src ? copySteps(src) : [];
  $("copy-preview").textContent = list.length ? t("copy.preview", { n: list.length, names: list.map((x) => x.Name).join(" · ") }) : "";
}
$("copy-source").addEventListener("change", copyPreview);
on("copy-steps", async () => {
  if (!state.current) return;
  if (!fillStepSources($("copy-source"), state.current.Id, false).length) { await showDialog(t("copy.none")); return; }
  copyPreview();
  dialogOpen = true;
  const dlg = $("copy-dialog");
  dlg.returnValue = "";
  dlg.showModal();
  await new Promise((resolve) => dlg.addEventListener("close", resolve, { once: true }));
  dialogOpen = false;
  if (dlg.returnValue !== "yes") return;
  const src = state.studies.find((s) => s.Id === $("copy-source").value);
  if (!src) return;
  const copied = copySteps(src);
  const replace = document.querySelector('input[name="copy-mode"]:checked')?.value === "replace";
  // Değiştir kipinde ölçülmüş adımların tanımı (sınıf, eşzamanlı) değişebilir.
  if (replace && state.current.Observations.length && !(await allowChange("step"))) return;
  const measured = new Set(state.current.Observations.map((o) => o.Step));
  const current = steps();
  state.current.Steps = replace
    ? [...copied, ...current.filter((x) => measured.has(x.Name) && !copied.some((c) => c.Name === x.Name))]
    : [...current, ...copied.filter((c) => !current.some((x) => x.Name === c.Name))];
  state.stepIndex = 0;
  await saveSteps();
  say("copy.done", { n: copied.length, source: `${src.Code} · ${src.Name}` });
});

// ---- çevrim

function setCycle(n) {
  $("cycle").value = String(Math.max(1, n));
  updateNow();
}
const cycleValue = () => parsePositiveInt($("cycle").value, t("name.cycle"));
on("cycle-up", () => setCycle(cycleValue() + 1));
on("cycle-down", () => setCycle(cycleValue() - 1));
$("cycle").addEventListener("input", updateNow);
$("excluded").addEventListener("change", updateNow);

// ---- ölçüm

const recordText = (o) => ({ step: o.Step, cycle: o.Cycle, from: fmtTime(o.StartMs), to: fmtTime(o.EndMs) });

async function measure() {
  requireVideo();
  if (!currentStep()) throw new Error(t("msg.noSteps"));
  const now = positionMs();
  if (state.anchor === null) {
    // Ölçülmüş bir aralığın içinden başlamak üst üste kayıt üretir: sor (ya da son kaydın sonuna git).
    // v2.3: eşzamanlı adım başka kayıtların içinde olabilir; eşzamanlı adımların kayıtları da engel sayılmaz.
    const inner = concurrentSteps(state.current);
    const inside = inner.has(currentStep()?.Name) ? null : recordAt(clipObservations(), now, inner);
    if (inside) {
      const end = Math.max(...clipObservations().map((o) => o.EndMs));
      const choice = await openDialog(t("msg.overlapStart", recordText(inside)), { title: t("title.overlap"),
        yes: t("overlap.here"), alt: t("overlap.toEnd", { at: fmtTime(end) }), no: t("dialog.cancel"), focus: "alt" });
      if (choice === "alt") { pause(); setPosition(Math.min(end, endMs())); say("status.movedToEnd", { at: () => fmtClock(end) }); return; }
      if (choice !== "yes") return;
      state.overlapOk = true;
    }
    state.anchor = now;
    syncMeasure();
    // Başla videoyu da oynatır (Gelişmiş'ten kapatılır); video sonundaysa oynatmak başa sarardı.
    if ($("auto-play").checked && video.paused && !video.ended && now < endMs()) play();
    $("measure").classList.add("on");
    $("stop").hidden = false;
    say("status.started", { s: () => fmt3(localMs(now) / 1000) });
    updateLiveSegment(now);
    return;
  }
  if (now === state.anchor) throw new Error(t("msg.atStart", { s: fmt3(localMs(state.anchor) / 1000) }));
  if (now < state.anchor) throw new Error(t("msg.behindStart", { s: fmt3(localMs(state.anchor) / 1000) }));
  const inner = concurrentSteps(state.current);
  const hit = state.overlapOk || inner.has(currentStep()?.Name) ? null : overlappingRecord(state.current.Observations, state.anchor, now, inner);
  if (hit) {
    const anchor = state.anchor;
    if ((await openDialog(t("msg.overlapEnd", recordText(hit)), { title: t("title.overlap"), yes: t("overlap.add"), no: t("dialog.cancel"), focus: "no" })) !== "yes") return;
    if (state.anchor !== anchor) return; // bu arada ölçüm durduruldu ya da değişti
    state.overlapOk = true;
  }
  // C12: onaylı etütte ilk kayıttan önce bir kez sorulur (vazgeçilirse ölçüm sürer, kayıt eklenmez).
  if (state.current.Status === "approved") {
    const anchor = state.anchor;
    if (!(await allowChange("measure")) || state.anchor !== anchor) return;
  }
  // Kayıt eşzamanlı eklenir, çapa hemen ilerler; diske yazma arkadan gelir.
  const excluded = $("excluded").checked;
  const saving = addObservation(state.anchor, now);
  state.anchor = now;
  olc("olay", "islem:olcum"); // ilk gerçek kayıt: kişi uygulamayı gerçekten kullandı
  afterRecord(excluded);
  await saving;
}

/**
 * Kayıttan sonra sıra: kapsam dışı kayıt (ör. araya giren bir bekleme) sırayı ilerletmez; elle başka adıma
 * geçilmişse önceki adıma döner. Normal kayıtta otomatik ilerleme açıksa sıradaki adıma geçilir.
 */
function afterRecord(excluded) {
  if (excluded) {
    if (state.resume !== null && state.resume < steps().length) state.stepIndex = state.resume;
    state.resume = null;
    renderSteps();
    return;
  }
  state.resume = null;
  if ($("auto-advance").checked) advance();
}

/** Sıradaki adıma geçer; son adımdan sonra ilk adıma döner ve çevrimi artırır. */
function advance() {
  if (state.stepIndex + 1 < steps().length) state.stepIndex++;
  else { state.stepIndex = 0; setCycle(cycleValue() + 1); }
  renderSteps();
}

function markStart() {
  requireVideo();
  state.selectedStart = positionMs();
  const at = state.selectedStart;
  say("status.markStart", { s: () => fmt3(localMs(at) / 1000) });
}

async function addMarked() {
  requireVideo();
  if (state.selectedStart === null) throw new Error(t("msg.markFirst"));
  if (!currentStep()) throw new Error(t("msg.noSteps"));
  const start = state.selectedStart, end = positionMs();
  if (end <= start) throw new Error(t("msg.endAfterStart"));
  if (!(await allowChange("recordAdd"))) return;
  const saving = addObservation(start, end);
  state.selectedStart = null;
  await saving;
}

/** Doğrulama ve ekleme eşzamanlıdır (hata varsa hiçbir şey değişmez); kayıt sözü döner. */
function addObservation(start, end) {
  if (end <= start) throw new Error(t("msg.endAfterStart"));
  const st = currentStep();
  const cycle = cycleValue();
  const rating = readRating($("now-rating").value);
  const row = newObservation({ StartMs: start, EndMs: end, Step: st.Name, Classification: st.Classification, Excluded: $("excluded").checked, Cycle: cycle,
    ...($("excluded").checked ? { Loss: true } : {}),
    ...(rating !== null ? { Rating: rating } : {}) });
  if (state.current.Observations.some((x) => x.StartMs === start && x.EndMs === end && x.Cycle === row.Cycle && x.Step === row.Step && x.Excluded === row.Excluded))
    throw new Error(t("msg.duplicate"));
  state.current.Observations.push(row);
  state.undo.push({ row, stepIndex: state.stepIndex, cycle });
  // "Kayıp" işareti yalnız bir kayıt içindir.
  $("excluded").checked = false;
  refreshObservations();
  updateNow();
  say(row.Excluded ? "status.savedExcluded" : "status.saved", { step: row.Step, s: () => fmt3(seconds(row)), cycle });
  return save();
}

/** Son eklenen kaydı siler; adım, çevrim ve ölçüm başlangıcı o kaydın öncesine döner. */
async function undoLast() {
  if (!state.current) return;
  let last;
  while ((last = state.undo.pop()) && !state.current.Observations.includes(last.row)) { /* silinmiş kayıtları atla */ }
  if (!last) { say("status.nothingToUndo"); return; }
  if (!(await allowChange("recordDelete"))) { state.undo.push(last); return; }
  state.current.Observations.splice(state.current.Observations.indexOf(last.row), 1);
  if (state.selectedRow === last.row) selectRow(null);
  state.stepIndex = last.stepIndex;
  setCycle(last.cycle);
  if (state.anchor !== null && state.anchor === last.row.EndMs) state.anchor = last.row.StartMs;
  renderSteps();
  refreshObservations();
  say("status.undone", { step: last.row.Step, s: () => fmt3(seconds(last.row)) });
  await save();
}

on("measure", measure);
on("stop", () => { if (state.anchor !== null) { stopMeasure(); say("status.stopped"); } });
on("undo", undoLast);
on("mark-start", markStart);
on("add-marked", addMarked);

// ---- seçili kayıt

function selectRow(row) {
  state.selectedRow = row;
  $("row-editor").hidden = !row;
  if (row) {
    $("row-step").value = row.Step;
    $("row-cycle").value = String(row.Cycle);
    $("row-class").value = row.Classification;
    $("row-mark").value = recordMark(row);
    $("row-note").value = row.Note ?? "";
    $("row-rating").value = cleanRating(row.Rating) === null ? "" : fmtNum(row.Rating);
    $("row-start").value = fmtLocalTime(localMs(row.StartMs));
    $("row-end").value = fmtLocalTime(localMs(row.EndMs));
  }
}

/** Seçili kaydın başlangıç/bitiş alanları değiştiyse yeni değerler (doğrulanmış); değişmediyse null. */
function readRowTimes(row) {
  const startText = $("row-start").value, endText = $("row-end").value;
  if (startText === fmtLocalTime(localMs(row.StartMs)) && endText === fmtLocalTime(localMs(row.EndMs))) return null;
  const base = clipBase(clipOf(row.StartMs));
  const start = base + parseTime(startText, t("th.start")), end = base + parseTime(endText, t("th.end"));
  if (end <= start) throw new Error(t("msg.endAfterStart"));
  if (state.ready && clipOf(row.StartMs) === state.clip && end > endMs()) throw new Error(t("msg.timeAfterVideo", { at: fmtTime(endMs()) }));
  return { start, end };
}
for (const [id, target] of [["row-start-now", "row-start"], ["row-end-now", "row-end"]])
  on(id, () => { requireVideo(); if (state.selectedRow && clipOf(state.selectedRow.StartMs) === state.clip) $(target).value = fmtLocalTime(localMs(positionMs())); });

/** Kayıt düzeltmede çevrim: 1 ile (en büyük çevrim + 1) arası; uzak bir numara ayrı, tek kayıtlık çevrim açar. */
function editCycle(text) {
  const cycle = parsePositiveInt(text, t("name.cycle"));
  const max = editableCycleMax(state.current.Observations);
  if (cycle > max) throw new Error(t("msg.cycleRange", { max }));
  return cycle;
}

on("edit-row", async () => {
  const row = state.selectedRow;
  if (!row) return;
  const name = $("row-step").value.trim();
  if (!name) throw new Error(t("msg.stepEmpty"));
  const cycle = editCycle($("row-cycle").value);
  const times = readRowTimes(row);
  const rating = readRating($("row-rating").value);
  // C12: yalnız not değiştiyse onay korunur; kapsam dışı işareti tek başına değiştiyse nedeni ayrı yazılır.
  const edited = times !== null || row.Cycle !== cycle || row.Step !== name || row.Classification !== $("row-class").value || cleanRating(row.Rating) !== rating;
  const excludedChanged = recordMark(row) !== $("row-mark").value;
  if ((edited || excludedChanged) && !(await allowChange(edited ? "recordEdit" : "excluded"))) { selectRow(row); return; }
  row.Cycle = cycle;
  if (times) { row.StartMs = times.start; row.EndMs = times.end; }
  row.Step = name;
  row.Classification = $("row-class").value;
  setRecordMark(row, $("row-mark").value);
  const note = $("row-note").value.trim().slice(0, 200);
  if (note) row.Note = note; else delete row.Note;
  if (rating !== null) row.Rating = rating; else delete row.Rating;
  if (!steps().some((x) => x.Name === name)) { steps().push({ Name: name, Classification: row.Classification }); renderSteps(); }
  refreshObservations();
  say("status.rowUpdated", { step: row.Step });
  await save();
});

// ---- v1.9: toplu düzenleme (işaretli kayıtlar)

function updateBulk() {
  for (const o of [...state.checked]) if (!state.current?.Observations.includes(o)) state.checked.delete(o);
  const n = state.checked.size;
  $("bulk-editor").hidden = n === 0;
  $("bulk-title").textContent = t("bulk.title", { n });
  const visible = state.visibleRows;
  $("obs-all").checked = visible.length > 0 && visible.every((o) => state.checked.has(o));
  $("obs-all").indeterminate = n > 0 && !$("obs-all").checked;
}
$("obs-all").addEventListener("change", () => {
  for (const o of state.visibleRows) if ($("obs-all").checked) state.checked.add(o); else state.checked.delete(o);
  refreshObservations();
});
function clearBulkFields() {
  $("bulk-step").value = ""; $("bulk-cycle").value = ""; $("bulk-rating").value = "";
  $("bulk-class").value = "keep"; $("bulk-mark").value = "keep";
}
on("bulk-apply", async () => {
  const rows = [...state.checked];
  if (!rows.length) return;
  const name = $("bulk-step").value.trim(), cycleText = $("bulk-cycle").value.trim(), ratingText = $("bulk-rating").value.trim();
  const cls = $("bulk-class").value, ex = $("bulk-mark").value;
  const cycle = cycleText ? editCycle(cycleText) : null;
  const rating = ratingText ? readRating(ratingText) : null;
  if (!name && cycle === null && rating === null && cls === "keep" && ex === "keep") throw new Error(t("bulk.nothing"));
  if (!(await allowChange(name || cycle !== null || rating !== null || cls !== "keep" ? "recordEdit" : "excluded"))) return;
  for (const o of rows) {
    if (name) o.Step = name;
    if (cycle !== null) o.Cycle = cycle;
    if (cls !== "keep") o.Classification = cls;
    if (ex !== "keep") setRecordMark(o, ex);
    if (rating !== null) o.Rating = rating;
  }
  // Yeni adım, taşınan kayıtların sınıfını alır (hepsi aynı sınıftaysa).
  const moved = new Set(rows.map((o) => o.Classification));
  if (name && !steps().some((x) => x.Name === name)) { steps().push({ Name: name, Classification: cls !== "keep" ? cls : moved.size === 1 ? [...moved][0] : "" }); state.current.Steps = cleanSteps(steps()); renderSteps(); }
  clearBulkFields();
  refreshObservations();
  say("bulk.done", { n: rows.length });
  await save();
});
on("bulk-delete", async () => {
  const rows = [...state.checked];
  if (!rows.length) return;
  if (!(await ask(t("bulk.deleteConfirm", { n: rows.length }), t("title.deleteRow")))) return;
  if (!(await allowChange("recordDelete"))) return;
  state.current.Observations = state.current.Observations.filter((o) => !state.checked.has(o));
  if (state.checked.has(state.selectedRow)) selectRow(null);
  state.checked.clear();
  refreshObservations();
  say("bulk.deleted", { n: rows.length });
  await save();
});
on("bulk-clear", () => { state.checked.clear(); refreshObservations(); });

on("delete-row", async () => {
  const row = state.selectedRow;
  if (!row || !state.current) return;
  if (!(await ask(t("msg.deleteRowConfirm"), t("title.deleteRow")))) return;
  if (!(await allowChange("recordDelete"))) return;
  state.current.Observations.splice(state.current.Observations.indexOf(row), 1);
  selectRow(null);
  refreshObservations();
  await save();
});
on("row-close", () => { selectRow(null); refreshObservations(); });

/** Kayıt tablosu süzgeci: adım ve çevrim (yalnız görünümü daraltır, hesaplara etkisi yok). */
function fillFilter(id, values, label) {
  const sel = $(id), keep = sel.value;
  sel.replaceChildren(new Option(t("filter.all"), ""), ...values.map((v) => new Option(label(v), String(v))));
  sel.value = values.map(String).includes(keep) ? keep : "";
}
function refreshObservations() {
  const all = state.current ? [...state.current.Observations].sort((a, b) => a.StartMs - b.StartMs || a.EndMs - b.EndMs) : [];
  fillFilter("filter-step", state.current ? stepOrder(state.current).filter((n) => all.some((o) => o.Step === n)) : [], (v) => v);
  fillFilter("filter-cycle", [...new Set(all.map((o) => o.Cycle))].sort((a, b) => a - b), (v) => String(v));
  const fs = $("filter-step").value, fc = $("filter-cycle").value;
  const rows = all.filter((o) => (!fs || o.Step === fs) && (!fc || String(o.Cycle) === fc));
  // İşaret yalnız görünen kayıtlarda kalır (süzgeç değişince gizlenen kayıt yanlışlıkla değişmesin).
  for (const o of [...state.checked]) if (!rows.includes(o)) state.checked.delete(o);
  state.visibleRows = rows;
  $("st-list").textContent = t("w.sub.list", { n: all.length });
  $("obs-count").textContent = all.length ? t(rows.length === all.length ? "filter.countAll" : "filter.count", { n: rows.length, total: all.length }) : "";
  renderTable("observations", rows,
    (r) => [{ check: true, checked: state.checked.has(r), label: `${t("bulk.row")} · ${r.Step} · ${fmtTime(r.StartMs)}`,
      onCheck: (v) => { if (v) state.checked.add(r); else state.checked.delete(r); updateBulk(); } },
      num(fmtTime(r.StartMs)), num(fmtTime(r.EndMs)), num(fmt3(seconds(r))), txt(r.Step), txt(r.Classification), txt(t("mark.short." + (recordMark(r) || "in"))), num(r.Cycle), num(cleanRating(r.Rating) === null ? "" : fmtNum(r.Rating)), txt(r.Note ?? "")],
    {
      isSelected: (r) => r === state.selectedRow,
      onSelect: (r) => {
        selectRow(r);
        // Kaydın başına gider; süren ölçüm kesilmez (kayıt başka videodaysa o videoya geçilir).
        if (state.ready || clipOf(r.StartMs) !== state.clip) seek(r.StartMs);
        refreshObservations();
      },
      empty: t("obs.empty")
    });
  updateBulk();
  renderSegments();
  renderSteps();
  renderProgress();
}

// ---- zaman çizgisindeki ölçülen aralıklar

function renderSegments() {
  const box = $("segments");
  box.replaceChildren();
  const total = Number(timeline.max);
  if (!state.current || !state.ready || !(total > 0)) { updateLiveSegment(); return; }
  // İş örneklemesi: gözlem anları ince işaret.
  for (const x of isSampling() ? clipSamples() : []) {
    const tick = document.createElement("span");
    tick.className = "seg tick";
    tick.style.left = (localMs(x.AtMs) / total) * 100 + "%";
    tick.style.setProperty("--cls", CLASS_COLORS[categoryClass(x.Category)] ?? CLASS_COLORS[""]);
    box.append(tick);
  }
  for (const o of clipObservations()) {
    const seg = document.createElement("span");
    seg.className = "seg" + ({ loss: " loss", error: " excluded", unreliable: " unreliable" }[recordMark(o)] ?? "") + (o === state.selectedRow ? " selected" : "");
    seg.style.left = (localMs(o.StartMs) / total) * 100 + "%";
    seg.style.width = Math.max(0.3, ((o.EndMs - o.StartMs) / total) * 100) + "%";
    seg.style.setProperty("--cls", CLASS_COLORS[o.Classification] ?? CLASS_COLORS[""]);
    box.append(seg);
  }
  const legend = $("segment-legend");
  const used = new Set(clipObservations().map((o) => recordMark(o) || o.Classification));
  legend.replaceChildren(...["VA", "SVA", "NVA", "", "loss", "unreliable", "error"].filter((c) => used.has(c)).map((c) => {
    const span = document.createElement("span");
    if (c === "loss" || c === "error" || c === "unreliable") { span.className = c === "error" ? "ex" : c; span.textContent = t("mark.short." + c); }
    else { span.style.setProperty("--c", CLASS_COLORS[c]); span.textContent = c || t("summary.noClass"); }
    return span;
  }));
  const live = document.createElement("span");
  live.id = "seg-live";
  live.className = "seg live";
  box.append(live);
  updateLiveSegment();
}

function updateLiveSegment(now = state.ready ? positionMs() : 0) {
  const live = $("seg-live");
  if (!live) return;
  const total = Number(timeline.max);
  if (state.anchor === null || !(total > 0)) { live.hidden = true; return; }
  const a = Math.min(state.anchor, now), b = Math.max(state.anchor, now);
  live.hidden = false;
  live.classList.toggle("behind", now <= state.anchor);
  live.style.left = (localMs(a) / total) * 100 + "%";
  live.style.width = Math.max(0.3, ((b - a) / total) * 100) + "%";
}

/** Kayıtlar sırayla yazılır; hızlı ardışık Ölç işlemlerinde sıra korunur. */
async function save() {
  if (!state.current) return;
  state.current.Updated = new Date().toISOString();
  if (state.resultChange) { state.resultChange = null; updateHeader(); } // etüt değişti: satırdaki "şimdi" sayısı eskidi
  const snapshot = state.current;
  // Taban (state.base) yazma sırasında okunur: art arda kayıtlarda bir öncekinin yazdığı Updated tabandır.
  state.saving = state.saving.catch(() => {}).then(async () => {
    const ok = await store.saveChecked(snapshot, state.base);
    if (ok && state.current === snapshot) state.base = snapshot.Updated;
    return ok;
  });
  const ok = await state.saving;
  if (ok === false && state.current === snapshot) await otherTabConflict(snapshot);
  await reloadStudies();
}

/** Etüt başka sekmede değişti: bu sekmenin hâli yazılmadı. Son hâli aç ya da bilerek bu sekmedekiyle üzerine yaz. */
async function otherTabConflict(snapshot) {
  if (dialogOpen) return;
  if (!(await store.get(snapshot.Id))) {
    const keep = await openDialog(t("msg.otherTabDeleted", { name: snapshot.Name }), { title: t("title.otherTabDeleted"), yes: t("btn.otherTabMine"), alt: t("btn.otherTabClose") });
    if (keep === "yes") { state.base = ""; await save(); } // bilerek yeniden oluşturulur
    else if (keep === "alt" && state.current === snapshot) closeStudy();
    return;
  }
  const choice = await openDialog(t("msg.otherTab", { name: snapshot.Name }), { title: t("title.otherTab"), yes: t("btn.otherTabLatest"), alt: t("btn.otherTabMine") });
  const fresh = await store.get(snapshot.Id);
  if (choice === "alt") { state.base = fresh ? fresh.Updated : state.base; await save(); }
  else if (choice === "yes" && fresh) await openStudy(fresh);
}

// ------------------------------------------------------------ kısayollar (K10)

const EDITABLE = new Set(["text", "search", "number", "email", "url", "tel", "password", ""]);
function isEditable(el) {
  if (!el) return false;
  if (el.isContentEditable || el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
  return el.tagName === "INPUT" && EDITABLE.has((el.getAttribute("type") ?? "").toLowerCase());
}

window.addEventListener("keydown", (e) => {
  if (activeTab !== TAB.measure || !state.current || dialogOpen || e.altKey) return;
  if (e.metaKey && e.key.toLowerCase() !== "z") return;
  if (isEditable(document.activeElement)) return;
  const step = e.shiftKey ? 1000 : e.ctrlKey ? 40 : 100;
  let action;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") action = isSampling() ? undoSample : undoLast;
  else if (!e.ctrlKey && /^[1-9]$/.test(e.key)) { const i = Number(e.key) - 1; action = isSampling() ? () => recordSample(i) : () => selectStep(i); }
  else if (isSampling() && e.key === "Enter") action = goRandomMoment;
  else switch (e.key) {
    case " ": action = () => (video.paused ? play() : pause()); break;
    case "Enter": action = measure; break;
    case "Escape":
      action = () => { if (state.anchor !== null) { stopMeasure(); say("status.stopped"); } };
      break;
    case "x": case "X": action = () => { $("excluded").checked = !$("excluded").checked; updateNow(); }; break;
    case "+": action = () => setCycle(cycleValue() + 1); break;
    case "-": action = () => setCycle(cycleValue() - 1); break;
    case "ArrowLeft": action = () => nudge(-step); break;
    case "ArrowRight": action = () => nudge(step); break;
    default: return;
  }
  e.preventDefault();
  e.stopPropagation();
  // Odaktaki düğmenin aynı tuşla ayrıca tetiklenmesini önle.
  if (document.activeElement instanceof HTMLButtonElement || document.activeElement?.type === "checkbox" || document.activeElement === timeline)
    document.activeElement.blur();
  if (!e.repeat || e.key.startsWith("Arrow")) guard(action);
}, true);

// ------------------------------------------------------------ analiz

function loadSettings() {
  const s = state.current?.Settings;
  if (!s) return;
  $("takt").value = state.current.Takt === null || state.current.Takt === undefined ? "" : fmtNum(state.current.Takt);
  $("balance-takt").value = $("takt").value;
  $("sample-error").value = state.current.SampleError === null || state.current.SampleError === undefined ? "" : fmtNum(state.current.SampleError);
  $("confidence").value = fmtNum(s.Confidence);
  $("target").value = fmtNum(s.TargetError);
  $("pace").value = fmtNum(s.Pace);
  // Onay beklerken girilmemiş tolerans boş görünür: %0 bir karar gibi durmasın.
  $("allowance").value = allowanceMissing(state.current) ? "" : fmtNum(s.Allowance);
  const parts = state.current.AllowanceParts ?? {};
  for (const k of ALLOWANCE_PARTS) $("al-" + k).value = parts[k] === undefined ? "" : fmtNum(parts[k]);
  $("allowance-parts").open = Object.keys(parts).length > 0;
  syncAllowanceField();
  $("group-ms").value = String(s.GroupMs);
  // 0 ortalama, 1 en düşük tekrar eden süre (v1.13.4), 2 en sık görülen süre (v1.13 kuralı; alanı olmayan etüt)
  $("method").value = !s.RepeatedLow ? "0" : repeatedRule(s) === "lowest" ? "1" : "2";
  $("allowance-method").value = allowanceMethod(s);
  $("stable").checked = s.Stable;
  updateSettingsSummary();
  $("basis-box").open = standardPending(state.current);
}
/** Tempo ve tolerans adımı: onaylanana kadar açık durur, onaylanınca tek satıra iner. */
function syncBasis() {
  const st = state.current;
  if (!st) return;
  renderAllowanceHelp();
  const pending = standardPending(st), s = st.Settings;
  $("basis-box").hidden = isSampling() || st.Observations.length === 0;
  $("basis-box").classList.toggle("pending", pending);
  $("basis-lead").hidden = $("basis-ok").parentElement.hidden = !pending;
  $("basis-summary").textContent = t(pending ? "w.basis.pending" : allowanceMissing(st) ? "al.notEntered" : "w.basis.summary", { pace: fmtNum(s.Pace), al: fmtNum(s.Allowance) });
  $("machine-rate-box").hidden = !st.Steps.some((x) => x.Type === "Machine");
  if (document.activeElement !== $("machine-rate")) $("machine-rate").value = machineRate(s) ? fmtNum(machineRate(s)) : "";
  // Tek hatırlatma sonucun üstünde: pay girilmediyse; tempo ve tolerans da onaylanmadıysa aynı satırda
  $("allowance-missing").hidden = st.Observations.length === 0 || !allowanceMissing(st);
  $("allowance-missing-text").textContent = t(pending ? "al.missingPending" : "al.missing");
  // v1.13.4: tempo kaynak ölçeğin (50–150) dışındaysa uyarı; değer engellenmez (H2-3)
  const pw = paceLines(st);
  $("pace-warn").textContent = pw.join(" ");
  $("pace-warn").hidden = pw.length === 0;
  // Karar 19 Aralık 2026: pay %40'ın üstündeyse uyarı (yazım hatası: 15 yerine 51); hesap değişmez
  $("al-high-warn").textContent = allowanceHigh(s) ? t("w.al.high", { v: fmtNum(s.Allowance) }) : "";
  $("al-high-warn").hidden = pending || !allowanceHigh(s);
  // v1.13.4: ILO önerisi normal sürenin yüzdesidir; etüt ÷ (1 − p) ile hesaplıyorsa kutuda söylenir (H3-1)
  $("al-shift-warn").hidden = allowanceMethod(s) !== "shift";
  $("improve-pending").hidden = !pending || st.Observations.length === 0;
}
on("basis-ok", async () => {
  const st = state.current;
  if (!st) return;
  await applySettingsInline();
  // Alan hatalıysa ya da onay penceresinden vazgeçildiyse tempo ve tolerans onaylanmış sayılmaz.
  if (!$("settings-error").hidden || state.current !== st) return;
  st.Basis = "confirmed";
  $("basis-box").open = false;
  refreshAnalysis();
  $("basis-box").querySelector("summary").focus();
  await save();
});
on("allowance-write", () => { $("basis-box").open = true; $("allowance").focus(); });
on("basis-skip", async () => {
  await applySettingsInline();
  if (!$("settings-error").hidden) return;
  $("basis-box").open = false; // sonuç "ortalama süre" olarak kalır; satıra basınca yeniden açılır
  $("basis-box").querySelector("summary").focus();
});
on("improve-basis", () => { selectTab(TAB.analysis); $("basis-box").open = true; $("pace").focus(); });
/** Katlanmış ayar kutusunun başlığı: geçerli ayarların tek satırlık özeti. */
function updateSettingsSummary() {
  const st = state.current;
  if (!st) return;
  const s = st.Settings;
  $("settings-summary").textContent = isSampling()
    ? t("set.summarySampling", { conf: fmtNum(s.Confidence), err: st.SampleError === null || st.SampleError === undefined ? t("set.autoValue", { e: fmtNum(5) }) : fmtNum(st.SampleError) })
    : t("set.summary", { conf: fmtNum(s.Confidence), target: fmtNum(s.TargetError),
      takt: st.Takt ? t("set.takt", { takt: fmtNum(st.Takt) }) : "" });
}

/** Ayar alanı hatası: hangi alanın yanlış olduğu işaretlenir (aria-invalid) ve ileti alanın adını söyler. */
const SETTING_FIELDS = ["confidence", "target", "pace", "allowance", "machine-rate", "group-ms", "takt", "sample-error", ...ALLOWANCE_PARTS.map((k) => "al-" + k)];
function fieldError(id, message) { const e = new Error(message); e.field = id; return e; }
function settingNumber(id, name) {
  try { return parseNumber($(id).value, name, getLang()); } catch (error) { throw fieldError(id, errorText(error)); }
}

/** Ayarlar alan değiştikçe uygulanır; geçersiz değer ekranda gösterilir, önceki geçerli ayar kalır. */
async function applySettings() {
  if (!state.current) return;
  $("settings-error").hidden = true;
  for (const id of SETTING_FIELDS) { $(id).removeAttribute("aria-invalid"); $(id).removeAttribute("aria-describedby"); $(id).classList.remove("invalid"); }
  let groupMs;
  try { groupMs = parsePositiveInt($("group-ms").value, t("name.group")); } catch (error) { throw fieldError("group-ms", errorText(error)); }
  const settings = {
    Confidence: settingNumber("confidence", t("name.confidence")), TargetError: settingNumber("target", t("name.target")),
    Pace: settingNumber("pace", t("name.pace")), Allowance: $("allowance").value.trim() === "" ? 0 : settingNumber("allowance", t("name.allowance")),
    RepeatedLow: $("method").value !== "0", GroupMs: groupMs,
    Stable: $("stable").checked,
    // v2.3: pay yöntemi her zaman açıkça saklanır (seçim yapılınca eski etüt de seçilen yönteme geçer)
    AllowanceMethod: cleanAllowanceMethod($("allowance-method").value) ?? allowanceMethod(state.current.Settings),
    ...(machineAllowance(state.current.Settings) ? {} : { MachineAllowance: false }), // yalnız eski sonucu göstermek için saklanır
    // v1.13.4: tekrar kuralı; ortalama seçiliyken önceki kural korunur
    ...(($("method").value === "1" || ($("method").value === "0" && cleanRepeatedRule(state.current.Settings.RepeatedRule))) ? { RepeatedRule: "lowest" } : {})
  };
  const FIELD_ID = { Confidence: "confidence", TargetError: "target", Pace: "pace", Allowance: "allowance", GroupMs: "group-ms" };
  const before = settingsFieldError(settings);
  if (before && before.field !== "Allowance") throw fieldError(FIELD_ID[before.field], t(before.key, { name: t("name.group") }));
  const rate = $("machine-rate").value.trim() === "" ? 0 : settingNumber("machine-rate", t("name.machineRate"));
  if (rate < 0 || rate >= 100) throw fieldError("machine-rate", t("set.err.machineRate"));
  if (rate > 0) settings.MachineRate = rate;
  if (settings.Allowance === 0) settings.AllowanceEntered = $("allowance").value.trim() !== ""; // bilerek yazılan 0 ile boş ayrılır
  // Kalem girildiyse toplam tolerans kalemlerden gelir.
  const parts = {};
  for (const k of ALLOWANCE_PARTS) {
    const text = $("al-" + k).value.trim();
    if (text === "") continue;
    const v = settingNumber("al-" + k, t("al." + k));
    if (v < 0 || v >= 100) throw fieldError("al-" + k, t("msg.partInvalid", { name: t("al." + k) }));
    if (v > 0) parts[k] = v;
  }
  if (Object.keys(parts).length) { settings.Allowance = allowanceSum(parts); delete settings.AllowanceEntered; }
  if (settingsFieldError(settings)?.field === "Allowance")
    throw fieldError(Object.keys(parts).length ? "al-" + Object.keys(parts)[0] : "allowance", t("set.err.allowance"));
  validateSettings(settings);
  const taktText = $("takt").value.trim();
  const takt = taktText === "" ? null : cleanTakt(settingNumber("takt", t("name.takt")));
  if (taktText !== "" && takt === null) throw fieldError("takt", t("msg.taktInvalid"));
  const errText = $("sample-error").value.trim();
  const sampleError = errText === "" ? null : cleanSampleError(settingNumber("sample-error", t("field.sampleError")));
  if (errText !== "" && sampleError === null) throw fieldError("sample-error", t("msg.sampleErrorInvalid"));
  // C12: standart süreyi etkileyen ayar ya da pay değiştiyse onaylı etütte önce sorulur; vazgeçilirse alanlar geri yüklenir.
  const old = state.current.Settings;
  const settingsChanged = ["Confidence", "TargetError", "Pace", "RepeatedLow", "GroupMs", "Stable"].some((k) => old[k] !== settings[k]) || repeatedRule(old) !== repeatedRule(settings);
  const allowanceChanged = old.Allowance !== settings.Allowance || allowanceMethod(old) !== settings.AllowanceMethod || machineRate(old) !== machineRate(settings)
    || JSON.stringify(cleanAllowanceParts(parts)) !== JSON.stringify(cleanAllowanceParts(state.current.AllowanceParts));
  if ((settingsChanged || allowanceChanged) && !(await allowChange(settingsChanged ? "settings" : "allowance"))) { loadSettings(); return; }
  // Beklemedeki etütte değer girmek onay sayılmaz; "Onayla" düğmesi gerekir.
  if (standardPending(state.current)) state.current.Basis = "pending";
  state.current.Settings = settings;
  state.current.Takt = takt;
  state.current.SampleError = sampleError;
  state.current.AllowanceParts = cleanAllowanceParts(parts);
  if ($("allowance").value.trim() !== "" || settings.Allowance !== 0) $("allowance").value = fmtNum(settings.Allowance);
  if ($("balance-takt")) $("balance-takt").value = $("takt").value;
  syncAllowanceField();
  updateSettingsSummary();
  await save();
  refreshAnalysis();
}
async function applySettingsInline() {
  try { await applySettings(); } catch (error) { showSettingsError(error, t("set.err.kept", { summary: $("settings-summary").textContent })); }
}
function showSettingsError(error, tail = "") {
  {
    // Yanlış alan işaretlenir; sonuçların hâlâ son geçerli ayarlarla hesaplandığı söylenir.
    if (error?.field) { $(error.field).setAttribute("aria-invalid", "true"); $(error.field).setAttribute("aria-describedby", "settings-error"); $(error.field).classList.add("invalid"); }
    $("settings-error").textContent = (errorText(error) + " " + tail).trim();
    $("settings-error").hidden = false;
    const at = error?.field ? $(error.field) : null;
    for (let d = at?.closest("details"); d; d = d.parentElement.closest("details")) d.open = true;
  }
}
for (const id of ["confidence", "target", "pace", "allowance", "allowance-method", "group-ms", "method", "stable", "takt", "sample-error", "machine-rate", ...ALLOWANCE_PARTS.map((k) => "al-" + k)])
  $(id).addEventListener("change", applySettingsInline);

// ---- v1.13: tolerans önerisi (ILO payları); yalnız alanları doldurur, onayı kullanıcı verir
// v1.14: kişisel ihtiyaç (tablonun sütunu: 5 ya da 7); sorular Bedensel / Ortam / Zihinsel başlıklarında.
const ALQ = ["Personal", ...Object.keys(ALLOWANCE_FACTORS)];
function allowanceAnswers() {
  const out = Object.fromEntries(Object.keys(ALLOWANCE_FACTORS).map((k) => [k, Number($("alq-" + k).value)]));
  const lb = Number(document.querySelector("#alw-table input:checked")?.value ?? 0);
  let personal = null; // boş ya da geçersiz: kullanıcı yazmadı
  try { const v = parseNumber($("alq-Personal").value, "", getLang()); if (personalValid(v)) personal = v; } catch { /* yazılırken */ }
  return { Personal: personal, ...out, Weight: lb * LB_KG };
}
/** Yük payı tablosu: varsayılan "ekleme"; satırlar WEIGHT_TABLE, kg libreden çevrilir. */
function renderWeightTable() {
  const chosen = document.querySelector("#alw-table input:checked")?.value ?? "0";
  $("alw-table").tHead.rows[0].replaceChildren(document.createElement("th"), ...t("w.al.wt.head").split("|").map((h) => Object.assign(document.createElement("th"), { textContent: h })));
  $("alw-table").tBodies[0].replaceChildren(...[[0, null], ...WEIGHT_TABLE].map(([lb, pay]) => {
    const tr = document.createElement("tr"), radio = Object.assign(document.createElement("input"), { type: "radio", name: "alw", value: String(lb), checked: String(lb) === chosen });
    const kg = fmtNum(Math.round(lb * LB_KG * 100) / 100);
    radio.setAttribute("aria-label", pay === null ? t("w.al.wt.none") : t("w.al.lineValue", { label: `${kg} kg`, v: pay }));
    tr.insertCell().append(radio);
    if (pay === null) { const td = tr.insertCell(); td.colSpan = 3; td.textContent = t("w.al.wt.none"); } else for (const v of [lb, kg, pay]) { const td = tr.insertCell(); td.className = "num"; td.textContent = String(v); }
    tr.addEventListener("click", () => { radio.checked = true; renderAllowanceHelp(); });
    radio.addEventListener("change", renderAllowanceHelp);
    return tr;
  }));
}
function renderAllowanceHelp() {
  if (!$("alw-table").tBodies[0].rows.length || $("alw-table").lang !== getLang()) { renderWeightTable(); $("alw-table").lang = getLang(); }
  const answers = allowanceAnswers(), blank = answers.Personal === null, s = suggestAllowance({ ...answers, Personal: answers.Personal ?? 0 }, false);
  const list = $("al-lines");
  list.replaceChildren(...s.Lines.map((line) => {
    const li = document.createElement("li");
    li.textContent = t("w.al.lineValue", { label: allowanceLineLabel(line, getLang()), v: fmtNum(line.Value) });
    return li;
  }));
  $("al-result").textContent = blank ? t("w.al.resultBlank", { f: s.Fatigue }) : t("w.al.result", { total: fmtNum(s.Total), p: fmtNum(s.Personal), f: s.Fatigue });
  $("al-note").hidden = true;
}
for (const k of ALQ) $("alq-" + k).addEventListener(k === "Personal" ? "input" : "change", renderAllowanceHelp);
on("al-apply", async () => {
  if (allowanceAnswers().Personal === null) { $("al-note").textContent = t("w.al.needPersonal"); $("al-note").hidden = false; $("alq-Personal").focus(); return; }
  const s = suggestAllowance(allowanceAnswers(), false);
  // H3-1: ILO oranları normal sürenin yüzdesidir (Niebel ve Freivalds 2009, s. 367 ve 371; Kanawaty 1992: ST = NT × (1 + Σpay)).
  // Etüt ÷ (1 − p) ile hesaplıyorsa oran o formülle yazılmaz: önce pay yöntemini × (1 + p) yapmak sorulur; hayırda hiçbir şey değişmez.
  const switching = allowanceMethod(state.current.Settings) === "shift";
  if (switching) {
    const diff = (1 / (1 - s.Total / 100) / (1 + s.Total / 100) - 1) * 100;
    if (!(await ask(t("w.al.switchAsk", { total: fmtNum(s.Total), diff: fmtNum(Math.round(diff * 100) / 100) }), t("w.al.switchTitle")))) return;
    $("allowance-method").value = "normal";
  }
  $("al-Personal").value = fmtNum(s.Personal); $("al-Fatigue").value = String(s.Fatigue);
  // v1.14: cevaplar etütte saklanır (Excel'de kalem kalem); yalnız kalemler öneriyle aynı kaldıkça kullanılır.
  state.current.AllowanceAnswers = cleanAllowanceAnswers(allowanceAnswers());
  $("allowance-parts").open = true;
  syncAllowanceField();
  $("allowance").value = fmtNum(s.Total);
  await applySettingsInline();
  if (switching && allowanceMethod(state.current.Settings) === "normal") setStatus(t("w.al.switched", { total: fmtNum(s.Total) }));
  $("basis-ok").focus();
});

/** Kalemler doluysa toplam alanı salt okunur olur ve toplamı gösterir. */
function syncAllowanceField() {
  const used = ALLOWANCE_PARTS.some((k) => $("al-" + k).value.trim() !== "");
  $("allowance").readOnly = used;
  $("allowance").title = used ? t("al.sumHint") : "";
  const sum = ALLOWANCE_PARTS.reduce((acc, k) => { const v = Number($("al-" + k).value.trim().replace(",", ".")); return acc + (Number.isFinite(v) ? v : 0); }, 0);
  $("al-sum").textContent = used ? t("al.sum", { sum: fmtNum(Math.round(sum * 1e6) / 1e6) }) : t("al.none");
}
for (const k of ALLOWANCE_PARTS) $("al-" + k).addEventListener("input", syncAllowanceField);
for (const id of ["filter-step", "filter-cycle"]) $(id).addEventListener("change", () => refreshObservations());

function refreshAnalysis() {
  const study = state.current;
  if (!study) return;
  syncBasis();
  $("groups-box").hidden = !study.Settings.RepeatedLow;
  $("sampling-body").hidden = !isSampling();
  if (isSampling()) { $("analysis-body").hidden = true; $("analysis-empty").hidden = true; refreshSampling(); return; }
  const previous = state.selectedResult;
  const rows = inProcessOrder(study, analyzeSteps(study));
  const selected = rows.find((r) => r.Step === previous) ?? rows[0] ?? null;
  state.selectedResult = selected?.Step ?? null;
  const empty = study.Observations.length === 0;
  $("analysis-empty").hidden = !empty;
  $("analysis-body").hidden = empty;
  $("improve-empty").hidden = !empty;
  $("improve-body").hidden = empty;
  $("sel-step").textContent = selected?.Step ?? "—";
  $("apply-step").disabled = !selected;
  renderTable("results", rows,
    (r) => [txt(r.Step), num(r.Count), num(r.Excluded), num(fmt3(r.Mean)), num(fmt3(r.Median)), num(fmt3(r.Min)), num(fmt3(r.Max)),
      num(fmt3(r.Deviation)), num(fmt3(r.CriticalT)), num(fmt3(r.ErrorPercent)), txt(sufficiencyText(r, study.Settings)), num(fmt3(r.Base)),
      num(fmtNum(r.Pace) + (study.StepPace.has(r.Step) && !r.Waiting ? " *" : "")), num(fmt3(r.Normal)), num(fmt3(r.Standard)), num(everyText(r, getLang())), num(fmt3(r.Contribution) + (r.Concurrent ? ` (${t("concurrent.short")})` : "")), txt(result(r.Method))],
    {
      isSelected: (r) => r.Step === state.selectedResult,
      onSelect: (r) => { state.selectedResult = r.Step; fillStepSettings(r); refreshAnalysis(); },
      // Çift tıklama: adımın kayıtları Ölçüm sekmesinde süzülmüş açılır.
      onOpen: (r) => { showRecords(); refreshObservations(); $("filter-step").value = r.Step; state.checked.clear(); refreshObservations(); },
      empty: t("analysis.empty")
    });
  $("times-note").textContent = timesNote(rows);
  $("times-note").hidden = !$("times-note").textContent;
  renderSeen(rows);
  renderCalc(study, rows);
  if (selected && previous !== selected.Step) fillStepSettings(selected);
  const spread = studyCycleSpread(study);
  renderTable("cycles", spread.Rows, (c) => [num(c.Cycle), num(fmt3(c.Elapsed)), num(fmt3(c.Workload)), num(c.Concurrent ? fmt3(c.Concurrent) : "—"), num(c.Incomplete ? t("cycles.incomplete") : (c.Outlier ? "⚠ " : "") + pct(c.DiffPercent))]);
  renderCycleNote(study, spread.Rows);
  renderCharts(study, rows, spread);
  renderTable("groups", selected?.Groups ?? [], (g) => [num(fmt3(g.Seconds)), num(g.Count)], { empty: t("groups.empty") });
  renderSummary(study, rows);
  renderAdvanced(study, rows, selected);
  const notes = [`${t(study.Settings.Stable ? "guide.stable" : "guide.general")} ${t("guide.tail")}`];
  $("analysis-guide").textContent = notes.join(" ");
  $("analysis-status").textContent = "";
}

/**
 * v2.3 (C3): iş yükü ile ölçülen geçen süre arasındaki fark açıklanır. Eşzamanlı adımların süresi farkı kapatıyorsa
 * açıklama, kapatmıyorsa (üst üste kayıt) uyarı gösterilir.
 */
function renderCycleNote(study, cycles) {
  const el = $("cycles-note");
  const inner = [...concurrentSteps(study)];
  const overlap = cycles.filter((c) => c.Workload - (c.Concurrent ?? 0) > c.Elapsed + 1e-6).length;
  const notes = [];
  if (inner.length && cycles.some((c) => c.Concurrent > 0)) notes.push(t("cycles.explain", { steps: inner.join(", ") }));
  if (overlap) notes.push(t("cycles.overlap", { k: overlap }));
  el.textContent = notes.join(" ");
  el.hidden = notes.length === 0;
}

function fillStepSettings(r) {
  $("every").value = state.current.Frequency.get(r.Step) ?? ""; // boş: kayıtlardan bulunur
  $("step-times").value = state.current.StepTimes.get(r.Step) ?? "";
  $("step-pace").disabled = r.Waiting; // beklemeye tempo uygulanmaz; önceden yazılmış değer saklanır
  $("step-pace").value = state.current.StepPace.has(r.Step) ? fmtNum(state.current.StepPace.get(r.Step)) : "";
}

/** Hedef hataya inmek için gereken yaklaşık gözlem sayısı: t değeri serbestlik derecesine göre yinelemeli güncellenir. */

/** Makine adımları: tempo uygulanmadığı (ve tolerans eklenmediyse o da) sonucun altında yazar. */
/** v1.13.4 (H2-3): kaynak ölçeğin (50–150; Niebel ve Freivalds 2009, s. 362) dışındaki tempolar için uyarı satırları. */
function paceLines(study) {
  const w = paceWarnings(study), out = [];
  if (w.General !== null) out.push(t("w.pace.scale", { v: fmtNum(w.General) }));
  if (w.OverMax) out.push(t("w.pace.max", { v: fmtNum(w.General), x: fmtNum(Math.round(w.General) / 100) }));
  if (w.Steps.length) out.push(t("w.pace.steps", { list: w.Steps.map((x) => `${x.Step} %${fmtNum(x.Pace)}`).join(", ") }));
  if (w.Records) out.push(t("w.pace.records", { n: w.Records }));
  return out;
}
/** v1.13.4 (H2-2): yeterlilik ortalamanın güven aralığıdır; baz tekrar eden süreyse bu ekranda söylenir. */
const sufficiencyText = (r, settings) => (settings.RepeatedLow && r.Sufficiency !== "Hesaplanamıyor" ? t("suff.ofMean", { s: result(r.Sufficiency) }) : result(r.Sufficiency));
function machineNotes(study, rows, pending) {
  const plain = rows.filter((r) => r.Machine && r.Count > 0 && !study.StepPace.has(r.Step) && !r.Rated).map((r) => r.Step);
  return [...(plain.length && study.Settings.Pace !== 100 ? [t("w.machine.note", { steps: plain.join(", ") })] : []),
    ...(!pending && study.Settings.Allowance > 0 && rows.some((r) => r.Machine && r.Count > 0) && !machineRate(study.Settings) ? [t("w.machine.noAllowance")] : []),
    ...(!pending && machineRate(study.Settings) && rows.some((r) => r.Machine && r.Count > 0) ? [t("w.machine.withRate", { m: fmtNum(machineRate(study.Settings)) })] : [])];
}
/** Sonucun neyi kapsadığı: kaç video, kaç operatör. Tek operatörde ekip standardı için ne yapılacağı da yazar. */
function scopeNotes(study) {
  const { Videos: v, Operators: o } = measureScope(study);
  return [t(o ? "w.scope" : "w.scope.noName", { v, o }), ...(o < 2 ? [t("w.scope.more")] : [])];
}

/** Analizin özeti: çevrim başına standart süre, saatlik kapasite, yeterlilik ve sınıf dağılımı. */
const SHOWN_STEPS = 3; // bilgi satırlarında en çok bu kadar adım adıyla yazılır
/** Sonucun üstündeki bilgi satırları. Tek çevrimde birden çok kez ölçülen iş: kaç kez sayıldığı ve "Çevrimde kaç kez" kutusu (30 Aralık 2026: örnek için
 * üç kez ölçen kişi süreyi üç kat görüyordu, neden yalnız yardım metninde yazıyordu). Her çevrimde görülmeyen adımlar: her biri için uygulanan hesap ve "Kaç çevrimde bir?" kutusu. Önce az görülenler ve elle yazılanlar, sonra kaydı eksik olanlar (en çok üçer). */
function renderSeen(rows) {
  const box = $("seen-box"), single = rows.filter((r) => r.OneCycle), missing = rows.filter((r) => r.SeenAs === "assumed"), rare = [...rows.filter((r) => ["split", "two", "one", "cut"].includes(r.SeenAs)), ...rows.filter((r) => r.SeenAs === "manual")];
  const focused = document.activeElement?.closest("#seen-box") ? document.activeElement.dataset.step : null;
  const line = (r, times) => {
    const p = document.createElement("p"), label = document.createElement("label"), input = Object.assign(document.createElement("input"), { type: "text", size: 5, maxLength: 6, inputMode: "numeric", autocomplete: "off" });
    const ask = times ? t("field.stepTimes") + "?" : t("seen.every");
    p.append(`${r.Step}: ${(times ? timesText : seenText)(r, getLang())}. `);
    if (times ? !r.TimesSet : r.SeenAs !== "manual") p.append(Object.assign(document.createElement("span"), { className: "no-print", textContent: t(times ? "times.write" : "seen.write") + " " }));
    input.value = (times ? state.current.StepTimes : state.current.Frequency).get(r.Step) ?? "";
    input.dataset.step = r.Step + (times ? " ×" : "");
    input.setAttribute("aria-label", `${ask} ${r.Step}`);
    input.addEventListener("change", () => guard(() => (times ? saveTimes : saveEvery)(r.Step, input)));
    label.className = "no-print"; // kâğıtta boş kutunun anlamı yok
    label.append(ask + " ", input);
    p.append(label);
    return p;
  };
  const lines = [single, rare, missing].flatMap((list) => [...list.slice(0, SHOWN_STEPS).map((r) => line(r, list === single)),
    ...(list.length > SHOWN_STEPS ? [[list === single ? "times.moreWhere" : "seen.moreWhere", "no-print"], ["seen.more", "print-only"]].map(([key, className]) => Object.assign(document.createElement("p"), { textContent: t(key, { n: list.length - SHOWN_STEPS }), className })) : [])]);
  box.replaceChildren(...lines);
  box.hidden = !lines.length;
  if (focused !== null) [...box.querySelectorAll("input")].find((x) => x.dataset.step === focused)?.focus();
}
/** "Kaç çevrimde bir?" kutusundan sıklık; boş bırakılırsa kayıtlardan bulunur. */
async function saveEvery(step, input) {
  const s = state.current, old = s.Frequency.get(step) ?? null;
  let every = null;
  try { every = input.value.trim() === "" ? null : parsePositiveInt(input.value, t("name.frequency")); } catch (error) { input.value = old ?? ""; throw error; }
  if (every === old) return;
  if (!(await allowChange("settings"))) { refreshAnalysis(); return; }
  if (every === null) s.Frequency.delete(step); else s.Frequency.set(step, every);
  await save();
  if (state.selectedResult === step) $("every").value = every ?? "";
  refreshAnalysis();
}
/** Sonucun üstündeki "Çevrimde kaç kez?" kutusu; boş bırakılırsa kayıtlardan sayılır. */
async function saveTimes(step, input) {
  const s = state.current, old = s.StepTimes.get(step) ?? null;
  let times = null;
  try {
    times = input.value.trim() === "" ? null : parsePositiveInt(input.value, t("name.stepTimes"));
    if (times !== null && times > STEP_TIMES_MAX) throw new Error(t("msg.stepTimesInvalid"));
  } catch (error) { input.value = old ?? ""; throw error; }
  if (times === old) return;
  if (!(await allowChange("settings"))) { refreshAnalysis(); return; }
  if (times === null) s.StepTimes.delete(step); else s.StepTimes.set(step, times);
  await save();
  if (state.selectedResult === step) $("step-times").value = times ?? "";
  refreshAnalysis();
}
/** "40 sn: 30 iş, 10 bekleme"; bekleme adımı yoksa boş. */
function splitNote(rows) {
  const s = splitTotal(rows);
  return s ? t("summary.split", { total: fmt3(totalStandard(rows).Total), work: fmt3(s.Work), wait: fmt3(s.Waiting) }) : "";
}
/** Hesap adımları: analyzeSteps'in kendi ara değerleri, burada hesap yapılmaz. */
function renderCalc(study, rows) {
  $("calc").tHead.rows[0].replaceChildren(...t("calc.head").split("|").map((h) => Object.assign(document.createElement("th"), { textContent: h })));
  const blank = txt("");
  const split = splitTotal(rows), sums = [["calc.total", totalStandard(rows).Total], ...(totalStandard(rows).Overrun > 0 ? [["calc.overrun", totalStandard(rows).Overrun]] : []), ...(split ? [["calc.work", split.Work], ["calc.wait", split.Waiting]] : [])];
  renderTable("calc", rows.length ? [...rows, ...sums] : [], (r) => (Array.isArray(r)
    ? [txt(t(r[0])), blank, blank, blank, blank, blank, blank, blank, num(fmt3(r[1])), blank]
    : [txt(r.Step), num(fmt3(r.Base)), num(fmtNum(Math.round(r.Pace * 100) / 100)), num(fmt3(r.Normal)), txt(t(r.Waiting ? "calc.waiting" : r.Machine ? "calc.machine" : "calc.human", { p: fmtNum(r.Rate) })), num(fmt3(r.Standard)),
      num(fmtNum(r.Times)), num(everyText({ ...r, Times: 1 }, getLang())), num(fmt3(r.Contribution)), txt(calcNote(r, getLang()))]));
  $("calc-note").textContent = [t("calc.method." + allowanceMethod(study.Settings)), ...machineNotes(study, rows, standardPending(study)).map((x) => x + ".")].join(" ");
}
/** Çevrimdeki tekrarı kesin olmayan adımlar ve hangi çevrim olduğu; yoksa boş. Adım tablosunun altında ve Özet'te toplam sürenin kartında. */
function timesNote(rows) {
  const steps = unsureSteps(rows, t("times.cycle"));
  return steps ? t("times.unsure", { steps }) : "";
}

function renderSummary(study, rows) {
  const box = $("summary");
  box.replaceChildren();
  if (rows.length === 0) return;
  const card = (label, value, detail = []) => {
    const el = document.createElement("div");
    el.className = "sum-card";
    const l = document.createElement("span"); l.className = "sum-label"; l.textContent = label;
    const v = document.createElement("strong"); v.textContent = value;
    el.append(l, v);
    for (const d of detail) { const p = document.createElement("small"); p.textContent = d; el.append(p); }
    box.append(el);
  };
  const { Total: total, Incomplete: missing, Concurrent: inner, Overrun: over } = totalStandard(rows);
  const parts = study.AllowanceParts ?? {};
  const unitS = getLang() === "tr" ? "sn" : "s";
  const alText = pct(study.Settings.Allowance, 1).replace(/^[+]/, "");
  const basis = t("summary.basis", { pace: pct(study.Settings.Pace).replace(/^[+]/, ""), al: alText }) +
    (Object.keys(parts).length ? " (" + ALLOWANCE_PARTS.filter((k) => parts[k] !== undefined).map((k) => `${t("al." + k).replace(/ ?%$/, "")} ${fmtNum(parts[k])}`).join(" + ") + ")" : "");
  // v2.3: kullanılan pay formülü ve eşzamanlı (iç iş) süre ayrı satırda
  const formula = t("formula." + allowanceMethod(study.Settings), { al: alText });
  // v1.12: tempo ve tolerans onaylanmadan sayı "standart süre" diye gösterilmez; kapasite ve takt da hesaplanmaz.
  const pending = standardPending(study);
  card(t(!pending ? "summary.total" : plainAverage(study) ? "w.summary.average" : "w.summary.provisional"), total !== null ? `${fmt3(total)} ${unitS}` : "—", [...(splitNote(rows) ? [splitNote(rows)] : []), ...(missing ? [t("summary.incomplete")] : []), ...(timesNote(rows) ? [timesNote(rows)] : []), ...(pending ? [...(allowanceMissing(study) ? [] : [t("w.summary.pending")]), ...(plainAverage(study) ? [] : [basis])] : [...(studyCycleSpread(study).Count < recommendedCycles(study).Floor || rows.some((r) => !r.Concurrent && r.Count > 0 && r.Sufficiency !== "Yeterli") ? [t("w.summary.few")] : []), basis, formula]),
    ...(inner !== null ? [t("summary.concurrent", { s: `${fmt3(inner)} ${unitS}` })] : []), ...(over > 0 ? [t("summary.overrun", { s: `${fmt3(over)} ${unitS}`, steps: rows.filter((r) => r.Overrun > 0).map((r) => r.Step).join(", ") })] : [])]);
  if (!pending) card(t("summary.rate"), total > 0 ? t("summary.rateUnit", { n: (3600 / total).toLocaleString(locale(), { maximumFractionDigits: 0 }) }) : "—");
  // v1.13.4 (H1-1): takt doluluğu ve gereken operatör yalnız operatörün işiyle; makine adımı taktla ayrı karşılaştırılır (Rother ve Harris 2001).
  const tc = taktCheck(study, rows);
  if (study.Takt && total > 0 && !pending && tc.Operator !== null) {
    const load = tc.Load;
    card(t("summary.takt"), t(load <= 100 ? "summary.taktOk" : "summary.taktOver", { p: pct(load, 0).replace(/^[+]/, ""), over: pct(load - 100, 0).replace(/^[+]/, "") }),
      [t(tc.Machines.length ? "summary.taktDetailOp" : "summary.taktDetail", { std: fmt3(tc.Operator), takt: fmt3(study.Takt) }),
        t("summary.operators", { n: tc.Operators.toLocaleString(locale(), { maximumFractionDigits: 2 }) }),
        ...tc.Machines.map((m) => t(tc.MachineOver.includes(m.Step) ? "summary.machineOver" : "summary.machineOk", { step: m.Step, s: fmt3(m.Seconds) }))]);
  }
  const settings = study.Settings;
  const bad = rows.filter((r) => r.Sufficiency === "Yetersiz");
  const na = rows.filter((r) => r.Sufficiency === "Hesaplanamıyor" && r.Count > 0);
  const needLine = (r) => t("summary.needDetail", { step: r.Step, c: r.Count, n: requiredObservations(r, settings) });
  const details = bad.slice(0, SHOWN_STEPS).map(needLine), moreBad = bad.slice(SHOWN_STEPS);
  if (moreBad.length) details.push(t("seen.more", { n: moreBad.length }));
  if (na.length) details.push(t("summary.na", { k: na.length }));
  // İlk satırlar yetersiz adımlarındır (aşağıda düğmeye çevrilir); kapsam ve tablo satırları onların ardından gelir.
  const rec = recommendedCycles(study), measured = studyCycleSpread(study).Count;
  if (rec.Table > measured) details.push(t("w.table.detail", { n: rec.Table, c: measured }));
  details.push(...scopeNotes(study));
  if (settings.RepeatedLow) details.push(t("w.suff.repeated"));
  details.push(...paceLines(study));
  if (allowanceHigh(settings)) details.push(t("w.al.high", { v: fmtNum(settings.Allowance) }));
  // Hesaplanamayan adım varken "Tüm adımlar yeterli" denmez.
  card(t("summary.sufficiency"), bad.length ? t("summary.need", { k: bad.length }) : na.length ? t("summary.undecided") : t("summary.allOk"), details);
  // Yetersiz adım satırları tıklanabilir: gözlemler, hedef sayı ve videoda o ana gitme (stepDetail)
  if (bad.length) {
    const smalls = box.lastElementChild.querySelectorAll("small");
    const link = (text, className, run) => { const b = Object.assign(document.createElement("button"), { type: "button", className, textContent: text + " ›" }); b.addEventListener("click", run); return b; };
    const needLink = (r) => link(needLine(r), "link need-step", () => stepDetail(r, requiredObservations(r, settings)));
    bad.slice(0, SHOWN_STEPS).forEach((r, i) => smalls[i].replaceWith(needLink(r)));
    if (moreBad.length) {
      const all = link(smalls[SHOWN_STEPS].textContent, "link need-more", () => { const rest = moreBad.map(needLink); all.replaceWith(...rest); rest[0].focus(); });
      smalls[SHOWN_STEPS].replaceWith(all);
    }
  }
  const spread = studyCycleSpread(study);
  if (spread.Rows.length > 1)
    card(t("summary.cycles"), t("summary.cyclesValue", { n: spread.Count, cv: pct(spread.Variation, 1).replace(/^[+]/, "") }),
      [...spread.Rows.filter((c) => c.Outlier).map((c) => t("summary.outlier", { c: c.Cycle, d: pct(c.DiffPercent) })),
        ...spread.Rows.filter((c) => c.Incomplete).map((c) => t("summary.cycleIncomplete", { c: c.Cycle }))]);
  const byVideo = videoSpread(study).filter((x) => x.Cycles);
  if (byVideo.length > 1) {
    const means = byVideo.map((x) => x.Mean), low = Math.min(...means);
    card(t("summary.videos"), t("summary.videosValue", { d: Math.round(((Math.max(...means) - low) / low) * 100) }),
      byVideo.map((x) => t("summary.videosRow", { who: t("w.clip.short", { n: x.Clip + 1 }) + (x.Operator ? " · " + x.Operator : ""), s: `${fmt3(x.Mean)} ${unitS}`, n: x.Cycles })));
  }
  const outs = outliers(study).reduce((sum, g) => sum + g.Rows.length, 0);
  if (outs) card(t("summary.outliersLabel"), t("summary.outliers", { n: outs }), [t("summary.outliersDetail")]);
  // Kayıp NVA payındadır, hatanın ve güvenilmez kaydın süresi hiç sayılmaz; hepsi kartın altında ayrıca yazılır (C19).
  const { ByClass: byClass, AllMs: all, ConcurrentMs: innerMs } = classShares(study);
  const shown = Object.entries(byClass).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const rounded = roundShares(shown.map(([, v]) => (v / all) * 100));
  const marks = [["summary.loss", lossTime(study)], ["summary.unreliable", unreliableTime(study)], ["summary.error", errorTime(study)]].filter(([, x]) => x.Ms > 0)
    .map(([key, x]) => t(key, { s: sec(x.Ms / 1000), steps: x.Steps.join(", ") }));
  // v1.13.4 (H5-3): eşzamanlı adımın ev sahibinin içine düşen süresi bir kez sayılır; ne kadar olduğu ayrıca yazılır.
  if (innerMs > 0) marks.push(t("summary.concurrentShare", { s: sec(innerMs / 1000) }));
  // Hiç sınıf verilmediyse "sınıfsız %100" bir şey söylemez.
  const classed = byClass.VA + byClass.SVA + byClass.NVA > 0;
  if (all > 0 && (classed || marks.length)) card(t("summary.classes"), shown.map(([k], i) => `${k || t("summary.noClass")} ${pct(rounded[i]).replace(/^[+]/, "")}`).join(" · "), marks);
  else if (all === 0 && marks.length) card(t("summary.classes"), t("summary.allError"), marks);
}

/** Grafikler: adım katkıları (süreç sırası, sınıf rengi) ve çevrim süreleri. Tablolar aynı verinin metin görünümüdür. */
function renderCharts(study, rows, spread) {
  const box = $("charts");
  box.replaceChildren();
  // Grafik genişliği kutuya göre: telefonda yazılar küçülmesin.
  const width = Math.max(300, Math.min(640, (box.clientWidth || window.innerWidth) - 30));
  const unit = getLang() === "tr" ? "sn" : "s";
  const cls = new Map(study.Steps.map((x) => [x.Name, x.Classification]));
  const stepData = rows.filter((r) => r.Contribution !== null && !r.Concurrent).map((r) => ({ label: r.Step, value: r.Contribution, cls: cls.get(r.Step) ?? classOf(study, r.Step), text: fmt3(r.Contribution) + " " + unit }));
  if (stepData.length) box.append(figure(t(standardPending(study) ? "w.chart.steps" : "chart.steps"), stepChart(stepData, { width, classLabel: (c) => c || t("summary.noClass") })));
  if (spread.Rows.length > 1)
    box.append(figure(t("chart.cycles"), cycleChart(spread.Rows.map((c) => ({ label: String(c.Cycle), value: c.Elapsed, outlier: c.Outlier, incomplete: c.Incomplete, text: fmt3(c.Elapsed) + " " + unit + (c.Incomplete ? " · " + t("cycles.incomplete") : "") })),
      { width, mean: spread.Mean, meanLabel: t("chart.mean", { v: fmt3(spread.Mean) + " " + unit }), axis: t("th.c.cycle"),
        format: (v) => v.toLocaleString(locale(), { maximumFractionDigits: v < 10 ? 1 : 0 }) })));
}
function classOf(study, step) {
  const counts = new Map();
  for (const o of study.Observations) if (o.Step === step && o.Classification) counts.set(o.Classification, (counts.get(o.Classification) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}
function figure(title, svg) {
  const f = document.createElement("figure");
  f.className = "chart";
  const c = document.createElement("figcaption");
  c.textContent = title;
  f.append(c, svg);
  return f;
}

// ------------------------------------------------------------ etüt bilgileri

function renderInfoFields(boxId, info = {}) {
  const box = $(boxId);
  box.replaceChildren();
  for (const k of INFO_FIELDS) {
    const label = document.createElement("label");
    label.className = "field" + (k === "Note" ? " grow" : "");
    const span = document.createElement("span");
    span.textContent = t("info." + k);
    const input = document.createElement("input");
    input.type = k === "Date" ? "date" : "text";
    input.id = `${boxId}-${k}`;
    input.autocomplete = "off";
    input.maxLength = 200;
    input.value = info[k] ?? "";
    if (boxId === "info-fields") input.addEventListener("change", () => guard(saveInfo));
    label.append(span, input);
    box.append(label);
  }
}
const readInfo = (boxId) => cleanInfo(Object.fromEntries(INFO_FIELDS.map((k) => [k, $(`${boxId}-${k}`)?.value ?? ""])));
async function saveInfo() {
  if (!state.current) return;
  state.current.Info = readInfo("info-fields");
  await save();
}

// ------------------------------------------------------------ v1.9: etüt durumu ve onay

function loadStatus() {
  const s = state.current;
  if (!s) return;
  approvalError(null);
  $("study-status").querySelector("[value=reapprove]").hidden = s.Status !== "reapprove";
  $("study-status").value = s.Status || "";
  $("prior-approval").textContent = [priorText(s), s.Status === "reapprove" ? t("prior.again") : ""].filter(Boolean).join(". ");
  $("prior-approval").hidden = !s.PriorApproval;
  $("prior-approval").classList.toggle("warn", s.Status === "reapprove");
  $("approved-by").value = s.ApprovedBy || "";
  $("approved-at").value = s.ApprovedAt ? s.ApprovedAt.slice(0, 10) : "";
  const approved = s.Status === "approved";
  showApprovalFields(approved);
  $("approved-note").hidden = !approved;
  if (approved) $("approved-note").textContent = t("approved.note", { detail: statusLabel(s) });
}
/**
 * C12: onaylı etütte standart süreyi etkileyen değişiklikten önce bir kez sorulur. Onaylanırsa onay kaldırılır
 * (durum Taslak, onaylayan ve tarih boşalır, etüt notuna kayıt düşer) ve true döner; vazgeçilirse false döner ve
 * çağıran hiçbir şeyi değiştirmez. Etüt onaylı değilse sormadan true döner. Windows: MainWindow.AllowChange.
 */
async function allowChange(reason) {
  const s = state.current;
  if (!s || s.Status !== "approved") return true;
  const why = t("unapprove.reason." + reason);
  const choice = await openDialog(t("unapprove.ask", { detail: statusLabel(s), reason: why }),
    { title: t("title.unapprove"), yes: t("unapprove.yes"), no: t("dialog.cancel"), focus: "no" });
  if (choice !== "yes" || state.current !== s || s.Status !== "approved") return false;
  revokeApproval(s, t("unapprove.entry", { date: fmtDay(today()), by: s.ApprovedBy || "—", reason: why }));
  loadStatus();
  renderInfoFields("info-fields", s.Info);
  say("unapprove.done");
  return true;
}
const showApprovalFields = (show) => { for (const el of document.querySelectorAll(".approval")) el.hidden = !show; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
/** Onaylayan alanı hatası: alan işaretlenir (aria-invalid) ve iletisi alanın altında yazılır; null temizler. */
function approvalError(key) {
  const input = $("approved-by");
  setStatusText("approved-by-error", key ? t(key) : "");
  input.classList.toggle("invalid", !!key);
  if (key) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
}
/**
 * C11: "Onaylandı" için Onaylayan adı zorunlu; ad yazılana kadar durum kaydedilmez (alan işaretlenir).
 * Yetersiz ya da hesaplanamayan adım varsa onaydan önce bu adımlar adıyla sorulur; kullanıcı onaylarsa kaydedilir.
 */
async function saveStatus() {
  const s = state.current;
  if (!s) return;
  const status = $("study-status").value;
  if (status === "approved") {
    const by = approverName($("approved-by").value);
    if (!$("approved-at").value) $("approved-at").value = s.ApprovedAt ? s.ApprovedAt.slice(0, 10) : today();
    if (!by) {
      showApprovalFields(true);
      if (s.Status === "approved") { $("approved-by").value = s.ApprovedBy; approvalError("approval.nameKept"); }
      else { approvalError("approval.needName"); if (document.activeElement !== $("approved-at")) $("approved-by").focus(); }
      return;
    }
    if (s.Status !== "approved") {
      const issues = approvalIssues(s);
      const pending = standardPending(s);
      if (issues.length || pending) {
        const list = (pending ? "• " + t("w.approval.pending") + (issues.length ? "\n" : "") : "") + issues.map((x) => "• " + (x.Kind === "insufficient"
          ? t("approval.insufficient", { step: x.Step, c: x.Count, n: x.Required })
          : t("approval.na", { step: x.Step, c: x.Count }))).join("\n");
        const choice = await openDialog(t("approval.confirm") + "\n\n" + list, { title: t("title.approve"), yes: t("approval.yes"), no: t("dialog.cancel"), focus: "no" });
        if (choice !== "yes") { loadStatus(); return; }
      }
    }
    s.Status = "approved";
    s.ApprovedBy = by;
    s.ApprovedAt = $("approved-at").value;
  } else { s.Status = status; s.ApprovedBy = ""; s.ApprovedAt = ""; }
  loadStatus();
  await save();
  await reloadStudies();
}
$("approved-by").addEventListener("input", () => { if ($("approved-by").value.trim()) approvalError(null); });
for (const id of ["study-status", "approved-by", "approved-at"]) on(id, saveStatus, "change");

// ------------------------------------------------------------ v1.9: Çıktı al menüsü

for (const b of document.querySelectorAll("#output-menu .menu-list button")) b.addEventListener("click", () => { $("output-menu").open = false; });
document.addEventListener("click", (e) => { if (!$("output-menu").contains(e.target)) $("output-menu").open = false; });
$("output-menu").addEventListener("keydown", (e) => { if (e.key === "Escape") { $("output-menu").open = false; $("output-menu").querySelector("summary").focus(); } });

// ------------------------------------------------------------ v1.9: ilk kullanım turu

const TOUR_KEY = "vze-tour-seen";
let tourStep = 0;
function showTourStep() {
  const n = 5, i = tourStep;
  $("tour-count").textContent = t("tour.count", { i: i + 1, n });
  $("tour-title").textContent = t(`tour.${i + 1}.title`);
  $("tour-text").textContent = t(`tour.${i + 1}.text`);
  $("tour-back").disabled = i === 0;
  $("tour-next").textContent = t(i === n - 1 ? "tour.finish" : "tour.next");
  for (let k = 0; k < TABS; k++) $(`tab-${k}`).classList.toggle("tour-focus", k === i);
}
function openTour() {
  tourStep = 0;
  showTourStep();
  dialogOpen = true;
  $("tour").showModal();
}
$("tour").addEventListener("close", () => {
  dialogOpen = false;
  for (let k = 0; k < TABS; k++) $(`tab-${k}`).classList.remove("tour-focus");
  try { localStorage.setItem(TOUR_KEY, "1"); } catch { /* gizli pencere */ }
});
$("tour-back").addEventListener("click", () => { tourStep = Math.max(0, tourStep - 1); showTourStep(); });
$("tour-next").addEventListener("click", () => { if (tourStep >= 4) $("tour").close(); else { tourStep++; showTourStep(); } });
$("tour-open").addEventListener("click", openTour);
const tourSeen = () => { try { return localStorage.getItem(TOUR_KEY) === "1" || new URL(location.href).searchParams.has("notour"); } catch { return true; } };

// ------------------------------------------------------------ önce / sonra

on("compare", async () => {
  if (state.studies.length < 2) throw new Error(t("msg.compareNeedTwo"));
  const before = selectedStudy() ?? state.studies[0];
  const fill = (id, selected) => {
    $(id).replaceChildren(...state.studies.map((s) => Object.assign(document.createElement("option"), { value: s.Id, textContent: `${s.Code} · ${s.Name} · ${fmtDate(s.Updated)}`, selected: s.Id === selected })));
  };
  fill("compare-before", before.Id);
  fill("compare-after", state.studies.find((s) => s.Id !== before.Id).Id);
  renderComparison();
  dialogOpen = true;
  $("compare-dialog").showModal();
  $("compare-dialog").addEventListener("close", () => { dialogOpen = false; }, { once: true });
});
$("compare-before").addEventListener("change", () => guard(renderComparison));
$("compare-after").addEventListener("change", () => guard(renderComparison));

function renderComparison() {
  const a = state.studies.find((s) => s.Id === $("compare-before").value), b = state.studies.find((s) => s.Id === $("compare-after").value);
  if (!a || !b) return;
  const c = compareStudies(a, b);
  const unit = getLang() === "tr" ? "sn" : "s";
  renderTable("compare-table", c.Rows, (r) => [txt(r.Step), num(fmt3(r.Before)), num(fmt3(r.After)), num(r.Diff === null ? "" : (r.Diff > 0 ? "+" : "") + fmt3(r.Diff)), num(pct(r.DiffPercent, 1))], { empty: t("analysis.empty") });
  const rate = (x) => (x ? (3600 / x).toLocaleString(locale(), { maximumFractionDigits: 0 }) : "—");
  // Ortak adım yoksa iki toplamın farkı anlamsızdır: yüzde başlığı yerine uyarı.
  $("compare-summary").textContent = !c.Common ? t("compare.noCommon")
    : c.Before !== null && c.After !== null
    ? t("compare.result", { before: fmt3(c.Before) + " " + unit, after: fmt3(c.After) + " " + unit, d: pct(c.DiffPercent, 1), rb: rate(c.Before), ra: rate(c.After) })
    : t("compare.incomplete");
  const waiting = [a, b].filter((x) => standardPending(x)).map((x) => x.Code);
  $("compare-pending").hidden = !waiting.length;
  $("compare-pending").textContent = waiting.length ? t("w.compare.pending", { codes: waiting.join(", ") }) : "";
  fillCompareSteps(a, b);
}

// ------------------------------------------------------------ iki gözlemci (ölçüm tutarlılığı)

on("observer", async () => {
  if ($("compare-dialog").open) { $("compare-dialog").close(); await new Promise((r) => setTimeout(r)); } // "close" olayı dialogOpen'ı sıfırlasın
  dialogOpen = true;
  fillObserver();
  $("observer-dialog").showModal();
  $("observer-dialog").addEventListener("close", () => { dialogOpen = false; }, { once: true });
});
function fillObserver(prefA = null, prefB = null) {
  const list = state.studies.filter((s) => !s.StudyType);
  const a = prefA ?? (selectedStudy() && !selectedStudy().StudyType ? selectedStudy().Id : list[0]?.Id);
  const sameVideo = (x) => list.find((s) => s.Id !== a && (s.ExpectedVideoName || videoLabel(s)) === (x?.ExpectedVideoName || videoLabel(x)));
  const b = prefB ?? (sameVideo(list.find((s) => s.Id === a)) ?? list.find((s) => s.Id !== a))?.Id;
  const fill = (id, selected) => $(id).replaceChildren(...list.map((s) => Object.assign(document.createElement("option"), { value: s.Id, textContent: `${s.Code} · ${s.Name}${s.Info?.Observer ? " · " + s.Info.Observer : ""}`, selected: s.Id === selected })));
  fill("observer-a", a); fill("observer-b", b);
  renderObserver();
}
for (const id of ["observer-a", "observer-b", "observer-tol"]) $(id).addEventListener("change", () => guard(renderObserver));
function renderObserver() {
  const a = state.studies.find((s) => s.Id === $("observer-a").value), b = state.studies.find((s) => s.Id === $("observer-b").value);
  const tol = Number($("observer-tol").value);
  if (!a || !b || a.Id === b.Id) {
    $("observer-summary").textContent = t("obs.needTwo");
    renderTable("observer-table", [], () => [], { empty: t("obs.needTwo") }); $("observer-defs").replaceChildren();
    return;
  }
  const c = observerAgreement(a, b, { tolMs: Number.isFinite(tol) && tol > 0 ? Math.round(tol * 1000) : 500 });
  const s3 = (v) => (v === null ? "—" : fmt3(v));
  const sgn = (v) => (v === null ? "" : (v > 0 ? "+" : "") + fmt3(v));
  renderTable("observer-table", c.Rows, (r) => [txt(r.Step), num(s3(r.MeanA)), num(s3(r.MeanB)), num(pct(r.DiffPercent, 1)), num(s3(r.StartDiff)), num(s3(r.EndDiff)),
    num(`${r.Pairs} / ${Math.max(r.CountA, r.CountB)}`), txt(r.Status === "ok" ? "✓ " + t("obs.ok") : "⚠ " + r.Reasons.map((x) => t("obs.reason." + x)).join(", "))], { empty: t("analysis.empty") });
  const head = [c.SameVideo ? "" : t("obs.otherVideo"), t("obs.summary", { k: c.Rows.length - c.Checked, n: c.Rows.length, m: s3(c.MeanBoundary), tol: fmt3(c.TolMs / 1000), pct: c.TolPct })].filter(Boolean);
  $("observer-summary").textContent = head.join(" ");
  const def = (txt_) => (txt_ === null ? t("obs.noStep") : txt_ ? `“${txt_}”` : t("obs.undefined"));
  $("observer-defs").replaceChildren(...c.Rows.filter((r) => r.Status === "check").map((r) => {
    const li = document.createElement("li"), d = r.Definition;
    const start = d.Prev === null ? t("obs.cycleStart") : t("obs.prevEnd", { prev: d.Prev });
    const lines = r.Pairs === 0 ? [t("obs.noPair", { step: r.Step })] : [
      t("obs.line", { step: r.Step, s: sgn(r.StartSigned), e: sgn(r.EndSigned) }),
      t("obs.startDef", { start }) + " " + (d.Prev === null ? "" : t("obs.ab", { a: def(d.StartA), b: def(d.StartB) })),
      t("obs.endDef") + " " + t("obs.ab", { a: def(d.EndA), b: def(d.EndB) }),
      d.Same ? (d.EndA ? t("obs.sameDef") : t("obs.writeDef")) : t("obs.diffDef")
    ];
    const b = document.createElement("b"); b.textContent = lines[0];
    li.append(b, ...lines.slice(1).map((x) => { const sp = document.createElement("span"); sp.textContent = x; return sp; }));
    return li;
  }));
  if (!c.Checked) { const li = document.createElement("li"); li.textContent = t("obs.allOk"); $("observer-defs").append(li); }
}
/** Demo: aynı videonun ikinci gözlemci ölçümü. B, ilk adımı 0,7 sn sonra bitiriyor (etiketleme demosunda
 *  "eller paketten çekilince"; A "etiket ele alınınca" diyor, iki tanım farklı). Diğer sınırlarda ±0,05 sn el titremesi. Etüt kodu DEMO-01-B; varsa yeniden oluşturulmaz. */
on("observer-demo", async () => {
  const demo = DEMOS[getLang()];
  let a = state.studies.find((s) => s.Code === demo.code && s.ExpectedVideoName === demo.videoName);
  if (!a) {
    const response = await fetch(demo.package);
    if (!response.ok) throw new Error(t("msg.demoFailed"));
    a = importPackage(new Uint8Array(await response.arrayBuffer()));
    await store.save(a);
  }
  let b = state.studies.find((s) => s.Code === demo.code + "-B" && s.ExpectedVideoName === demo.videoName);
  if (!b) {
    b = fromRecord(toRecord(a));
    const first = deriveSteps(a)[0]?.Name;
    const jitter = [0, 50, -50, 0, 50, -50, 0];
    b.Id = crypto.randomUUID(); b.Code = demo.code + "-B"; b.Name = a.Name + " · " + t("obs.demoName");
    b.Info = { ...(a.Info ?? {}), Observer: t("obs.b") };
    b.Steps = cleanSteps(deriveSteps(a).map((st) => (st.Name === first ? { ...st, Note: t("obs.demoNote") } : st)));
    b.Observations = a.Observations.map((o, i) => {
      const late = o.Step === first ? 700 : 0, startLate = deriveSteps(a)[1]?.Name === o.Step ? 700 : 0;
      return { ...o, StartMs: Math.max(0, o.StartMs + startLate + (startLate ? 0 : jitter[i % 7])), EndMs: o.EndMs + late + (late ? 0 : jitter[(i + 3) % 7]) };
    }).map((o) => (o.EndMs > o.StartMs ? o : { ...o, EndMs: o.StartMs + 100 }));
    b.Updated = new Date().toISOString();
    await store.save(b);
  }
  await reloadStudies();
  fillObserver(a.Id, b.Id);
});

on("apply-step", async () => {
  if (!state.current || state.selectedResult === null) return;
  const step = state.selectedResult;
  const every = $("every").value.trim() === "" ? null : parsePositiveInt($("every").value, t("name.frequency"));
  const paceText = $("step-pace").value.trim();
  let pace = null;
  if (paceText !== "") {
    pace = parseNumber(paceText, t("name.stepPace"), getLang());
    if (!paceValid(pace)) throw new Error(t("msg.stepPaceInvalid"));
  }
  const timesText = $("step-times").value.trim(), times = timesText === "" ? null : /^\d+$/.test(timesText) ? Number(timesText) : 0;
  if (times !== null && (times < 1 || times > STEP_TIMES_MAX)) throw new Error(t("msg.stepTimesInvalid"));
  const s = state.current;
  if (((s.Frequency.get(step) ?? null) !== every || (s.StepPace.get(step) ?? null) !== pace || (s.StepTimes.get(step) ?? null) !== times) && !(await allowChange("settings"))) { refreshAnalysis(); return; }
  if (every === null) s.Frequency.delete(step); else s.Frequency.set(step, every);
  if (pace === null) s.StepPace.delete(step); else s.StepPace.set(step, pace);
  if (times === null) s.StepTimes.delete(step); else s.StepTimes.set(step, times);
  await save();
  refreshAnalysis();
});

on("t-table", async () => {
  if (!state.current) return;
  const c = state.current.Settings.Confidence;
  const dfs = [...Array.from({ length: 30 }, (_, i) => i + 1), 40, 60, 120];
  const lines = dfs.map((df) => `${String(df).padStart(4)}    ${studentInv(df, (1 + c / 100) / 2).toLocaleString(locale(), { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`);
  await showDialog(t("tTable.formula"), { pre: t("tTable.header") + "\n" + lines.join("\n"), title: t("tTable.title", { c: fmtNum(c) }) });
});

on("go-measure", () => selectTab(TAB.measure));
on("print", async () => {
  if (!state.current) return;
  await applySettings();
  await saveInfo();
  document.body.classList.remove("print-story");
  window.print();
});
/** Yalnız adım kartları (görsel iş talimatı) yazdırılır. */
on("print-story", async () => {
  if (!state.current) return;
  await applySettings();
  await loadStory();
  document.body.classList.add("print-story");
  window.print();
});
window.addEventListener("afterprint", () => document.body.classList.remove("print-story"));
/** Yazdırma başlığı: etüt bilgileri ve analizin dayandığı ayarlar (Ctrl+P ile de dolar). */
function fillPrintHead() {
  const s = state.current;
  if (!s) return;
  const set = s.Settings, parts = s.AllowanceParts ?? {};
  const head = $("print-head");
  head.replaceChildren();
  const line = (text, strong = false) => { const p = document.createElement(strong ? "h2" : "p"); p.textContent = text; head.append(p); };
  line(`${s.Code} · ${s.Name}`, true);
  const info = INFO_FIELDS.filter((k) => s.Info?.[k]).map((k) => `${t("info." + k)}: ${s.Info[k]}`);
  if (info.length) line(info.join(" · "));
  line(t("print.settings", {
    conf: fmtNum(set.Confidence), target: fmtNum(set.TargetError), pace: fmtNum(set.Pace), al: fmtNum(set.Allowance),
    method: t(!set.RepeatedLow ? "method.mean" : repeatedRule(set) === "lowest" ? "method.lowest" : "method.repeated")
  }) + " · " + t("formula." + allowanceMethod(set), { al: "%" + fmtNum(set.Allowance) }) + (Object.keys(parts).length ? " (" + ALLOWANCE_PARTS.filter((k) => parts[k] !== undefined).map((k) => `${t("al." + k).replace(/ ?%$/, "")} ${fmtNum(parts[k])}`).join(" + ") + ")" : "") +
    (s.Takt ? " · " + t("print.takt", { takt: fmtNum(s.Takt) }) : "") + (s.StepPace.size ? " · " + t("print.stepPace") : ""));
  if (allowanceMissing(s)) line(t(standardPending(s) ? "al.missingPending" : "al.missing")); else if (standardPending(s)) line(t("w.x.pending"));
  if (s.Status) line(t("print.status", { status: t("status." + s.Status), detail: s.Status === "approved" && (s.ApprovedBy || s.ApprovedAt) ? " · " + [s.ApprovedBy, s.ApprovedAt ? fmtDay(s.ApprovedAt) : ""].filter(Boolean).join(" · ") : "" }));
  if (s.PriorApproval) line(priorText(s));
  $("print-foot").textContent = t("print.foot", { code: s.Code, name: s.Name, date: fmtDate(new Date().toISOString()) }) + ` · ${t("app.title")} ${VERSION}`;
}
window.addEventListener("beforeprint", fillPrintHead);
on("excel", async () => {
  if (!state.current) return;
  await applySettings();
  await saveInfo();
  const bytes = reportBytes(state.current, new Date(), getLang());
  download(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), suggestedFileName(state.current, ".xlsx", t("file.analysisSuffix")));
});

// ------------------------------------------------------------ açılış

// Bağlantı HTML'de baştan görünür (sonradan belirip sayfayı kaydırmasın, CLS); adres yoksa gizlenir.
if (DESKTOP_URL) $("desktop-link").href = DESKTOP_URL;
else $("desktop-link-wrap").hidden = true;
window.addEventListener("beforeunload", () => { for (const v of state.videos.values()) URL.revokeObjectURL(v.url); });
// v1.9.2: çevrimdışı çalışma. sw.js yalnız bu sitenin kendi dosyalarını önbelleğe alır; video ve etütler zaten tarayıcıda.
// Yerel dosyadan (file://) ya da desteklemeyen tarayıcıda sessizce atlanır; uygulama yine çalışır.
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
/** Dil değişince sabit metinler, başlık, tablolar ve analiz yeniden çizilir; seçim hatırlanır ve adrese yazılır. */
function renderLanguage() {
  applyStatic();
  updateHeader();
  syncMeasure();
  syncPlay();
  renderInfoFields("new-info", readInfoSafe("new-info"));
  syncNewType();
  if (state.current) {
    loadSettings();
    renderSteps();
    renderSampling();
    renderInfoFields("info-fields", state.current.Info);
    refreshObservations();
    renderStepTable();
    loadStatus();
    applyModules();
    syncShortcuts();
    // Ölçüm durumu satırı yeni dilde yeniden yazılır (sayılar eski dilin biçiminde kalabilir).
    if (state.statusMemo) say(state.statusMemo.key, state.statusMemo.params);
    if (activeTab === TAB.analysis || activeTab === TAB.improve) guard(refreshAnalysis);
  }
  const url = new URL(location.href);
  url.searchParams.set("lang", getLang());
  history.replaceState(null, "", url);
}

// ------------------------------------------------------------ v1.8: kayıt temposu, örnekleme, ileri analiz

const isSampling = () => state.current?.StudyType === "sampling";
/** Ölçüm sekmesindeki kısayol listesi etüt türüne göre (iş örneklemesinin kısayolları farklı). */
const syncShortcuts = () => { $("shortcuts").textContent = t(isSampling() ? "s.shortcuts" : "shortcuts"); };

/** Tempo puanı alanı: boş → null; geçersiz → hata. */
function readRating(text) {
  const t_ = String(text).trim();
  if (t_ === "") return null;
  const v = cleanRating(parseNumber(t_, t("name.rating"), getLang()));
  if (v === null) throw new Error(t("msg.ratingInvalid"));
  return v;
}

/** Yeni etüt formu: örneklemede adımlar yerine kategoriler. */
function purpose() { return document.querySelector('input[name="purpose"]:checked').value; }
function syncNewType() {
  const sampling = purpose() === "sampling";
  $("purpose-compare").hidden = purpose() !== "compare";
  $("purpose-sampling").hidden = !sampling;
  // İş örneklemesinde adım kaynağı yoktur.
  $("new-steps-from").closest(".row").hidden = sampling;
  $("new-steps-label").textContent = t(sampling ? "field.newCategories" : "field.newSteps");
  $("new-steps").placeholder = t(sampling ? "placeholder.newCategories" : "placeholder.newSteps");
}
$("purposes").addEventListener("change", syncNewType);
on("purpose-compare-btn", () => $("compare").click());
/** Geri bildirim: resmî demoda ortak servis, kurulumlarda ağ isteği göndermeyen yerel pencere; ikisi de yoksa yerel olan yüklenir. */
const localFeedback = () => new Promise((resolve, reject) => {
  if (window.geriBildirim) return resolve();
  const s = Object.assign(document.createElement("script"), { src: "js/geri-bildirim.js", onload: resolve, onerror: reject });
  document.head.append(s);
});
on("feedback", async () => {
  if (typeof window.olcum?.geriBildirimAc === "function") return window.olcum.geriBildirimAc();
  await localFeedback();
  window.geriBildirim.ac();
});
if (document.querySelector('meta[name="geri-bildirim"]')?.hasAttribute("data-kapali")) $("feedback").hidden = true;

const categoryClass = (name) => state.current?.Categories.find((c) => c.Name === name)?.Classification ?? "";

function renderSampling() {
  if (!state.current || !isSampling()) return;
  const study = state.current;
  const box = $("categories");
  box.replaceChildren();
  if (!study.Categories.length) {
    const p = document.createElement("p");
    p.className = "hint empty-steps";
    p.textContent = t("s.empty");
    box.append(p);
  }
  const counts = new Map();
  for (const x of study.Samples) counts.set(x.Category, (counts.get(x.Category) ?? 0) + 1);
  study.Categories.forEach((c, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "step-chip";
    const k = document.createElement("span"); k.className = "key"; k.textContent = i < 9 ? String(i + 1) : "·";
    const n = document.createElement("span"); n.className = "name"; n.textContent = `${c.Name} · ${counts.get(c.Name) ?? 0}`;
    b.append(k, n);
    if (c.Classification) {
      const cl = document.createElement("span");
      cl.className = "cls"; cl.textContent = c.Classification;
      cl.style.setProperty("--cls", CLASS_COLORS[c.Classification]);
      b.append(cl);
    }
    b.addEventListener("click", () => guard(() => recordSample(i)));
    box.append(b);
  });
  const sorted = [...study.Samples].sort((a, b) => a.AtMs - b.AtMs);
  renderTable("samples", sorted, (x) => [num(fmtClock(x.AtMs)), txt(x.Category), txt(categoryClass(x.Category)), txt(x.Note ?? "")], {
    isSelected: (x) => x === state.selectedSample,
    onSelect: (x) => { state.selectedSample = x; $("sample-note").value = x.Note ?? ""; $("sample-editor").hidden = false; if (state.ready) seek(x.AtMs); renderSampling(); },
    empty: t("s.countNone")
  });
  $("sample-editor").hidden = !state.selectedSample || !study.Samples.includes(state.selectedSample);
  $("clean-categories").hidden = study.Categories.every((c) => counts.get(c.Name));
  if (!study.Categories.length) $("add-category-box").open = true;
  const r = analyzeSampling(study);
  $("go-result-s").hidden = r.N === 0;
  $("go-result-s").classList.toggle("primary", r.N > 0 && r.N >= sampleGoal(r));
  $("sample-count").textContent = r.N ? t("s.count", { n: r.N, e: fmtNum(r.Error), req: sampleGoal(r) }) : t("s.countNone");
  renderSegments();
}

async function recordSample(index) {
  requireVideo();
  const study = state.current;
  const cat = study.Categories[index];
  if (!cat) throw new Error(t("s.noCategory"));
  const at = positionMs();
  if (study.Samples.some((x) => x.AtMs === at)) throw new Error(t("s.duplicate"));
  if (!(await allowChange("measure"))) return;
  const sample = { AtMs: at, Category: cat.Name };
  study.Samples.push(sample);
  state.sampleUndo = [...(state.sampleUndo ?? []), sample];
  say("s.saved", { cat: cat.Name, at: () => fmtClock(at) });
  olc("olay", "islem:ornek_kaydi");
  renderSampling();
  nextSample();
  await save();
}

/** Kategori seçilince sonraki ana kendiliğinden geçer (Gelişmiş'ten değişir). */
function nextSample() {
  const mode = $("sample-auto").value;
  if (mode === "random") goRandomMoment();
  else if (mode === "step") $("next-moment").click();
}

async function undoSample() {
  const study = state.current;
  let last;
  while ((last = state.sampleUndo?.pop()) && !study.Samples.includes(last)) { /* silinmişleri atla */ }
  if (!last) { say("s.nothing"); return; }
  if (!(await allowChange("recordDelete"))) { state.sampleUndo.push(last); return; }
  study.Samples.splice(study.Samples.indexOf(last), 1);
  if (state.ready) { pause(); setPosition(last.AtMs); } // geri alınan ana dön: yeniden seçilebilsin
  say("s.undone", { cat: last.Category, at: () => fmtClock(last.AtMs) });
  renderSampling();
  await save();
}

function goRandomMoment() {
  requireVideo();
  pause();
  const at = randomMoment({ Samples: clipSamples().map((x) => ({ AtMs: localMs(x.AtMs) })) }, Number(timeline.max));
  if (at !== null) setPosition(clipBase(state.clip) + at);
}
on("random-moment", goRandomMoment);
on("next-moment", () => {
  requireVideo();
  pause();
  const stepS = parsePositiveInt($("sample-step").value, t("s.every"));
  setPosition(Math.min(endMs(), positionMs() + stepS * 1000));
});
on("undo-sample", undoSample);
on("add-category", async () => {
  const study = state.current;
  const name = $("new-category").value.trim();
  if (!name) throw new Error(t("s.emptyName"));
  if (study.Categories.some((c) => c.Name === name)) throw new Error(t("s.exists", { cat: name }));
  study.Categories = cleanCategories([...study.Categories, { Name: name, Classification: $("new-category-class").value }]);
  $("new-category").value = "";
  renderSampling();
  await save();
});
on("clean-categories", async () => {
  const study = state.current, used = new Set(study.Samples.map((x) => x.Category));
  study.Categories = study.Categories.filter((c) => used.has(c.Name));
  renderSampling();
  $("new-category").focus();
  await save();
});
$("new-category").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("add-category").click(); } });
on("sample-save", async () => {
  const x = state.selectedSample;
  if (!x) return;
  const note = $("sample-note").value.trim().slice(0, 200);
  if (note) x.Note = note; else delete x.Note;
  renderSampling();
  await save();
});
on("sample-delete", async () => {
  const x = state.selectedSample;
  if (!x) return;
  if (!(await allowChange("recordDelete"))) return;
  state.current.Samples.splice(state.current.Samples.indexOf(x), 1);
  state.selectedSample = null;
  renderSampling();
  await save();
});

/** Örnekleme analizi: kartlar, grafik, tablo. */
const pointText = (v) => (Math.round(v * 10) / 10).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
function refreshSampling() {
  const study = state.current;
  const r = analyzeSampling(study);
  const box = $("s-summary");
  box.replaceChildren();
  const card = (label, value, detail = []) => {
    const el = document.createElement("div");
    el.className = "sum-card";
    const l = document.createElement("span"); l.className = "sum-label"; l.textContent = label;
    const v = document.createElement("strong"); v.textContent = value;
    el.append(l, v);
    for (const d of detail) { const p = document.createElement("small"); p.textContent = d; el.append(p); }
    box.append(el);
  };
  $("analysis-status").textContent = r.N ? "" : t("s.empty.analysis");
  if (r.N) {
    const share = (x) => `${x.Category} ${pct(x.Share, 1).replace(/^[+]/, "")}${x.Half ? ` ± ${pointText(x.Half)}` : ""}`, seen = r.Rows.filter((x) => x.Count > 0).sort((a, b) => b.Count - a.Count);
    card(t("w.s.answer"), seen.map(share).join(" · "), [t(r.N < SAMPLE_ROUGH ? (seen.some((x) => x.Half) ? "w.s.few" : "w.s.fewSame") : r.N >= sampleGoal(r) ? "w.s.sure" : "w.s.rough", { min: SAMPLE_ROUGH, goal: r.N < SAMPLE_ROUGH ? SAMPLE_MIN : sampleGoal(r), e: Math.round(Math.max(...seen.map((x) => x.Half))) })]);
  }
  card(t("s.card.n"), String(r.N), r.N ? scopeNotes(study) : []);
  if (r.N) {
    const goal = sampleGoal(r);
    card(t("s.card.required"), t("s.card.requiredValue", { n: goal }), [goal <= r.N ? t("s.card.enough", { e: fmtNum(r.Error) }) : t("s.card.more", { k: goal - r.N })]);
    const shown = ["VA", "SVA", "NVA", ""].filter((c) => r.ByClass[c] > 0), rounded = roundShares(shown.map((c) => r.ByClass[c]));
    if (r.ByClass[""] < 99.99) card(t("s.card.classes"), shown.map((c, i) => `${c || t("summary.noClass")} ${pct(rounded[i]).replace(/^[+]/, "")}`).join(" · "));
  }
  const fig = $("s-chart");
  fig.replaceChildren();
  if (r.N) {
    const cap = document.createElement("figcaption"); cap.textContent = t("s.chart");
    fig.append(cap, samplingChart(r.Rows.map((x) => ({ label: x.Category, share: x.Share, low: x.Low, high: x.High, cls: x.Classification,
      text: `${pct(x.Share, 1).replace(/^[+]/, "")} ± ${pointText(x.Half)}` })), { width: chartWidth(fig), classLabel: (c) => c || t("summary.noClass") }));
  }
  renderTable("s-results", r.Rows, (x) => [txt(x.Category), txt(x.Classification), num(x.Count), num(x.Share === null ? "" : pct(x.Share, 1).replace(/^[+]/, "")),
    num(x.Low === null ? "" : `${pct(x.Low, 1).replace(/^[+]/, "")} – ${pct(x.High, 1).replace(/^[+]/, "")}`), num(x.Required ?? "")], { empty: t("s.countNone") });
}

const chartWidth = (el) => Math.max(300, Math.min(760, (el.clientWidth || el.parentElement?.clientWidth || window.innerWidth) - 24));
const sec = (v) => `${fmt3(v)} ${getLang() === "tr" ? "sn" : "s"}`;
const stationLabel = (name) => (/^\d+$/.test(name) ? t("lb.station", { n: name }) : name);

/** v1.8 bölümleri: dağılım ve aykırılar, hat dengeleme, standart iş, iyileştirme fikirleri (kartlar istekle yüklenir). */
function renderAdvanced(study, rows, selected) {
  // Dağılım
  const hist = $("hist-box");
  hist.replaceChildren();
  const bins = selected ? histogram(study, selected.Step) : [];
  if (bins.length) {
    const cap = document.createElement("figcaption"); cap.textContent = t("chart.hist", { step: selected.Step });
    hist.append(cap, histogramChart(bins, { width: chartWidth(hist), axis: t("chart.histAxis"), format: (v) => v.toLocaleString(locale(), { maximumFractionDigits: 2 }) }));
  } else { const p = document.createElement("p"); p.className = "hint"; p.textContent = t("hist.empty"); hist.append(p); }
  const outs = outliers(study);
  const flat = outs.flatMap((g) => g.Rows.map((o) => ({ g, o })));
  renderTable("outliers", flat, ({ g, o }) => [txt(g.Step), num(o.Cycle), num(fmtTime(o.StartMs)), num(fmt3(seconds(o))), num(`${fmt3(Math.max(0, g.Low))} – ${fmt3(g.High)}`)],
    { empty: t("outliers.none"), onSelect: ({ o }) => { showRecords(); selectRow(o); if (state.ready) seek(o.StartMs); refreshObservations(); } });
  $("exclude-outliers").disabled = flat.length === 0;
  $("undo-outliers").hidden = state.outlierUndo?.study !== study;

  // Hat dengeleme
  const b = lineBalance(study);
  const defs = new Map(study.Steps.map((x) => [x.Name, x]));
  const withStd = rows.filter((r) => r.Contribution !== null && !r.Concurrent);
  renderTable("balance", withStd, (r) => [txt(r.Step), txt(defs.get(r.Step)?.Classification ?? ""), num(fmt3(r.Contribution)), { text: defs.get(r.Step)?.Station ?? "", station: r.Step }], {});
  // İstasyon hücresi düzenlenebilir.
  for (const td of $("balance").tBodies[0].querySelectorAll("tr td:last-child")) {
    const tr = td.parentElement, step = withStd[tr.sectionRowIndex]?.Step;
    if (!step) continue;
    const input = document.createElement("input");
    input.type = "text"; input.size = 8; input.maxLength = 40; input.value = defs.get(step)?.Station ?? "";
    input.placeholder = t("placeholder.station");
    input.setAttribute("aria-label", `${t("th.station")} · ${step}`);
    input.addEventListener("change", () => guard(async () => { await setStation(step, input.value); }));
    td.replaceChildren(input);
  }
  const summaryEl = $("balance-summary");
  const parts = [];
  const [eff, loss] = b.Stations.length ? roundShares([b.Efficiency, b.Loss], 1) : [];
  if (b.Stations.length) parts.push(t("balance.summary", { k: b.Stations.length, b: stationLabel(b.Bottleneck), max: fmt3(b.Max),
    eff: pct(eff, 1).replace(/^[+]/, ""), loss: pct(loss, 1).replace(/^[+]/, "") }));
  else parts.push(t("balance.none"));
  if (b.MinOperators !== null) parts.push(t("balance.minOps", { n: b.MinOperators, takt: fmtNum(study.Takt) }));
  if (b.OverTakt.length) parts.push(t("balance.over", { list: b.OverTakt.map(stationLabel).join(", ") }));
  // v1.13.4 (H1-1): makine adımı operatör yükü değildir; taktı aşan makine ayrıca söylenir.
  const machineSteps = rows.filter((r) => r.Machine && r.Contribution !== null && !r.Concurrent).map((r) => r.Step);
  if (machineSteps.length) parts.push(t("balance.machine", { steps: machineSteps.join(", ") }));
  if (b.MachineOverTakt.length) parts.push(t("balance.machineOver", { list: b.MachineOverTakt.join(", ") }));
  const innerSteps = rows.filter((r) => r.Concurrent).map((r) => r.Step);
  if (innerSteps.length) parts.push(t("balance.concurrent", { steps: innerSteps.join(", ") }));
  summaryEl.textContent = parts.join(" ");
  const yb = $("yamazumi-box");
  yb.replaceChildren();
  if (b.Stations.length) {
    const op = (list) => list.filter((p) => !p.Machine);
    const st = [...b.Stations.map((x) => ({ label: stationLabel(x.Station), steps: op(x.Steps).map((p) => ({ label: p.Step, value: p.Contribution, cls: p.Classification })), load: x.Load, text: fmt3(x.Load) }))];
    if (op(b.Unassigned).length) {
      const load = op(b.Unassigned).reduce((sum, p) => sum + p.Contribution, 0);
      st.push({ label: t("balance.unassigned"), steps: op(b.Unassigned).map((p) => ({ label: p.Step, value: p.Contribution, cls: p.Classification })), load, text: fmt3(load) });
    }
    const cap = document.createElement("figcaption"); cap.textContent = t("chart.yamazumi");
    yb.append(cap, yamazumiChart(st, { width: chartWidth(yb), takt: study.Takt, taktLabel: t("chart.takt", { v: sec(study.Takt ?? 0) }),
      format: (v) => v.toLocaleString(locale(), { maximumFractionDigits: v < 10 ? 1 : 0 }), classLabel: (c) => c || t("summary.noClass") }));
  }

  // Standart iş
  const w = standardWork(study);
  const wb = $("work-box");
  wb.replaceChildren();
  if (w.Rows.length) {
    const cap = document.createElement("figcaption"); cap.textContent = `${t("chart.work")} · ${t("work.summary", { op: sec(w.Operator), total: sec(w.Total) })}`;
    const every = new Map(rows.map((r) => [r.Step, r]));
    // Seyrek adım çubuğu çevrim başına payı gösterir; adına sıklığı eklenir (ör. "her 3 çevrimde").
    // v2.3: eşzamanlı adım ev sahibi adımın içinde çizilir; adına "(eşzamanlı)" eklenir.
    const label = (r) => (every.get(r.Step)?.Every > 1 ? t("work.every", { step: r.Step, n: everyText({ ...every.get(r.Step), Times: 1 }, getLang()) }) : r.Step) + (r.Concurrent ? ` (${t("concurrent.short")})` : "");
    wb.append(cap, workChart(w.Rows.map((r) => ({ label: label(r), type: r.Type, typeLabel: t("type." + r.Type), start: r.Start, end: r.End, text: fmt3(r.Seconds) })),
      { width: chartWidth(wb), takt: study.Takt, taktLabel: t("chart.takt", { v: sec(study.Takt ?? 0) }), total: w.Total,
        format: (v) => v.toLocaleString(locale(), { maximumFractionDigits: v < 10 ? 1 : 0 }) }));
    const legend = document.createElement("p");
    legend.className = "hint";
    legend.textContent = WORK_TYPES.map((k) => `${{ Manual: "━", Machine: "╍", Walk: "┅", Wait: "┈" }[k]} ${t("type." + k)}`).join("   ");
    wb.append(legend);
  } else { const p = document.createElement("p"); p.className = "hint"; p.textContent = t("work.empty"); wb.append(p); }

  // İyileştirme
  renderTable("ideas", improvements(study), (x) => [txt(x.Step), txt(x.Classification), txt(x.Waste ? t("waste." + x.Waste) : ""), txt(x.Idea),
    // Standarda katkısı olmayan (bütün kayıtları kayıp) adım boş görünmez: ölçülen kayıp yazılır (C19).
    x.Contribution === null && x.Loss !== null ? txt(t("ideas.loss", { s: sec(x.Loss) })) : num(fmt3(x.Contribution)),
    num(x.Share === null ? "" : pct(x.Share, 1).replace(/^[+]/, ""))], { empty: t("ideas.empty") });

  // Kartlar: veri hemen, kareler istekle.
  renderStory(false);
}

async function setStation(step, value) {
  const st = state.current.Steps.find((x) => x.Name === step);
  if (!st) { state.current.Steps.push({ Name: step, Classification: "" }); return setStation(step, value); }
  const v = value.trim().slice(0, 40);
  if (v) st.Station = v; else delete st.Station;
  state.current.Steps = cleanSteps(state.current.Steps);
  await save();
  refreshAnalysis();
}

// Hat dengelemede takt burada da girilebilir (Analiz ayarlarındaki alanla aynı değer).
$("balance-takt").addEventListener("change", () => guard(async () => {
  $("takt").value = $("balance-takt").value;
  await applySettingsInline();
  if (!$("settings-error").hidden) await showDialog($("settings-error").textContent);
}));
on("auto-balance", async () => {
  const study = state.current;
  if (!(study.Takt > 0)) { $("balance-takt").focus(); throw new Error(t("balance.needTaktHere")); }
  study.Steps = deriveSteps(study).map((x) => ({ ...x }));
  for (const [step, station] of autoBalance(study)) {
    let st = study.Steps.find((x) => x.Name === step);
    if (!st) { st = { Name: step, Classification: "" }; study.Steps.push(st); }
    st.Station = station;
  }
  study.Steps = cleanSteps(study.Steps);
  await save();
  refreshAnalysis();
});
on("clear-balance", async () => {
  for (const st of state.current.Steps) delete st.Station;
  await save();
  refreshAnalysis();
});

on("exclude-outliers", async () => {
  const rows = outlierMarks(state.current);
  if (!rows.length) return;
  const what = outlierText(rows);
  if (!(await ask(t("msg.excludeOutliersConfirm", { what }), t("title.excludeOutliers")))) return;
  if (!(await allowChange("excluded"))) return;
  state.outlierUndo = { study: state.current, rows: rows.map(({ Row, Mark }) => ({ Row, Mark, Noted: Row.Note ? "" : t("note.outlier") })) };
  for (const { Row, Mark, Noted } of state.outlierUndo.rows) { setRecordMark(Row, Mark); if (Noted) Row.Note = Noted; }
  refreshObservations();
  await save();
  refreshAnalysis();
  $("analysis-status").textContent = t("status.outliersExcluded", { what });
});
/** Düğmenin ne yapacağı tek cümlede: "2 uzun kayıt: süresi güvenilmez; 1 kısa kayıt: yanlış basıldı". Windows: OutlierText. */
function outlierText(rows) {
  const n = (f) => rows.filter(f).length;
  return [["outliers.long", n((x) => x.Long)], ["outliers.shortDone", n((x) => !x.Long && x.Mark === "unreliable")], ["outliers.shortError", n((x) => x.Mark === "error")]]
    .filter(([, k]) => k).map(([key, k]) => t(key, { n: k })).join("; ");
}
/** Son "Aykırıları çıkar" işlemini geri alır; arada elle değiştirilen ya da silinen kayda dokunmaz. */
on("undo-outliers", async () => {
  const last = state.outlierUndo;
  if (!last || last.study !== state.current) return;
  const rows = last.rows.filter(({ Row, Mark }) => state.current.Observations.includes(Row) && recordMark(Row) === Mark);
  if (rows.length && !(await allowChange("excluded"))) return;
  for (const { Row, Noted } of rows) { setRecordMark(Row, ""); if (Noted && Row.Note === Noted) delete Row.Note; }
  state.outlierUndo = null;
  refreshObservations();
  await save();
  refreshAnalysis();
  $("analysis-status").textContent = t("status.outliersUndone", { n: rows.length });
});

/** Adım kartları: kare, ad, sınıf, tür, bitiş anı, standart süre, israf/fikir. withFrames: video karelerini çiz. */
function renderStory(withFrames) {
  const study = state.current;
  const box = $("story");
  box.replaceChildren();
  const rows = new Map(inProcessOrder(study, analyzeSteps(study)).map((r) => [r.Step, r]));
  const list = stepOrderOf(study).filter((n) => rows.get(n)?.Count > 0);
  if (!list.length) { const p = document.createElement("p"); p.className = "hint"; p.textContent = t("story.empty"); box.append(p); return []; }
  const title = document.createElement("h2");
  title.className = "print-only story-title";
  title.textContent = t("story.title", { code: study.Code, name: study.Name });
  box.append(title);
  const canvases = [];
  list.forEach((name, i) => {
    const def = study.Steps.find((x) => x.Name === name) ?? { Name: name, Classification: "" };
    const r = rows.get(name);
    const card = document.createElement("article");
    card.className = "story-card";
    const frame = stepFrame(study, name);
    const canvas = document.createElement("canvas");
    canvas.width = 320; canvas.height = 180;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `${name} · ${t("story.frame", { t: frame === null ? "—" : fmtClock(frame) })}`);
    if (withFrames && frame !== null) canvases.push({ canvas, frame });
    const h = document.createElement("h3"); h.textContent = `${i + 1}. ${name}`;
    const meta = document.createElement("p");
    meta.className = "story-meta";
    // Seyrek adımda süre bir kez yapılışın süresidir; çevrim başına payı ayrıca yazılır.
    const std = r?.Standard !== null && r?.Standard !== undefined ? (r.Every > 1 ? t("story.every", { s: sec(r.Standard), n: everyText({ ...r, Times: 1 }, getLang()), c: sec(r.Contribution) }) : sec(r.Standard)) : "";
    meta.textContent = [def.Classification, def.Type ? t("type." + def.Type) : "", std].filter(Boolean).join(" · ");
    card.append(canvas, h, meta);
    for (const [text, cls] of [[def.Note ? t("now.note", { note: def.Note }) : "", ""], [def.Waste ? `${t("field.waste")}: ${t("waste." + def.Waste)}` : "", "story-waste"], [def.Idea ? `${t("field.idea")}: ${def.Idea}` : "", "story-idea"]]) {
      if (!text) continue;
      const p = document.createElement("p"); p.textContent = text; if (cls) p.className = cls; card.append(p);
    }
    box.append(card);
  });
  return canvases;
}
const stepOrderOf = (study) => { const names = deriveSteps(study).map((x) => x.Name); for (const o of study.Observations) if (!names.includes(o.Step)) names.push(o.Step); return names; };

/** Kareler ayrı bir video öğesinden çizilir (oynatıcının konumu değişmez). */
async function loadStory() {
  const study = state.current;
  if (!(await attachedVideo(study, 0)) && videoCount(study) < 2) throw new Error(t("story.noVideo"));
  const canvases = renderStory(true);
  for (const clip of [...new Set(canvases.map((x) => clipOf(x.frame)))]) {
    const attached = await attachedVideo(study, clip);
    if (!attached) continue; // o video bağlı değilse kartı karesiz kalır
    const v = document.createElement("video");
    v.muted = true; v.preload = "auto"; v.src = attached.url;
    await new Promise((resolve, reject) => { v.onloadeddata = resolve; v.onerror = () => reject(new Error(t("status.videoError"))); });
    for (const { canvas, frame } of canvases.filter((x) => clipOf(x.frame) === clip)) {
      await new Promise((resolve) => { v.onseeked = resolve; v.currentTime = Math.min(localMs(frame) / 1000, Math.max(0, v.duration - 0.05)); });
      const ctx = canvas.getContext("2d");
      const ratio = v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 16 / 9;
      canvas.height = Math.round(canvas.width / ratio);
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    }
    v.removeAttribute("src"); v.load();
  }
}
on("load-story", loadStory);

// ---- yan yana video (önce / sonra)

const cmpVideos = { before: null, after: null };
function compareStudy(side) { return state.studies.find((s) => s.Id === $(side === "before" ? "compare-before" : "compare-after").value) ?? null; }
function setCompareVideo(side, url) {
  const v = $(side === "before" ? "cmp-video-before" : "cmp-video-after");
  if (url) v.src = url; else v.removeAttribute("src");
  const s = compareStudy(side);
  $(side === "before" ? "cmp-cap-before" : "cmp-cap-after").textContent = s ? `${s.Code} · ${s.Name}${url ? "" : " · " + t("cmp.noVideo")}` : "";
}
function fillCompareSteps(a, b) {
  const sel = $("cmp-step"), keep = sel.value;
  const names = [...new Set([...stepOrderOf(a), ...stepOrderOf(b)])];
  sel.replaceChildren(...names.map((n) => Object.assign(document.createElement("option"), { value: n, textContent: n })));
  if (names.includes(keep)) sel.value = keep;
  for (const side of ["before", "after"]) {
    const s = compareStudy(side);
    const own = s ? state.videos.get(s.Id)?.url : null;
    setCompareVideo(side, own ?? cmpVideos[side]?.url ?? null);
  }
}
for (const side of ["before", "after"])
  on(side === "before" ? "cmp-pick-before" : "cmp-pick-after", async () => {
    const file = await chooseFile($("video-file"));
    if (!file) return;
    if (cmpVideos[side]) URL.revokeObjectURL(cmpVideos[side].url);
    cmpVideos[side] = { url: URL.createObjectURL(file) };
    setCompareVideo(side, cmpVideos[side].url);
  });
/** Yan yana izlemede yalnız ilk video kullanılır. */
function firstStart(study, step) {
  const o = study?.Observations.filter((x) => clipOf(x.StartMs) === 0 && x.Step === step && !x.Excluded && x.EndMs > x.StartMs).sort((x, y) => x.StartMs - y.StartMs)[0];
  return o ? o.StartMs : null;
}
on("cmp-step", () => {
  const step = $("cmp-step").value;
  for (const side of ["before", "after"]) {
    const v = $(side === "before" ? "cmp-video-before" : "cmp-video-after");
    const at = firstStart(compareStudy(side), step);
    const s = compareStudy(side);
    $(side === "before" ? "cmp-cap-before" : "cmp-cap-after").textContent = s ? `${s.Code} · ${s.Name} · ${step}${at === null ? " · " + t("cmp.missing") : " · " + fmtClock(at)}` : "";
    if (at !== null && v.getAttribute("src")) { v.pause(); v.currentTime = at / 1000; }
  }
}, "change");
on("cmp-play", () => { for (const id of ["cmp-video-before", "cmp-video-after"]) if ($(id).getAttribute("src")) $(id).play().catch(() => {}); });
on("cmp-pause", () => { for (const id of ["cmp-video-before", "cmp-video-after"]) $(id).pause(); });
$("compare-dialog").addEventListener("close", () => { for (const id of ["cmp-video-before", "cmp-video-after"]) $(id).pause(); });

function readInfoSafe(boxId) { return $(`${boxId}-Operator`) ? readInfo(boxId) : {}; }
$("lang-switch").addEventListener("click", () => guard(async () => {
  setLang(getLang() === "tr" ? "en" : "tr");
  $("lang-switch").setAttribute("lang", getLang() === "tr" ? "en" : "tr");
  renderLanguage();
  await reloadStudies();
}));

$("lang-switch").setAttribute("lang", getLang() === "tr" ? "en" : "tr");
renderLanguage();
guard(async () => {
  await reloadStudies();
  if (store.lastSkipped > 0)
    await showDialog(t("msg.skipped", { n: store.lastSkipped }));
  // İlk açılışta kısa tur (bir kez; sonra sağ üstten açılır).
  // İlk girişte iki seçenek kartı yön verir; kısa tur yalnızca kayıtlı etüdü olana kendiliğinden açılır (her zaman "Kısa tur" ile açılabilir)
  if (!tourSeen() && state.studies.length > 0) openTour();
});

/** Yetersiz adım ayrıntısı: mevcut/hedef gözlem, adımın gözlemleri (çıkarılanlar dahil) ve videoda o ana gitme. */
function stepDetail(row, need) {
  let dlg = $("step-dialog");
  if (!dlg) {
    dlg = document.createElement("dialog"); dlg.id = "step-dialog"; dlg.className = "wide"; dlg.setAttribute("aria-labelledby", "step-title");
    document.body.append(dlg);
  }
  const obs = state.current.Observations.filter((o) => o.Step === row.Step).sort((a, b) => a.StartMs - b.StartMs);
  const valid = obs.filter((o) => !o.Excluded && o.EndMs > o.StartMs), excl = obs.filter((o) => o.Excluded);
  const more = Math.max(0, need - row.Count);
  dlg.replaceChildren();
  const h = document.createElement("h2"); h.id = "step-title"; h.textContent = row.Step;
  const p = document.createElement("p"); p.textContent = t("step.summary", { c: row.Count, n: need, m: more });
  const p2 = document.createElement("p"); p2.className = "hint"; p2.textContent = t("step.why", { conf: state.current.Settings.Confidence, err: state.current.Settings.TargetError });
  const tbl = document.createElement("table"); tbl.className = "grid step-obs";
  const head = document.createElement("tr");
  for (const k of ["step.col.cycle", "step.col.time", "step.col.status", ""]) { const th = document.createElement("th"); th.textContent = k ? t(k) : ""; head.append(th); }
  tbl.append(head);
  for (const o of obs) {
    const tr = document.createElement("tr"); if (o.Excluded) tr.className = "excluded";
    const go = document.createElement("button"); go.type = "button"; go.className = "link"; go.textContent = t("step.open");
    go.addEventListener("click", () => { dlg.close(); showRecords(); selectRow(o); refreshObservations(); if (state.ready || clipOf(o.StartMs) !== state.clip) seek(o.StartMs); else say("step.noVideo"); });
    for (const v of [String(o.Cycle ?? "—"), fmt3(seconds(o)), (o.Excluded ? t("step.excluded") : t("step.included")) + (o.Note ? " · " + o.Note : "")]) { const td = document.createElement("td"); td.textContent = v; tr.append(td); }
    const td = document.createElement("td"); td.append(go); tr.append(td); tbl.append(tr);
  }
  const ex = document.createElement("p"); ex.className = "hint";
  ex.textContent = excl.length ? t("step.excludedNote", { k: excl.length }) : t("step.noExcluded");
  const row2 = document.createElement("div"); row2.className = "row end";
  const back = document.createElement("button"); back.type = "button"; back.className = "primary"; back.textContent = t("step.measure");
  back.addEventListener("click", () => { dlg.close(); selectTab(TAB.measure); showRecorder(); });
  const close = document.createElement("button"); close.type = "button"; close.textContent = t("dialog.close");
  close.addEventListener("click", () => dlg.close());
  row2.append(close, back);
  dlg.append(h, p, p2, tbl, ex, row2);
  dlg.showModal();
}
