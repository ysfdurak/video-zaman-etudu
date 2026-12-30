// Video İş Etüdü — tarayıcı çekirdeği.
// Core/Study.cs ve Core/StudyTransfer.cs ile aynı kurallar. İki sürümün eşdeğerliği
// Shared/esdeger-ornekler.json ile hem C# (Checks) hem JavaScript (Web/tests) tarafında sınanır.
import {
  parseStrict, JsonError, JsonObject, RawNumber, readInt32, readInt64, readDouble, readBool, readString, readObject, readArray
} from "./strict-json.js";

export const VERSION = "1.15.6";
export const EXTENSION = ".vzetud";
export const CLASSES = ["", "VA", "SVA", "NVA"];
const FORMAT = "video-zaman-etudu";
const PACKAGE_VERSION = 1;
const MAX_BYTES = 32 * 1024 * 1024;
/** (long)TimeSpan.MaxValue.TotalMilliseconds */
const MAX_MS = 922337203685477;

/** Hata: Türkçe mesaj (masaüstüyle aynı) + arayüz çevirisi için anahtar ve parametreler (i18n.js). */
export class ValidationError extends Error {
  constructor(message, key = null, params = {}) { super(message); this.key = key; this.params = params; }
}
export class PackageError extends Error {
  constructor(message, key = null, params = {}) { super(message); this.key = key; this.params = params; }
}

// ---------------------------------------------------------------- model

export function newSettings() {
  return { Confidence: 95, TargetError: 5, Pace: 100, Allowance: 0, RepeatedLow: false, GroupMs: 100, Stable: false };
}

/**
 * v2.3 pay yöntemi (Settings.AllowanceMethod, isteğe bağlı):
 *  "normal" — pay normal sürenin yüzdesi: Standart = Normal × (1 + p)  (yeni etütlerin varsayılanı)
 *  "shift"  — pay vardiyanın yüzdesi:     Standart = Normal ÷ (1 − p)
 * Alan yoksa (eski ya da içe alınan etüt) "shift" sayılır; böylece eski etütlerin sonucu değişmez.
 * Core/Study.cs › Settings.AllowanceMethod ile aynı kural.
 */
export const ALLOWANCE_METHODS = ["normal", "shift"];
export const cleanAllowanceMethod = (v) => (ALLOWANCE_METHODS.includes(v) ? v : null);
export const allowanceMethod = (settings) => cleanAllowanceMethod(settings?.AllowanceMethod) ?? "shift";
/** Normal süreye payı uygular. */
export const withAllowance = (normal, settings) =>
  allowanceMethod(settings) === "normal" ? normal * (1 + settings.Allowance / 100) : normal / (1 - settings.Allowance / 100);
/** Standart ÷ normal oranı (ör. %15: × 1,15 ya da × 1,176). */
export const allowanceFactor = (settings) => withAllowance(1, settings);
/** v2.5-v2.9 anahtarı: false ise makine adımına dinlenme payı eklenmezdi. 6. kuraldan beri hiç eklenmez; alan yalnız eski sonucu göstermek için saklanır (resultChange). */
export const machineAllowance = (settings) => settings?.MachineAllowance !== false;
/** Makine payı (%): malzeme bekleme, bozulma, hız kaybı. Kullanıcı yazar; yoksa 0. Yalnız makine adımına, dinlenme payıyla aynı yöntemle eklenir. C#: Settings.MachineRate. */
export const cleanMachineRate = (v) => (typeof v === "number" && Number.isFinite(v) && v > 0 && v < 100 ? v : null);
export const machineRate = (settings) => cleanMachineRate(settings?.MachineRate) ?? 0;
/**
 * Pay oranı girilmedi mi? Oranı kullanıcı yazar, program koymaz; girilmemişse hesap paysızdır ve sonuç bunu söyler. Bilerek yazılan 0 ayrıdır:
 * Settings.AllowanceEntered (yalnız pay 0 iken anlamlı). Alan yoksa (eski etüt): tempo ve tolerans onaylanmışsa 0 bilerek yazılmıştır, çünkü o
 * sürümlerde boş pay onaylanamıyordu; onay alanı da yoksa ayırt edilemez, girilmemiş sayılır. C#: StudyRules.AllowanceMissing.
 */
export const allowanceMissing = (study) => study.StudyType !== "sampling" && study.Settings.Allowance === 0 &&
  !(typeof study.Settings.AllowanceEntered === "boolean" ? study.Settings.AllowanceEntered : cleanBasis(study.Basis) === "confirmed");
/** Yeni açılan etüdün ayarları: pay normal sürenin yüzdesi. */
export const newStudySettings = () => ({ ...newSettings(), AllowanceMethod: "normal" });

/**
 * v1.13.4 / Windows v2.5.3: "tekrar eden süre" yöntemindeki kural (Settings.RepeatedRule, isteğe bağlı).
 *  "lowest" — en az iki kez görülen grupların en düşüğü. Toyota'nın "lowest repeatable time" tanımı:
 *             "on çevrimde en az iki kez çıkan en düşük süre" (Rother, M. & Harris, R. (2001). Creating Continuous Flow.
 *             Lean Enterprise Institute, "What Is the Work?" bölümü; ikincil anlatım: The Lean Suite, "How Many Operators
 *             Does a Line Need?"). Ayarda seçilince yazılır.
 *  "mode"   — en kalabalık grup (eşitlikte küçük olan): v1.13.3 ve önceki kural. Alan yoksa bu kural geçerlidir,
 *             böylece kaydedilmiş etütlerin standart süresi sessizce değişmez; ekranda adıyla ("en sık görülen süre") görünür.
 * Core/Study.cs › Settings.RepeatedRule ile aynı kural.
 */
export const REPEATED_RULES = ["lowest", "mode"];
export const cleanRepeatedRule = (v) => (v === "lowest" ? v : null);
export const repeatedRule = (settings) => cleanRepeatedRule(settings?.RepeatedRule) ?? "mode";

/**
 * v1.13.4: tempo (hız derecelendirmesi) için kaynak ölçek. Niebel, B. & Freivalds, A. (2009). Ingeniería industrial: métodos,
 * estándares y diseño del trabajo, 12. bs., s. 362 ("calificación de velocidad"): 100 normal, ölçek 50–150 aralığında. Dışındaki değer engellenmez, uyarılır.
 * PACE_MAX: adım ve kayıt temposunun zaten kabul edilen üst sınırı (cleanStepPace, cleanRating); genel tempo bunu aşarsa
 * yazım hatası olasılığı ayrıca söylenir.
 */
export const PACE_SCALE = [50, 150];
export const PACE_MAX = 300;
/** Kullanıcı kararı (19 Aralık 2026): tempo %10–%300 dışında reddedilir (genel, adım, kayıt; ekran, paket, Windows). Core/StudyRules.cs › PaceMin/PaceMax. */
export const PACE_MIN = 10;
export const paceValid = (v) => Number.isFinite(v) && v >= PACE_MIN && v <= PACE_MAX;
/** Kullanıcı kararı (19 Aralık 2026): pay %40'ın üstündeyse "olağan dışı yüksek" uyarısı; hesap değişmez. Core/StudyRules.cs › AllowanceHigh. */
export const ALLOWANCE_HIGH = 40;
export const allowanceHigh = (s) => Number.isFinite(s?.Allowance) && s.Allowance > ALLOWANCE_HIGH + 1e-9;
export const paceOutOfScale = (v) => Number.isFinite(v) && (v < PACE_SCALE[0] - 1e-9 || v > PACE_SCALE[1] + 1e-9);
/**
 * Etütte kaynak ölçeğin dışındaki tempolar: genel tempo, adıma özel tempolar ve kayıt başına puanlar. Hesap değişmez; yalnız uyarı içindir. Core/StudyRules.cs › PaceOutOfScale.
 */
export function paceWarnings(study) {
  const s = study.Settings;
  const steps = [...(study.StepPace instanceof Map ? study.StepPace.entries() : [])].filter(([, v]) => paceOutOfScale(v)).map(([Step, Pace]) => ({ Step, Pace }));
  const records = study.Observations.filter((o) => cleanRating(o.Rating) !== null && paceOutOfScale(cleanRating(o.Rating))).length;
  return { General: paceOutOfScale(s.Pace) ? s.Pace : null, OverMax: s.Pace > PACE_MAX + 1e-9, Steps: steps, Records: records,
    Any: paceOutOfScale(s.Pace) || steps.length > 0 || records > 0 };
}

/**
 * Hesap kuralının sürümü (kayıttaki ve paketteki isteğe bağlı Rule alanı). 0: v1.15.3 ve öncesi, çevrimde birden çok kez yapılan adım bir kez
 * girerdi. 1: v1.15.4-1.15.5, yarım kalan son çevrim tekrar ortalamasına girerdi. 2: makineden uzun süren
 * eşzamanlı iş çevrime hiç girmezdi. 3: v1.15.6 / v2.10.0, tek çevrimde tekrar bir kez sayılır, bekleme tempoyla çarpılır, makineye dinlenme payı
 * eklenirdi, yalnız bazı çevrimlerde görülen adım her çevrimde varmış gibi sayılırdı. 9: bugünkü (saha kararı, 28 Aralık 2026). 4-8 hiç kaydedilmedi: altı değişiklik ayrı numara
 * taşır ki hangisinin sonucu değiştirdiği söylenebilsin (3→4 tek çevrim, 4→5 bekleme, 5→6 makine, 6→7 seyrek adım, 7→8 unutulan kayıt varken yarım çevrim, 8→9 beklemeye pay yok). Yayımlanan numara başka anlama kullanılmaz. Yalnız "sonuç değişti" bilgisi için
 * (resultChange); hesap her etütte bugünkü kuralla yapılır. C#: StudyRules.CurrentRule.
 */
export const RULE = 9;
const RULE_WRITTEN = 2; // alan 2. kuralla geldi; daha küçüğü yazılmadı
const RULE_1_FROM = "2026-12-23T20:35:44Z"; // 1. kural bu an yayımlandı (tarayıcı sürümü birleşince yayına çıkar)
/** Paketten gelen ve kuralı yazılmamış etüt: paket tarih taşımaz, hangi kuralla kaydedildiği bilinemez. İçe alınınca kayıtta kalır (kayıt tarihi içe alma günüdür). */
export const RULE_UNKNOWN = -1;
const cleanRule = (v) => (Number.isInteger(v) && (v >= RULE_WRITTEN || v === RULE_UNKNOWN) ? v : null);
const currentRule = (v) => cleanRule(v) >= RULE;
/** Etüdün kaydedildiği kural: Rule'dan, yoksa kayıt tarihinden (RULE_UNKNOWN burada ele alınmaz). */
const savedRule = (study) => (cleanRule(study.Rule) > 0 ? study.Rule : Date.parse(study.Updated) < Date.parse(RULE_1_FROM) ? 0 : 1);

export function newObservation(fields = {}) {
  return { StartMs: 0, EndMs: 0, Step: "Adım", Classification: "", Excluded: false, Cycle: 1, ...fields };
}

export function newStudy(fields = {}) {
  return {
    Id: crypto.randomUUID(), Name: "", Code: "", Video: "", ExpectedVideoName: "",
    Updated: new Date().toISOString(), Observations: [], Settings: newSettings(), Frequency: new Map(),
    Steps: [], Info: {}, StepPace: new Map(), StepTimes: new Map(), Takt: null, AllowanceParts: {}, AllowanceAnswers: {},
    StudyType: "", Categories: [], Samples: [], SampleError: null,
    Modules: null, Status: "", ApprovedBy: "", ApprovedAt: "", PriorApproval: null, OriginalVideoName: "", Basis: "", ExtraVideos: [], Rule: RULE, ...fields
  };
}

// ---------------------------------------------------------------- adım listesi ve etüt bilgileri (v1.5, yalnız tarayıcı)
// Pakette isteğe bağlı "Steps" ve "Info" alanları olarak taşınır. Windows sürümü bu alanları tanımaz,
// okurken yok sayar (System.Text.Json bilinmeyen alanları atlar); paket sürümü 1 olarak kalır.

/** Etüt bilgileri: künye alanları (hepsi isteğe bağlı, en fazla 200 karakter). */
export const INFO_FIELDS = ["Operator", "Station", "Shift", "Date", "Observer", "Note"];
const MAX_INFO = 200;
const MAX_STEPS = 50;

export function cleanInfo(info) {
  const out = {};
  if (!info || typeof info !== "object") return out;
  for (const k of INFO_FIELDS) {
    const v = typeof info[k] === "string" ? info[k].trim().slice(0, MAX_INFO) : "";
    if (v) out[k] = v;
  }
  return out;
}

/** v1.8: adım türü (standart iş tablosu) ve israf türü (7 israf). Boş = belirtilmedi. */
export const WORK_TYPES = ["Manual", "Machine", "Walk", "Wait"];
export const WASTES = ["Transport", "Inventory", "Motion", "Waiting", "Overproduction", "Overprocessing", "Defects"];
export const personalValid = (v) => Number.isFinite(v) && v >= 0 && v < 100;
const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/**
 * v1.12: tempo ve tolerans kullanıcı tarafından onaylandı mı? "pending" | "confirmed"; boş = alan yok (eski etüt).
 * Onaylanana kadar sonuç "standart süre" diye gösterilmez. Eski etütte yalnız hiçbir değer girilmemişse
 * (tempo %100, tolerans %0, adım/kayıt temposu yok) ve etüt onaylı değilse beklemede sayılır. Hesap değişmez.
 */
export const cleanBasis = (v) => (v === "pending" || v === "confirmed" ? v : "");
export function standardPending(study) {
  if (study.StudyType === "sampling") return false;
  const basis = cleanBasis(study.Basis);
  if (basis) return basis === "pending";
  const s = study.Settings;
  return !["approved", "reapprove"].includes(study.Status) && s.Pace === 100 && s.Allowance === 0 && machineRate(s) === 0 && !(study.StepPace?.size > 0)
    && !study.Observations.some((o) => cleanRating(o.Rating) !== null);
}
/** Beklemedeki sonuç düz ortalama mı (hiçbir tempo ya da pay uygulanmadı)? */
export const plainAverage = (study) => standardPending({ ...study, Basis: "", Status: "" }) && !study.Settings.RepeatedLow;

// ---------------------------------------------------------------- v1.13 / Windows v2.5: kayıt işareti (kayıp / ölçüm hatası)

/**
 * Kaydın hesaptaki yeri: "" standarda girer; "loss" gözlenen kayıp (standarda girmez, israf payına girer);
 * "unreliable" iş yapıldı, süresi güvenilmez (ortalamaya girmez, adımın tekrarı sayılır); "error" ölçüm hatası, yanlış basıldı (hiçbir
 * hesaba girmez). Pakette Excluded + isteğe bağlı Loss ya da Unreliable; ikisi de yoksa (eski kayıtlar, eski "kapsam dışı") hata sayılır.
 */
export const RECORD_MARKS = ["unreliable", "loss", "error"];
export const recordMark = (o) => (!o.Excluded ? "" : o.Loss === true ? "loss" : o.Unreliable === true ? "unreliable" : "error");
export function setRecordMark(o, mark) {
  o.Excluded = RECORD_MARKS.includes(mark);
  if (mark === "loss") o.Loss = true; else delete o.Loss;
  if (mark === "unreliable") o.Unreliable = true; else delete o.Unreliable;
  return o;
}

// ---------------------------------------------------------------- v1.13 / Windows v2.5: bir etütte birden çok video

/**
 * Her video kendi zaman dilimini alır: n. videonun konumu = n × CLIP_MS + videodaki konum (ilk video n = 0).
 * Böylece sıralama, üst üste kayıt, çevrim ve adım karesi kuralları değişmeden çalışır; paket biçimi de aynı kalır.
 */
export const CLIP_MS = 1e9; // ≈ 11,5 gün; hiçbir video bu kadar uzun değil
export const MAX_VIDEOS = 20;
export const clipOf = (ms) => Math.floor(ms / CLIP_MS);
export const localMs = (ms) => ms - clipOf(ms) * CLIP_MS;
export const clipBase = (clip) => clip * CLIP_MS;
/** Ek videolar: ad ve (isteğe bağlı) operatör. İlk video Study.Video, operatörü Info.Operator'dır. */
export function cleanExtraVideos(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_VIDEOS - 1).map((v) => {
    const name = fileName(text(v?.Name, 260)), operator = text(v?.Operator, MAX_INFO);
    return { Name: name || "video", ...(operator ? { Operator: operator } : {}) };
  });
}
export const videoCount = (study) => 1 + (study.ExtraVideos?.length ?? 0);
export const clipName = (study, clip) => (clip === 0 ? videoLabel(study) : study.ExtraVideos?.[clip - 1]?.Name ?? "");
export const clipOperator = (study, clip) => (clip === 0 ? study.Info?.Operator : study.ExtraVideos?.[clip - 1]?.Operator) ?? "";

/** Ölçümün kapsamı: ölçüm yapılan video ve adı yazılmış farklı operatör sayısı (yeterlilik yalnız bunlar için geçerlidir). */
export function measureScope(study) {
  const times = study.StudyType === "sampling" ? study.Samples.map((x) => x.AtMs)
    : study.Observations.filter((o) => !o.Excluded && o.EndMs > o.StartMs).map((o) => o.StartMs);
  const clips = [...new Set(times.map(clipOf))].sort((a, b) => a - b);
  const names = new Set(clips.map((c) => clipOperator(study, c).trim()).filter(Boolean)), key = nameKeys([[...names]]);
  return { Videos: clips.length, Operators: new Set([...names].map(key)).size };
}

/** Videolara göre çevrim: tam çevrim sayısı ve ortalama çevrim süresi. Tek videoda boş liste. */
export function videoSpread(study) {
  if (videoCount(study) < 2) return [];
  const clipOfCycle = new Map();
  for (const o of study.Observations) if (!o.Excluded && o.EndMs > o.StartMs)
    clipOfCycle.set(o.Cycle, Math.min(clipOfCycle.get(o.Cycle) ?? Infinity, clipOf(o.StartMs)));
  const rows = studyCycleSpread(study).Rows.filter((c) => !c.Incomplete);
  return Array.from({ length: videoCount(study) }, (_, clip) => {
    const own = rows.filter((c) => clipOfCycle.get(c.Cycle) === clip);
    return { Clip: clip, Name: clipName(study, clip), Operator: clipOperator(study, clip), Cycles: own.length,
      Mean: own.length ? own.reduce((s, c) => s + c.Elapsed, 0) / own.length : null };
  });
}

// ---------------------------------------------------------------- v1.13 / Windows v2.5: önerilen çevrim sayısı

/** General Electric (Erie Works) Time Study Manual tablosu (Niebel ve Freivalds 2009, Tablo 10.2, s. 423 ile karşılaştırıldı, 28 Aralık 2026): [çevrim süresi üst sınırı (dk), önerilen çevrim]. */
export const CYCLE_TABLE = [[0.1, 200], [0.25, 100], [0.5, 60], [0.75, 40], [1, 30], [2, 20], [5, 15], [10, 10], [20, 8], [40, 5], [Infinity, 3]];
/**
 * Floor: sonucun "ön sonuç" sayılmadığı en az çevrim (10, kararlı süreçte 5; tablo daha azını yeterli görüyorsa o).
 * Table: ortalama çevrim süresine göre tablonun önerdiği sayı (henüz tam çevrim yoksa null).
 */
export function recommendedCycles(study, mean = studyCycleSpread(study).Mean) {
  const table = mean > 0 ? CYCLE_TABLE.find(([m]) => mean / 60 <= m + 1e-9)[1] : null;
  return { Floor: Math.min(study.Settings.Stable ? 5 : 10, table ?? Infinity), Table: table };
}

// ---------------------------------------------------------------- v1.13 / Windows v2.5: tolerans önerisi

/**
 * ILO'nun önerdiği paylar, normal sürenin yüzdesi: Kanawaty (ed.), *Introduction to Work Study*, ILO 1992;
 * Niebel ve Freivalds (2009) Tabla 11.9. Dizinin sırası sorudaki seçeneklerin sırasıdır; değerler tablonun birinci sütunudur.
 * Duruş: oturarak 0; ayakta 2; ayakta ve eğilerek 2 + 2; ayakta ve çok zorlanarak (uzanarak) 2 + 7.
 * v1.14.1 / Windows v2.6.1 (kullanıcı kararı, 17 Aralık 2026): tablodaki zihinsel yük (1/4/8) ve usandırıcılık (0/2/5) etmenleri
 * soru olarak yoktur; kutunun altındaki not, gerekiyorsa kendi tolerans ya da tempo değerine eklenmesini söyler. Tekdüzelik ILO
 * tanımıyla zihinsel yetinin tekrarıdır (akıldan hesap gibi; Niebel ve Freivalds 2009, s. 376).
 */
export const ALLOWANCE_FACTORS = {
  Posture: [0, 2, 4, 9], Light: [0, 2, 5], Noise: [0, 2, 5],
  Attention: [0, 2, 5], Monotony: [0, 1, 4]
};
/**
 * Tablonun ikinci sütunu (kişisel ihtiyaç %7) yalnız farklı olduğu satırlarda: ayakta 4, eğilerek (incómoda) 3, çok zorlanarak 7.
 * Kaynak: Abu Bakar vd. Tablo 2 ve 3 (Freivalds ve Niebel 2009 ile Kanawaty 1992'den). Tekdüzelik ikinci sütunu bu kaynakta zihinsel
 * yük satırıyla aynı sayıları taşıdığı için (0/1 · 1/4 · 4/8) doğrulanmış sayılmadı: iki sütunda aynı kalır. Yük (libre) satırlarının
 * ikinci sütunu erişilebilir bir kaynakta doğrulanamadı: yük payı birinci sütundan alınır ve ekranda söylenir; ikinci sütun 20 kg'da
 * biter (aynı kaynak, Tablo 4), daha ağır yükte OverWeight.
 */
export const ALLOWANCE_FACTORS_SECOND = { Posture: [0, 4, 7, 11] };
/** v2.9.0 ve öncesinin kişisel ihtiyaç seçenekleri: tablonun birinci ve ikinci sütunu. 28 Aralık 2026'dan beri oranı kullanıcı yazar; ikinci sütun yalnız eski etüdün dökümünü okumak içindir. */
export const PERSONAL_OPTIONS = [5, 7];
/** Öneri kutusundaki başlıklar ve sorular (ekranda bu sırayla); "Weight" kg kutusudur. */
export const ALLOWANCE_GROUPS = [["Body", ["Posture", "Weight"]], ["Environment", ["Light", "Noise"]], ["Mental", ["Attention", "Monotony"]]];
/** Kaldırılan ağırlık (libre) → pay. Niebel ve Freivalds 2009, Tablo 11.9, s. 456: 12 satır aynı (28 Aralık 2026). Kg karşılığı ve ara değerin üst satıra yuvarlanması bizim. */
export const WEIGHT_TABLE = [[5, 0], [10, 1], [15, 2], [20, 3], [25, 4], [30, 5], [35, 7], [40, 9], [45, 11], [50, 13], [60, 17], [70, 22]];
/** İkinci sütunun yük satırlarının bittiği ağırlık (kg). */
export const SECOND_COLUMN_MAX_KG = 20;
export const LB_KG = 0.45359237;
/**
 * Kişisel ihtiyaç (5 ya da 7) + temel yorgunluk 4 + koşullar. Kg tablonun bir üst satırına yuvarlanır; 70 libreden ağırsa son satır
 * ve OverWeight. Lines: sonucun kalemleri (sıfır olan koşul yazılmaz): Personal, Basic, sonra soruların sırasıyla.
 * second: eski etütte %7 seçilince ikinci sütun kullanılırdı; ekrandaki öneri hep kitaptaki tek sütundandır (false).
 * WeightFirstColumn: ikinci sütun seçiliyken yük payı birinci sütundan alındı.
 */
export function suggestAllowance({ Weight = 0, Personal = 5, ...answers } = {}, second = Number(Personal) === PERSONAL_OPTIONS[1]) {
  const personal = personalValid(Number(Personal)) ? Number(Personal) : 5;
  const kg = Math.max(0, Number(Weight) || 0);
  const row = WEIGHT_TABLE.find(([lb]) => kg / LB_KG <= lb + 1e-9);
  const weight = (row ?? WEIGHT_TABLE.at(-1))[1];
  const lines = [...(personal > 0 ? [{ Key: "Personal", Value: personal }] : []), { Key: "Basic", Value: 4 }];
  let fatigue = 4;
  for (const [, keys] of ALLOWANCE_GROUPS)
    for (const k of keys) {
      if (k === "Weight") { if (weight > 0) lines.push({ Key: "Weight", Kg: kg, Value: weight }); fatigue += weight; continue; }
      const i = answers[k];
      const value = ((second && ALLOWANCE_FACTORS_SECOND[k]) || ALLOWANCE_FACTORS[k])[i] ?? 0;
      if (value > 0) lines.push({ Key: k, Index: i, Value: value });
      fatigue += value;
    }
  return {
    Personal: personal, Fatigue: fatigue, Total: personal + fatigue, Lines: lines,
    OverWeight: !row || (second && kg > SECOND_COLUMN_MAX_KG), WeightFirstColumn: second && weight > 0
  };
}
/**
 * "Bu oranı yaz" ile etüde yazılan öneri cevapları (v1.14 / Windows v2.6, isteğe bağlı). Personal (kullanıcının yazdığı oran, 0 ile 100 arası) zorunlu; soru cevabı
 * 1..n−1 tamsayı (0 yazılmaz), Weight 0 < kg (1000 ile sınırlı; tablonun son satırı zaten 32 kg). Bilinmeyen anahtar ve geçersiz değer atılır; Personal geçersizse hepsi atılır.
 */
export function cleanAllowanceAnswers(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  // Yalnız sayı kabul edilir (metin "7" Windows'ta da okunmaz).
  const personal = value.Personal;
  if (typeof personal !== "number" || !personalValid(personal)) return {};
  const out = { Personal: personal };
  for (const [, keys] of ALLOWANCE_GROUPS)
    for (const k of keys) {
      const n = value[k];
      if (typeof n !== "number") continue;
      if (k === "Weight") { if (Number.isFinite(n) && n > 0) out.Weight = Math.min(n, 1000); }
      else if (Number.isInteger(n) && n > 0 && n < ALLOWANCE_FACTORS[k].length) out[k] = n;
    }
  return out;
}
/**
 * Excel ve ekran için öneri kalemleri: cevaplar saklıysa ve önerinin kişisel ihtiyaç ile yorgunluk payı etütteki kalemlerle hâlâ
 * aynıysa (kullanıcı kalemleri sonradan değiştirmediyse); değilse boş. Kayıtlı (v1.13 ve önceki) etütte alan olmadığı için boştur.
 */
export function allowanceBreakdown(study) {
  const answers = cleanAllowanceAnswers(study.AllowanceAnswers);
  if (!Object.keys(answers).length) return [];
  const parts = matchingParts(study.AllowanceParts, study.Settings.Allowance);
  // Önce kitaptaki tek sütun, tutmazsa eski etüdün ikinci sütunu (%7)
  for (const second of answers.Personal === PERSONAL_OPTIONS[1] ? [false, true] : [false]) {
    const s = suggestAllowance(answers, second);
    if ((parts.Personal ?? 0) === s.Personal && parts.Fatigue === s.Fatigue) return s.Lines;
  }
  return [];
}

/** Sayısı kural değişikliğiyle değişen onayın kaydı: { By, At, Total }. Total (sn/çevrim) bilinmiyorsa null. C#: Study.PriorApproval. */
export function cleanPriorApproval(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const By = text(v.By, 80), At = isoDate(v.At), Total = typeof v.Total === "number" && Number.isFinite(v.Total) && v.Total > 0 ? v.Total : null;
  return By || At || Total !== null ? { By, At, Total } : null;
}
/**
 * Onaylı etüdün sayısı kural değişikliğiyle değiştiyse "Onaylandı" sessizce kalmaz (C12): durum "reapprove" olur, onaylayan, tarih ve onaylanan
 * sayı PriorApproval'a geçer ve etüt sonradan değişse de kalır. Sayısı aynı kalan onaylı etüde dokunulmaz. Etüt okunurken çağrılır.
 * Onay 1. kuraldan eskiyse etüt sonradan yeni sürümde kaydedilmiş olabilir: onaylayanın gördüğü sayı 0. kuralın sayısıdır. Eski kurallar
 * ayrı sayı veriyorsa hangisinin onaylandığı bilinemez, Total boş kalır. C#: StudyRules.ReviewApproval.
 */
export function reviewApproval(study) {
  if (study.Status !== "approved" || study.StudyType === "sampling" || currentRule(study.Rule)) return study;
  const saved = cleanRule(study.Rule), rules = saved === RULE_UNKNOWN ? [0, 1, 2] : [savedRule(study), ...(study.ApprovedAt && study.ApprovedAt.slice(0, 10) < RULE_1_FROM.slice(0, 10) ? [0] : [])];
  try {
    const now = totalStandard(analyzeSteps(study)).Total?.toFixed(3), old = rules.map((k) => totalStandard(analyzeSteps(study, k)).Total?.toFixed(3));
    if (now === undefined || old.every((v) => v === now)) return study;
    study.PriorApproval = { By: study.ApprovedBy, At: study.ApprovedAt, Total: old[0] !== undefined && old.every((v) => v === old[0]) ? Number(old[0]) : null };
    study.Status = "reapprove"; study.ApprovedBy = ""; study.ApprovedAt = "";
  } catch { /* geçersiz ayar: Analiz ekranı nedeni kendisi söyler */ }
  return study;
}
/**
 * Aynı kodlu kayıtlı etütte olup içe alınan dosyada olmayan yeni alanlar (elle yazılan tekrar, makine payı): dosya eski bir sürümde kaydedilmiş
 * olabilir, o sürüm bu alanları tanımaz ve düşürür. C#: StudyRules.LosesNewFields.
 */
export const losesNewFields = (stored, incoming) => !currentRule(incoming.Rule) &&
  ((cleanStepTimes(stored.StepTimes).size > 0 && cleanStepTimes(incoming.StepTimes).size === 0) || (machineRate(stored.Settings) > 0 && machineRate(incoming.Settings) === 0));

/** Modül, durum ve onay alanları (onaylayan/tarih yalnız onaylı etütte). */
function approval(data) {
  const status = cleanStatus(data.Status);
  return {
    Modules: cleanModules(data.Modules), Status: status,
    ApprovedBy: status === "approved" ? text(data.ApprovedBy, 80) : "",
    ApprovedAt: status === "approved" ? isoDate(data.ApprovedAt) : "",
    PriorApproval: cleanPriorApproval(data.PriorApproval)
  };
}

export function cleanSteps(steps) {
  const out = [];
  if (!Array.isArray(steps)) return out;
  for (const st of steps) {
    const name = typeof st?.Name === "string" ? st.Name.trim().slice(0, 80) : "";
    if (!name || out.some((x) => x.Name === name)) continue;
    const note = text(st.Note, MAX_INFO), station = text(st.Station, 40), idea = text(st.Idea, MAX_INFO);
    const frame = Number(st.FrameMs);
    out.push({
      Name: name, Classification: CLASSES.includes(st.Classification) ? st.Classification : "",
      ...(note ? { Note: note } : {}),
      // v1.8 (isteğe bağlı): tür, istasyon (hat dengeleme), israf türü, iyileştirme fikri, adım karesi (ms)
      ...(WORK_TYPES.includes(st.Type) ? { Type: st.Type } : {}),
      ...(station ? { Station: station } : {}),
      ...(WASTES.includes(st.Waste) ? { Waste: st.Waste } : {}),
      ...(idea ? { Idea: idea } : {}),
      ...(st.FrameMs !== null && st.FrameMs !== undefined && st.FrameMs !== "" && Number.isSafeInteger(frame) && frame >= 0 && frame <= MAX_MS ? { FrameMs: frame } : {}),
      // v2.3: eşzamanlı (iç iş) adım — başka adımların içinde yapılır, operatör süresine eklenmez
      ...(st.Concurrent === true ? { Concurrent: true } : {})
    });
    if (out.length >= MAX_STEPS) break;
  }
  return out;
}

/** v1.8: kayıt başına tempo puanı (%): en az 10, en fazla 300 (karar 19 Aralık 2026); değilse yok. */
export const cleanRating = (v) => (v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) && Number(v) >= 10 && Number(v) <= 300 ? Number(v) : null);

/** v1.8 iş örneklemesi: etüt türü, kategoriler, gözlemler ve hedef mutlak hata (yüzde puanı). */
export const STUDY_TYPES = ["sampling"];
const MAX_SAMPLES = 10000;
export const cleanStudyType = (v) => (STUDY_TYPES.includes(v) ? v : "");
export function cleanCategories(list) {
  return cleanSteps(Array.isArray(list) ? list.map((c) => ({ Name: c?.Name, Classification: c?.Classification })) : [])
    .map((c) => ({ Name: c.Name, Classification: c.Classification }));
}
export function cleanSamples(list) {
  const out = [];
  if (!Array.isArray(list)) return out;
  for (const x of list) {
    const at = Number(x?.AtMs), cat = text(x?.Category, 80), note = text(x?.Note, MAX_INFO);
    if (!Number.isSafeInteger(at) || at < 0 || at > MAX_MS || !cat) continue;
    out.push({ AtMs: at, Category: cat, ...(note ? { Note: note } : {}) });
    if (out.length >= MAX_SAMPLES) break;
  }
  return out;
}
/** v1.9: etüdün amacına göre açık modüller (İyileştirme sekmesi). Alan yoksa (eski etüt) hepsi açık sayılır. */
export const MODULES = ["Balance", "Work", "Ideas", "Cards"];
export const cleanModules = (v) => (Array.isArray(v) ? MODULES.filter((m) => v.includes(m)) : null);
export const hasModule = (study, m) => study.Modules === null || study.Modules === undefined || study.Modules.includes(m);

/** v1.9: etüt durumu: "" taslak, "done" tamamlandı, "approved" onaylandı (onaylayan ve tarih ile), "reapprove" onaylanan sayı yeni hesap kuralıyla değişti. */
export const STATUSES = ["done", "approved", "reapprove"];
export const cleanStatus = (v) => (STATUSES.includes(v) ? v : "");
const isoDate = (v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2})?)?$/.test(v.trim()) ? v.trim() : "");

/**
 * Başka etütten adım listesi: ad, sınıf, tür, bitiş anı, israf, fikir ve istasyon gelir;
 * adım karesi (FrameMs) öteki videoya ait olduğu için gelmez. Ölçümler kopyalanmaz.
 */
export function copySteps(source) {
  return cleanSteps(deriveSteps(source).map(({ FrameMs, ...rest }) => rest));
}

export const cleanSampleError = (v) => (v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) < 50 ? Number(v) : null);

/** Adıma özel tempo (%): en az 10, en fazla 300; geçersizler atılır. */
export function cleanStepPace(value) {
  const out = new Map();
  const entries = value instanceof Map ? [...value.entries()] : value && typeof value === "object" && !Array.isArray(value) ? Object.entries(value) : [];
  for (const [k, v] of entries) {
    const name = typeof k === "string" ? k.trim() : "";
    const n = Number(v);
    if (name && Number.isFinite(n) && n >= 10 && n <= 300) out.set(name, n);
  }
  return out;
}
/** Çevrimde kaç kez: kullanıcının elle yazdığı tekrar sayısı (1-999, tam sayı). Yoksa kayıtlardan sayılır (timesPerCycle). */
export const STEP_TIMES_MAX = 999;
export function cleanStepTimes(value) {
  const out = new Map();
  const entries = value instanceof Map ? [...value.entries()] : value && typeof value === "object" && !Array.isArray(value) ? Object.entries(value) : [];
  for (const [k, v] of entries) {
    const name = typeof k === "string" ? k.trim() : "";
    if (name && Number.isInteger(v) && v >= 1 && v <= STEP_TIMES_MAX) out.set(name, v);
  }
  return out;
}
/** Takt süresi (sn): pozitif sayı ya da null. */
export const cleanTakt = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) < 1e7 && v !== null && v !== "" ? Number(v) : null);
/** Tolerans kalemleri (v1.7, isteğe bağlı): kişisel ihtiyaç, yorgunluk, kaçınılmaz gecikme, diğer.
 * Toplamları ayarlardaki Allowance'a eşittir; Windows yalnız toplamı görür ve aynı sonucu hesaplar. */
export const ALLOWANCE_PARTS = ["Personal", "Fatigue", "Delay", "Other"];
export function cleanAllowanceParts(value) {
  const out = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  for (const k of ALLOWANCE_PARTS) {
    const n = Number(value[k]);
    if (value[k] !== null && value[k] !== "" && Number.isFinite(n) && n > 0 && n < 100) out[k] = n;
  }
  return allowanceSum(out) < 100 ? out : {};
}
/** Kalemlerin toplamı; ondalık kaymasını önlemek için 1e-9'a yuvarlanır. */
export const allowanceSum = (parts) => Math.round(Object.values(parts ?? {}).reduce((s, v) => s + v, 0) * 1e9) / 1e9;
/** Kalemler ancak toplamları ayardaki toleransa eşitse geçerlidir (Windows'ta tolerans değiştirildiyse kalemler düşer). */
export const matchingParts = (parts, allowance) => {
  const clean = cleanAllowanceParts(parts);
  return Object.keys(clean).length && Math.abs(allowanceSum(clean) - allowance) < 1e-6 ? clean : {};
};
const cleanNote = (v) => (typeof v === "string" ? v.trim().slice(0, MAX_INFO) : "");

/** Adım listesi: tanımlıysa o; değilse ölçümlerden ilk görülme sırasıyla, sınıfı en sık kullanılan sınıf. */
export function deriveSteps(study) {
  if (study.Steps?.length) return study.Steps;
  const order = [], classes = new Map();
  for (const o of [...study.Observations].sort((a, b) => a.StartMs - b.StartMs || a.EndMs - b.EndMs)) {
    if (!classes.has(o.Step)) { order.push(o.Step); classes.set(o.Step, new Map()); }
    const m = classes.get(o.Step);
    m.set(o.Classification, (m.get(o.Classification) ?? 0) + 1);
  }
  return order.map((name) => {
    const counts = [...classes.get(name).entries()].filter(([c]) => c).sort((a, b) => b[1] - a[1]);
    return { Name: name, Classification: counts[0]?.[0] ?? "" };
  });
}

/**
 * v2.3 eşzamanlı (iç iş) adımlar: adım listesinde Concurrent işaretli adların kümesi.
 * Bu adımların süresi ölçülür ve ayrı gösterilir; çevrim başına standart süreye, kapasiteye, hat dengelemeye
 * ve standart iş operatör süresine eklenmez. Kayıtları başka kayıtların içinde olabilir (üst üste uyarısı yok).
 */
export const concurrentSteps = (study) => new Set((study?.Steps ?? []).filter((x) => x.Concurrent === true).map((x) => x.Name));
export const isConcurrent = (study, step) => concurrentSteps(study).has(step);

/** Süreç sırası: adım listesindeki sıra, listede olmayanlar ölçümdeki ilk görülme sırasıyla sonda. */
export function stepOrder(study) {
  const names = deriveSteps(study).map((x) => x.Name);
  for (const o of [...study.Observations].sort((a, b) => a.StartMs - b.StartMs || a.EndMs - b.EndMs))
    if (!names.includes(o.Step)) names.push(o.Step);
  return names;
}

/** Analiz satırlarını süreç sırasına dizer (analyzeSteps alfabetik döner; Windows ile eşdeğerlik bozulmasın diye çekirdeğe dokunulmaz). */
export function inProcessOrder(study, rows) {
  const order = stepOrder(study);
  const rank = (step) => { const i = order.indexOf(step); return i < 0 ? order.length : i; };
  return [...rows].sort((a, b) => rank(a.Step) - rank(b.Step));
}

/**
 * Çevrim değişkenliği: ortalama, standart sapma ve ortalamadan %20'den fazla sapan çevrimler.
 * incomplete: yarım kalan çevrimler (incompleteCycles); listede kalır ama ortalamaya ve sapmaya girmez.
 */
export function cycleSpread(cycles, limitPercent = 20, incomplete = []) {
  const skip = new Set(incomplete);
  const values = cycles.filter((c) => !skip.has(c.Cycle)).map((c) => c.Elapsed);
  const n = values.length;
  const mean = n ? values.reduce((s, v) => s + v, 0) / n : null;
  const sd = n > 1 ? Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)) : null;
  return {
    Mean: mean, Deviation: sd, Variation: sd === null || !mean ? null : (sd / mean) * 100, Count: n,
    Rows: cycles.map((c) => {
      if (skip.has(c.Cycle)) return { ...c, DiffPercent: null, Outlier: false, Incomplete: true };
      const diff = mean ? ((c.Elapsed - mean) / mean) * 100 : null;
      return { ...c, DiffPercent: diff, Outlier: diff !== null && n > 2 && Math.abs(diff) > limitPercent, Incomplete: false };
    })
  };
}

/**
 * Yarım kalan son çevrim: her çevrimde yapılan (sıklığı 1) ve önceki bütün çevrimlerde ölçülmüş bir adım
 * son çevrimde yoksa son çevrim yarımdır (ör. video bitti, yalnız ilk adım ölçüldü). En az iki çevrim gerekir;
 * 28 Aralık 2026: adım önceki çevrimlerin yarısından fazlasında görülmüşse (kaydı unutulmuş olabilir) düzenli sayılır; düzenli iki çevrimde bir
 * görülüyorsa (everyOther) sayılmaz: tam olan son çevrim yarım görünmesin. Yalnız son
 * çevrimde ondan sonra gelen hiçbir adım yoksa: video ortasında biten çekimde sondaki adımlar eksik kalır. Karşılaştırılacak tek önceki çevrim
 * varken de aynı koşul aranır (çekim tekrarlanan işin ortasında kesilmişse çevrim sayısı azken de tanınır: üç etiketten biri yapıştırılmış); yoksa ilk çevrimde yapılan ara sıra iş, tam olan ikinci çevrimi yarım gösterirdi. legacy: 7. kural ve öncesi.
 * kapsam dışı ve süresiz kayıtlar sayılmaz. Core/StudyRules.cs › IncompleteCycles ile aynı kural.
 */
export function incompleteCycles(study, cycles = analyzeCycles(study)) {
  return cutEnds(study, cycles.map((c) => c.Cycle), study.Observations.filter((o) => !o.Excluded && o.EndMs > o.StartMs));
}
/**
 * Düzenli iki çevrimde bir: adım her videoda sırayla var, yok, var diye gidiyor (kullanıcı kararı, 28 Aralık 2026: eşik yarı, düzenli sıra ayrıca
 * bölünür). Yarı eşiği tek başına 5 çevrimin 3'ünde görülen bu işi her çevrimde yapılmış sayıyordu. clips: video başına çevrimler; true var, false
 * yok, null bilinmiyor. En az dört çevrim ve videonun sonunda olmayan bir "yok" aranır: sondaki eksik, kesilen çekim de olabilir. Tek çevrimlik
 * video sırayı göstermez, ama iş çevrimlerin üçte ikisinden fazlasındaysa iki çevrimde bir değildir. C#: StudyRules.EveryOther.
 */
export function everyOther(clips) {
  const long = clips.filter((c) => c.length > 1), known = clips.flat().filter((v) => v !== null);
  return long.reduce((n, c) => n + c.length, 0) >= 4 && known.filter(Boolean).length * 3 <= known.length * 2 && long.some((c) => c.slice(0, -1).includes(false)) &&
    long.every((c) => [0, 1].some((phase) => c.every((v, i) => v === null || v === (i % 2 === phase))));
}
const groupByClip = (cycles, clipOfCycle) => { // Map.groupBy eski tarayıcılarda yok
  const m = new Map();
  for (const c of cycles) { const v = clipOfCycle.get(c); if (!m.has(v)) m.set(v, []); m.get(v).push(c); }
  return [...m.values()];
};
function cutEnds(study, cycles, rows, legacy = false) {
  if (cycles.length < 2) return [];
  const firstOf = new Map(cycles.map((c) => [c, new Map()])); // çevrim → adım → adımın o çevrimdeki ilk anı
  for (const o of rows) { const m = firstOf.get(o.Cycle); if (m && !(m.get(o.Step) <= o.StartMs)) m.set(o.Step, o.StartMs); }
  // Her videonun son çevrimi yarım kalmış olabilir (tek videoda yalnız son çevrim).
  const lastOf = new Map(), clipOfCycle = new Map();
  for (const o of rows) clipOfCycle.set(o.Cycle, clipOf(o.StartMs));
  for (const c of cycles) lastOf.set(clipOfCycle.get(c), c);
  const ends = [...lastOf.values()], earlier = cycles.filter((c) => !ends.includes(c)).map((c) => firstOf.get(c)), n = earlier.length;
  if (!n) return [];
  const seen = new Map();
  for (const m of earlier) for (const step of m.keys()) if (Math.max(1, study.Frequency?.get(step) ?? 1) === 1) seen.set(step, (seen.get(step) ?? 0) + 1);
  // t, s'den sonra mı başlıyor: ikisinin birlikte görüldüğü önceki çevrimlerin çoğunda
  const after = (t, step) => { const both = earlier.filter((m) => m.has(t) && m.has(step)); return both.filter((m) => m.get(t) > m.get(step)).length * 2 > both.length; };
  const byClip = groupByClip(cycles, clipOfCycle), regular = (step) => everyOther(byClip.map((l) => l.map((c) => firstOf.get(c).has(step))));
  // Tekrarlanan işin ortasında kesilme: çevrimin son işi önceki bütün çevrimlerde hep aynı sayıda, burada daha az yapılmış
  const done = study.Observations.filter((o) => o.EndMs > o.StartMs && ["", "unreliable"].includes(recordMark(o)));
  const cutInRepeat = (cycle) => {
    const own = done.filter((o) => o.Cycle === cycle), last = own.reduce((a, o) => (a && a.StartMs >= o.StartMs ? a : o), null)?.Step;
    const times = cycles.filter((c) => !ends.includes(c)).map((c) => done.filter((o) => o.Cycle === c && o.Step === last).length);
    return n > 1 && times.every((v) => v === times[0]) && own.filter((o) => o.Step === last).length < times[0];
  };
  return ends.filter((cycle) => [...seen].some(([step, k]) => {
    const here = firstOf.get(cycle);
    if (here.has(step) || (legacy ? k < n : !(k * 2 > n && !regular(step)) && !cutInRepeat(cycle))) return false;
    return legacy || (k === n && n > 1) || ![...here.keys()].some((t) => after(t, step));
  })).sort((x, y) => x - y);
}

/**
 * Yarıda kesilen çevrimler: incompleteCycles ile aynı kural, ama süresi güvenilmez kayıtta iş yapılmıştır, eksik sayılmaz.
 * Bu çevrimde bir işin kaç kez yapıldığı bilinmez; tekrar ortalamasına girmez (timesPerCycle). C#: StudyRules.CutCycles.
 */
export function cutCycles(study, legacy = false) {
  const rows = study.Observations.filter((o) => o.EndMs > o.StartMs && ["", "unreliable"].includes(recordMark(o)));
  return new Set(cutEnds(study, [...new Set(rows.map((o) => o.Cycle))].sort((a, b) => a - b), rows, legacy));
}

/**
 * Ölçüm ekranındaki "kaç tam çevrim ölçtünüz" sayısı. Tek çevrim varken onu karşılaştıracak önceki çevrim yoktur;
 * tanımlı adımlardan biri ölçülmediyse çevrim henüz tam değildir (üç adımın ilki bitince "1 tam çevrim" yazıyordu,
 * 23 Aralık 2026). Core/StudyRules.cs › FullCycles ile aynı kural.
 */
export function fullCycles(study) {
  const n = studyCycleSpread(study).Count;
  if (n !== 1) return n;
  const measured = new Set(study.Observations.filter((o) => !o.Excluded && o.EndMs > o.StartMs).map((o) => o.Step));
  const every = (step) => Math.max(1, study.Frequency?.has(step) ? study.Frequency.get(step) : 1);
  return (study.Steps ?? []).some((s) => every(s.Name) === 1 && !measured.has(s.Name)) ? 0 : 1;
}

/** Etüdün çevrim değişkenliği: yarım kalan son çevrim ortalamanın dışında. */
export function studyCycleSpread(study, limitPercent = 20) {
  const cycles = analyzeCycles(study);
  return cycleSpread(cycles, limitPercent, incompleteCycles(study, cycles));
}

/** Yeterlilik sayımı: yetersiz ve hesaplanamayan (ölçümü olan) adımlar. Liste, Analiz ve Excel aynı sayımı kullanır. */
export function sufficiencyCounts(rows) {
  return {
    Insufficient: rows.filter((r) => r.Sufficiency === "Yetersiz").length,
    NotComputable: rows.filter((r) => r.Sufficiency === "Hesaplanamıyor" && r.Count > 0).length
  };
}

/**
 * Onaydan önce sorulacak adımlar: istatistiksel olarak yetersiz (Required: hedef hataya ulaşmak için yaklaşık gözlem)
 * ve hesaplanamayan (ölçümü olan) adımlar; sufficiencyCounts ile aynı sayım. Boşsa onay sorusuz yapılır.
 */
export function approvalIssues(study) {
  if (!study.Observations.length) return [];
  return analyzeSteps(study).flatMap((r) =>
    r.Sufficiency === "Yetersiz" ? [{ Step: r.Step, Kind: "insufficient", Count: r.Count, Required: requiredObservations(r, study.Settings) }]
      : r.Sufficiency === "Hesaplanamıyor" && r.Count > 0 ? [{ Step: r.Step, Kind: "na", Count: r.Count, Required: null }] : []);
}
/** Onaylayan adı (kırpılmış, en çok 80 karakter); onaylı durum boş adla kaydedilmez. */
export const approverName = (value) => String(value ?? "").trim().slice(0, 80);

/**
 * v2.3 (C12): onaylı etütte standart süreyi etkileyen değişikliğin türleri. Arayüz değişiklikten önce bir kez sorar;
 * onaylanırsa revokeApproval çağrılır. Windows: StudyRules.UnapproveReasons (aynı sıra).
 */
export const UNAPPROVE_REASONS = ["measure", "recordAdd", "recordEdit", "recordDelete", "excluded", "step", "settings", "allowance"];
/** Onay kaldırma kaydının başı (iki dilde); not sınıra gelince önce en eski bu kayıtlar atılır. */
export const UNAPPROVE_PREFIXES = ["Onay kaldırıldı:", "Approval removed:"];
const NOTE_SEP = " | ";

/**
 * Etüt notuna onay kaldırma kaydı ekler; not 200 karakteri geçmez. Sığmazsa önce en eski onay kaldırma kayıtları,
 * yine sığmazsa kullanıcının notunun sonu ("…" ile) kısaltılır; yeni kayıt her zaman tam kalır.
 */
export function appendApprovalNote(note, entry) {
  const add = String(entry ?? "").trim().slice(0, MAX_INFO);
  let parts = String(note ?? "").trim() ? String(note).trim().split(NOTE_SEP) : [];
  const len = () => [...parts, add].join(NOTE_SEP).length;
  while (len() > MAX_INFO) {
    const i = parts.findIndex((p) => UNAPPROVE_PREFIXES.some((x) => p.trim().startsWith(x)));
    if (i < 0) break;
    parts.splice(i, 1);
  }
  if (len() > MAX_INFO) {
    const room = MAX_INFO - add.length - NOTE_SEP.length - 1;
    const user = parts.join(NOTE_SEP);
    parts = room > 0 ? [user.slice(0, room).trimEnd() + "…"] : [];
  }
  return [...parts, add].join(NOTE_SEP);
}

/**
 * C12: onayı kaldırır. Durum Taslak'a döner, onaylayan ve onay tarihi boşalır, kayıt etüt notuna (Info.Note) düşer;
 * böylece Excel'de ve pakette görünür. Etüt onaylı değilse hiçbir şey yapmaz ve false döner.
 */
export function revokeApproval(study, entry) {
  if (cleanStatus(study.Status) !== "approved") return false;
  study.Status = "";
  study.ApprovedBy = "";
  study.ApprovedAt = "";
  study.Info = { ...cleanInfo(study.Info), Note: appendApprovalNote(study.Info?.Note, entry) };
  return true;
}

/** Konumu kapsayan kayıt (başlangıç dahil, bitiş hariç); yoksa null. */
export const recordAt = (observations, ms, skip = new Set()) => observations.find((o) => !skip.has(o.Step) && o.StartMs <= ms && ms < o.EndMs) ?? null;
/** (a, b) aralığıyla çakışan, en erken başlayan kayıt; uç uca değen kayıt çakışmaz. Yoksa null.
 * skip: bu adımların kayıtları sayılmaz (v2.3: eşzamanlı adımlar başka kayıtların içinde olabilir). */
export const overlappingRecord = (observations, a, b, skip = new Set()) =>
  [...observations].sort((x, y) => x.StartMs - y.StartMs).find((o) => !skip.has(o.Step) && o.StartMs < b && o.EndMs > a) ?? null;

/** İşaretli kayıtların süresi (ms), adımları (ilk görülme sırasıyla) ve ölçülen bütün sürenin toplamı (ms). */
function markedTime(study, mark) {
  let ms = 0, all = 0;
  const steps = [];
  for (const o of study.Observations) {
    if (!(o.EndMs > o.StartMs)) continue;
    all += o.EndMs - o.StartMs;
    if (recordMark(o) !== mark) continue;
    ms += o.EndMs - o.StartMs;
    if (!steps.includes(o.Step)) steps.push(o.Step);
  }
  return { Ms: ms, AllMs: all, Steps: steps };
}
/** Gözlenen kayıp: standart süreye girmez, sınıf paylarında NVA sayılır. */
export const lossTime = (study) => markedTime(study, "loss");
/** Ölçüm hatası diye çıkarılan süre: hiçbir hesaba girmez, ayrıca yazılır. */
export const errorTime = (study) => markedTime(study, "error");
/** İş yapıldı ama süresi güvenilmez: süresi hiçbir hesaba girmez, ayrıca yazılır. */
export const unreliableTime = (study) => markedTime(study, "unreliable");

/**
 * Toplamı %100 olan paylar ekranda da 100 etsin: hepsi aşağı yuvarlanır, kalan birimler kesri en büyük olana verilir
 * (eşitlikte listede önce gelene). Yalnız gösterim içindir; hesap ve Excel yuvarlanmamış değeri kullanır. Windows: StudyRules.RoundShares.
 */
export function roundShares(values, digits = 0) {
  const k = 10 ** digits, low = values.map((v) => Math.floor(v * k + 1e-7));
  let left = Math.round(values.reduce((a, b) => a + b, 0) * k) - low.reduce((a, b) => a + b, 0);
  const order = values.map((v, i) => ({ i, rest: Math.round((v * k - low[i]) * 1e6) })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of order) { if (left <= 0) break; low[i]++; left--; }
  return low.map((v) => v / k);
}

/**
 * Ölçülen sürenin sınıflara dağılımı (ms): hata ve süresi güvenilmez hariç; kayıp NVA sayılır. Sınıfsız = "".
 * v1.13.4 / Windows v2.5.3: paylar zaman çizelgesinden hesaplanır; aynı an iki kez sayılmaz. Eşzamanlı (iç iş) adımın
 * kaydı başka bir kaydın (ev sahibi) içine düşen kısmıyla ev sahibinin sınıfında zaten sayılmıştır; yalnız dışarıda kalan
 * kısmı kendi sınıfına eklenir. İçeride kalan süre ConcurrentMs olarak ayrıca döner. VA/SVA/NVA bir zaman diliminin hangi
 * kısmının değer kattığını gösterir (Hines, P. & Rich, N. (1997). The seven value stream mapping tools. IJOPM 17(1), 46–64);
 * aynı dilim iki sınıfa yazılırsa oran bozulur. Core/StudyRules.cs › ClassShares ile aynı kural.
 */
export function classShares(study) {
  const out = { VA: 0, SVA: 0, NVA: 0, "": 0 };
  const inner = concurrentSteps(study);
  const counted = study.Observations.filter((o) => ["", "loss"].includes(recordMark(o)) && o.EndMs > o.StartMs);
  // Eşzamanlı olmayan kayıtların birleşimi (sıralı, örtüşmeyen aralıklar).
  const union = [];
  for (const o of counted.filter((x) => !inner.has(x.Step)).sort((a, b) => a.StartMs - b.StartMs || a.EndMs - b.EndMs)) {
    const last = union.at(-1);
    if (last && o.StartMs <= last[1]) last[1] = Math.max(last[1], o.EndMs);
    else union.push([o.StartMs, o.EndMs]);
  }
  let all = 0, concurrent = 0;
  for (const o of counted) {
    let ms = o.EndMs - o.StartMs;
    if (inner.has(o.Step)) {
      const covered = union.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, o.EndMs) - Math.max(a, o.StartMs)), 0);
      concurrent += covered;
      ms -= covered;
    }
    out[recordMark(o) === "loss" ? "NVA" : o.Classification] += ms;
    all += ms;
  }
  return { ByClass: out, AllMs: all, ConcurrentMs: concurrent };
}

/** Bir adımın kayıp olarak işaretlenmiş kayıtlarının toplam süresi (sn); yoksa null. */
export function stepLossSeconds(study, step) {
  const ms = study.Observations.filter((o) => o.Step === step && recordMark(o) === "loss" && o.EndMs > o.StartMs).reduce((s, o) => s + (o.EndMs - o.StartMs), 0);
  return ms > 0 ? ms / 1000 : null;
}

/**
 * İlk video adı (inceleme C51): etüde farklı adlı bir video bağlanınca, ilk beklenen ad kaybolmasın diye saklanır.
 * Yalnız dosya adı, en çok 260 karakter; bugünkü adla aynıysa boş.
 */
export const cleanOriginalVideoName = (value, current = "") => {
  const name = typeof value === "string" ? fileName(value.trim()).slice(0, 260) : "";
  return name && name !== current ? name : "";
};

/** Videoyu yeniden bağlarken ilk adı korur: ilk farklı bağlamada eski ad saklanır, ilk ada dönülünce silinir. */
export function relinkVideoName(study, pickedName) {
  const before = videoLabel(study);
  const original = study.OriginalVideoName || (before && before !== pickedName ? before : "");
  study.Video = pickedName;
  study.OriginalVideoName = cleanOriginalVideoName(original, pickedName);
  return study;
}

/** Kayıt düzeltmede izin verilen en büyük çevrim: şu ana kadarki en büyük çevrim + 1. */
export const editableCycleMax = (observations) => Math.max(0, ...observations.map((o) => o.Cycle)) + 1;

/** Kullanılmayan etüt kodu: "PW-03" → "PW-03 (2)", "PW-03 (3)"… (içe almada "ikisini de tut"). */
export function freeCode(code, studies) {
  const used = new Set(studies.map((s) => s.Code));
  let i = 2;
  while (used.has(`${code} (${i})`)) i++;
  return `${code} (${i})`;
}

/**
 * Analiz ayarlarında ilk geçersiz alan: { field, key } (field: ayar adı, key: i18n anahtarı); hepsi geçerliyse null.
 * validateSettings ile aynı sınırlar; arayüz hangi alanın yanlış olduğunu işaretlemek için kullanır.
 */
export function settingsFieldError(s) {
  if (!(Number.isFinite(s.Confidence) && s.Confidence > 0 && s.Confidence < 100)) return { field: "Confidence", key: "set.err.confidence" };
  if (!(Number.isFinite(s.TargetError) && s.TargetError > 0)) return { field: "TargetError", key: "set.err.target" };
  if (!paceValid(s.Pace)) return { field: "Pace", key: "set.err.pace" };
  if (!(Number.isFinite(s.Allowance) && s.Allowance >= 0 && s.Allowance < 100)) return { field: "Allowance", key: "set.err.allowance" };
  if (!(Number.isInteger(s.GroupMs) && s.GroupMs > 0)) return { field: "GroupMs", key: "int.invalid" };
  return null;
}

/** Konum metni → ms: "d:ss,SSS", "s:dd:ss.SSS" ya da saniye ("24,5"). Geçersizse ValidationError. */
export function parseTime(text, name) {
  const bad = () => new ValidationError(`${name} geçerli bir konum olmalı.`, "msg.timeInvalid", { name });
  const parts = String(text).trim().split(":");
  if (parts.length > 3 || parts.some((p) => p.trim() === "")) throw bad();
  let sec;
  try { sec = parseNumber(parts.pop(), name); } catch { throw bad(); }
  const units = parts.map((p) => (/^\d+$/.test(p.trim()) ? Number(p) : NaN));
  if (units.some(Number.isNaN) || sec < 0 || (units.length && (sec >= 60 || units.slice(1).some((m) => m >= 60)))) throw bad();
  return Math.round((units.reduce((acc, v) => acc * 60 + v, 0) * 60 + sec) * 1000);
}

/** Ekranda yazılan üç basamaklı sayı. Önce 15 anlamlı basamağa indirilir: 13,8395 kayan noktada 13,839499999999999 kalınca web 13,839, Windows 13,840 yazıyordu. C#: StudyRules.Shown. */
export const shown = (v) => Number(Number(v.toPrecision(15)).toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 3 }));
/**
 * Toplamın iş ve bekleme kısmı, ekranda yazıldığı gibi üç basamakla: Work + Waiting = ekrandaki toplam (bekleme ve toplam yuvarlanır, iş farktır).
 * Türü "Bekleme" olan adım yoksa null. Eşzamanlı iş toplamda olmadığı için burada da yoktur. C#: StudyRules.SplitTotal.
 */
export function splitTotal(rows) {
  const total = totalStandard(rows).Total, waiting = rows.filter((r) => r.Waiting && !r.Concurrent && r.Contribution !== null);
  if (total === null || !waiting.length) return null;
  const w = shown(waiting.reduce((s, r) => s + r.Contribution, 0));
  return { Work: shown(shown(total) - w), Waiting: w };
}
/**
 * Çevrim başına standart süre (katkıların toplamı) ve eksik adım var mı.
 * Eşzamanlı (iç iş) adımlar toplama girmez; katkıları Concurrent olarak ayrıca döner (yoksa null).
 */
export function totalStandard(rows) {
  const own = rows.filter((r) => !r.Concurrent);
  const withStd = own.filter((r) => r.Contribution !== null);
  const inner = rows.filter((r) => r.Concurrent && r.Contribution !== null);
  return {
    // 3. kural: makine adımının içindeki iş makineden uzunsa aşan süre çevrime eklenir (markOverrun)
    Total: withStd.length ? withStd.reduce((s, r) => s + r.Contribution + (r.Overrun ?? 0), 0) : null,
    Overrun: withStd.reduce((s, r) => s + (r.Overrun ?? 0), 0),
    Incomplete: own.some((r) => r.Contribution === null && r.Count > 0),
    Concurrent: inner.length ? inner.reduce((s, r) => s + r.Contribution, 0) : null
  };
}

/**
 * Önce / sonra karşılaştırması: adımlar ada göre eşleşir (büyük/küçük harf ve boşluk önemsiz; KIL ile KİL ayrı adımdır).
 * Fark = sonra − önce; yüzde önceye göre. Yalnız birinde olan adım da listelenir.
 */
export function compareStudies(before, after) {
  const a = analyzeSteps(before), b = analyzeSteps(after);
  // Önce ölçülen adımlar: aynı etütte ölçülmüş iki yazım tek satıra düşüp kaybolmaz
  const key = nameKeys([a.map((r) => r.Step), b.map((r) => r.Step), stepOrder(before), stepOrder(after)], true);
  const rows = [];
  for (const name of [...stepOrder(before), ...stepOrder(after)]) {
    if (rows.some((r) => key(r.Step) === key(name))) continue;
    const x = a.find((r) => key(r.Step) === key(name)) ?? null, y = b.find((r) => key(r.Step) === key(name)) ?? null;
    if (!x && !y) continue;
    const before_ = x?.Contribution ?? null, after_ = y?.Contribution ?? null;
    rows.push({
      Step: name, Before: before_, After: after_,
      Diff: before_ !== null && after_ !== null ? after_ - before_ : null,
      DiffPercent: before_ && after_ !== null ? ((after_ - before_) / before_) * 100 : null
    });
  }
  const tb = totalStandard(a).Total, ta = totalStandard(b).Total;
  return {
    // Common: iki etütte de standardı olan adım sayısı; 0 ise toplam farkı anlamsızdır (arayüz uyarır).
    Rows: rows, Before: tb, After: ta, Common: rows.filter((r) => r.Before !== null && r.After !== null).length,
    Diff: tb !== null && ta !== null ? ta - tb : null,
    DiffPercent: tb && ta !== null ? ((ta - tb) / tb) * 100 : null
  };
}

/**
 * İki gözlemci karşılaştırması (ölçüm tutarlılığı): aynı videoyu iki kişi bağımsız ölçer.
 * Adımlar ada göre, ölçümler çevrim numarası ve çevrim içindeki sırayla eşleşir. Her adım için iki kişinin
 * ortalama süresi, süre farkı (%), başlangıç ve bitiş anı farkı (ortalama mutlak, sn) ve eşleşmeyen ölçüm sayısı.
 * Sınır: başlangıç ya da bitişte ortalama mutlak fark tolMs'yi ya da süre farkı tolPct'yi aşarsa adım "check" olur.
 * Tanım: sürekli zamanlamada adım, önceki adımın bitiş anında başlar ve kendi bitiş anında (adım notu) biter.
 * Excluded ve süresi sıfır olan ölçümler dışarıda kalır. Windows karşılığı Core/Observers.cs; ortak örnekler Shared/ek-alanlar.json.
 */
export function observerAgreement(a, b, { tolMs = 500, tolPct = 5 } = {}) {
  const key = nameKeys([stepOrder(a), stepOrder(b)]);
  const valid = (study) => study.Observations.filter((o) => !o.Excluded && o.EndMs > o.StartMs)
    .sort((x, y) => x.StartMs - y.StartMs || x.EndMs - y.EndMs);
  const index = (study) => {
    const m = new Map(), seen = new Map();
    for (const o of valid(study)) {
      const k = key(o.Step) + "|" + (o.Cycle ?? 1), i = seen.get(k) ?? 0;
      seen.set(k, i + 1);
      m.set(k + "#" + i, o);
    }
    return m;
  };
  const ia = index(a), ib = index(b);
  const defs = (study) => {
    const list = deriveSteps(study), out = new Map();
    list.forEach((st, i) => out.set(key(st.Name), { End: st.Note ?? "", Start: i === 0 ? null : (list[i - 1].Note ?? ""), Prev: i === 0 ? null : list[i - 1].Name }));
    return out;
  };
  const da = defs(a), db = defs(b);
  const mean = (v) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : null);
  const rows = [];
  for (const name of [...stepOrder(a), ...stepOrder(b)]) {
    const k = key(name);
    if (rows.some((r) => key(r.Step) === k)) continue;
    const pa = [...ia].filter(([x]) => x.startsWith(k + "|")), pb = [...ib].filter(([x]) => x.startsWith(k + "|"));
    if (!pa.length && !pb.length) continue;
    const pairs = pa.filter(([x]) => ib.has(x)).map(([x, o]) => [o, ib.get(x)]);
    const durA = mean(pa.map(([, o]) => (o.EndMs - o.StartMs) / 1000)), durB = mean(pb.map(([, o]) => (o.EndMs - o.StartMs) / 1000));
    const startDiff = mean(pairs.map(([x, y]) => Math.abs(y.StartMs - x.StartMs) / 1000));
    const endDiff = mean(pairs.map(([x, y]) => Math.abs(y.EndMs - x.EndMs) / 1000));
    const startSigned = mean(pairs.map(([x, y]) => (y.StartMs - x.StartMs) / 1000));
    const endSigned = mean(pairs.map(([x, y]) => (y.EndMs - x.EndMs) / 1000));
    const diffPct = durA && durB !== null ? ((durB - durA) / durA) * 100 : null;
    const unmatched = pa.length + pb.length - 2 * pairs.length;
    const reasons = [];
    if (startDiff !== null && startDiff * 1000 > tolMs) reasons.push("start");
    if (endDiff !== null && endDiff * 1000 > tolMs) reasons.push("end");
    if (diffPct !== null && Math.abs(diffPct) > tolPct) reasons.push("duration");
    if (unmatched > 0) reasons.push("unmatched");
    if (!pairs.length) reasons.push("nopair");
    const x = da.get(k), y = db.get(k);
    rows.push({
      Step: name, CountA: pa.length, CountB: pb.length, Pairs: pairs.length, Unmatched: unmatched,
      MeanA: durA, MeanB: durB, DiffPercent: diffPct,
      StartDiff: startDiff, EndDiff: endDiff, StartSigned: startSigned, EndSigned: endSigned,
      Status: reasons.length ? "check" : "ok", Reasons: reasons,
      Definition: {
        Prev: x?.Prev ?? y?.Prev ?? null,
        StartA: x ? x.Start : null, StartB: y ? y.Start : null,
        EndA: x ? x.End : null, EndB: y ? y.End : null,
        Same: (x?.End ?? "") === (y?.End ?? "") && (x?.Start ?? "") === (y?.Start ?? "")
      }
    });
  }
  const paired = rows.filter((r) => r.Pairs);
  return {
    Rows: rows,
    SameVideo: (a.ExpectedVideoName || videoLabel(a)) === (b.ExpectedVideoName || videoLabel(b)),
    Checked: rows.filter((r) => r.Status === "check").length,
    MeanBoundary: paired.length ? mean(paired.flatMap((r) => [r.StartDiff, r.EndDiff])) : null,
    TolMs: tolMs, TolPct: tolPct
  };
}

export const seconds = (row) => (row.EndMs - row.StartMs) / 1000;
export const videoLabel = (study) => (study.Video.length > 0 ? fileName(study.Video) : study.ExpectedVideoName);

export function validateSettings(s) {
  const finite = Number.isFinite;
  if (!finite(s.Confidence) || s.Confidence <= 0 || s.Confidence >= 100 ||
      !finite(s.TargetError) || s.TargetError <= 0 || !paceValid(s.Pace) ||
      !finite(s.Allowance) || s.Allowance < 0 || s.Allowance >= 100 ||
      !Number.isInteger(s.GroupMs) || s.GroupMs <= 0)
    throw new ValidationError("Güven 0–100 arasında, tempo %10–%300 arasında, hedef hata pozitif, tolerans %0–%100 aralığında (%100 hariç) ve grup hassasiyeti pozitif olmalı.", "settings.invalid");
}

// ---------------------------------------------------------------- Student-t

function lnGamma(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, t = x + 5.5;
  t -= (x + 0.5) * Math.log(t);
  let s = 1.000000000190015;
  for (const ci of c) s += ci / ++y;
  return -t + Math.log(2.5066282746310005 * s / x);
}

function betaContinuedFraction(a, b, x) {
  const tiny = 1e-300;
  const qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < tiny) d = tiny;
  d = 1 / d;
  let h = d;
  for (let m = 1; m < 500; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return h;
}

function incompleteBeta(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? bt * betaContinuedFraction(a, b, x) / a : 1 - bt * betaContinuedFraction(b, a, 1 - x) / b;
}

function studentCdf(t, df) {
  const p = 0.5 * incompleteBeta(df / 2, 0.5, df / (df + t * t));
  return t > 0 ? 1 - p : p;
}

const tCache = new Map();
/** MathNet StudentT.InvCDF(0, 1, df, p) karşılığı; ikiye bölme ile 1e-12 göreli hassasiyet. */
export function studentInv(df, p) {
  const key = df + "|" + p;
  if (tCache.has(key)) return tCache.get(key);
  let lo = -1e4, hi = 1e4;
  for (let k = 0; k < 300; k++) {
    const mid = (lo + hi) / 2;
    if (studentCdf(mid, df) < p) lo = mid; else hi = mid;
  }
  const value = (lo + hi) / 2;
  tCache.set(key, value);
  return value;
}

// ---------------------------------------------------------------- analiz

const collator = new Intl.Collator("tr");

/** Adım, geçtiği çevrimde ortalama kaç kez yapılıyor? (3 kez "Etiketle" → 3).
 * Tek çevrimde de kayıt sayısı kadar yapılmış sayılır (saha kararı, 28 Aralık 2026; öncesinde bir kez sayılırdı: single). Aynı iş yalnız
 * örnek olsun diye birkaç kez ölçüldüyse kullanıcı sayıyı elle yazar (Study.StepTimes).
 * 23 Aralık 2026: katkı standart ÷ N idi; bir çevrimde üç kez yapılan adım standart süreye bir kez giriyordu (7 sn yerine 3 sn).
 * 27 Aralık 2026: "Süresi güvenilmez" (unreliable) kayıtta iş yapılmıştır: ortalamaya girmez, sayıya girer. "Ölçüm hatası" (yanlış basıldı) ve
 * "Kayıp" (araya giren bekleme) adımın yapılması değildir, sayıya da girmez. Güvenilmez kaydı olmayan adımda hesap eskisiyle birebir aynıdır.
 * Bütün kayıtları güvenilmez çevrim: iş o çevrimde bitmişse kayıtlar sayılır. Bitip bitmediği bilinmiyorsa (openCycles, ya da adımın o
 * çevrimde kaybı da var) öteki çevrimler hep aynı sayıyı veriyorsa o sayı kalır; vermiyorsa tahmin edilmez: yalnız geçerli kayıtlardan
 * gelen değer alınır, "çevrim sayılır" ve "sayılmaz" okumalarının dışındaysa yakın olanına çekilir ve o çevrimler Unsure ile bildirilir.
 * Yarıda kesilen son çevrim (cutCycles) sayıya girmez: tekrarlanan iş orada ortasında kalmış olabilir (üç etiketten biri yapıştırılmışken video
 * bitti). Süresi ortalamaya girer. Adım yalnız o çevrimde ölçüldüyse eldeki tek sayı odur.
 * Geçerli kaydı olan tek çevrim varsa tekrar ancak öteki çevrimler aynı sayıyı veriyorsa kabul edilir. C#: Analysis.TimesPerCycle. */
function timesPerCycle(group, valid, single, open) {
  const sure = (Times) => ({ Times, Unsure: [] });
  if (!valid.length) return sure(1);
  if (!group.some((x) => recordMark(x) === "unreliable" && x.EndMs > x.StartMs)) return sure(single ? 1 : valid.length / new Set(valid.map((x) => x.Cycle)).size);
  const cycles = new Map();
  for (const x of group) {
    const mark = recordMark(x);
    if (x.EndMs <= x.StartMs || mark === "error") continue;
    if (!cycles.has(x.Cycle)) cycles.set(x.Cycle, { Id: x.Cycle, Valid: 0, All: 0, Loss: false });
    const c = cycles.get(x.Cycle);
    if (mark === "loss") c.Loss = true; else { c.All++; if (!mark) c.Valid++; }
  }
  const seen = [...cycles.values()].filter((c) => c.All > 0), used = seen.filter((c) => c.Valid > 0);
  const sum = (list, f) => list.reduce((t, c) => t + c[f], 0), ids = (list) => list.map((c) => c.Id).sort((a, b) => a - b);
  const steady = (list) => list.every((c) => c.All === list[0].All);
  if (single) return seen.length < 2 ? sure(1) : steady(seen) ? sure(seen[0].All) : { Times: 1, Unsure: ids(seen.filter((c) => c.Valid === 0)) };
  const isOpen = open(), unknown = seen.filter((c) => c.Valid === 0 && (c.Loss || isOpen.has(c.Id))), known = seen.filter((c) => !unknown.includes(c));
  const without = sum(known, "All") / known.length;
  if (sum(known, "All") * seen.length === sum(seen, "All") * known.length) return sure(without);
  if (known.length > 1 && steady(known) && unknown.every((c) => c.All <= known[0].All)) return sure(without);
  const withAll = sum(seen, "All") / seen.length, old = sum(used, "Valid") / used.length;
  return { Times: Math.min(Math.max(without, withAll), Math.max(Math.min(without, withAll), old)), Unsure: ids(unknown) };
}
/** Yarım kalmış olabilecek çevrimler: etüdün son çevrimi ve öteki bütün çevrimlerde geçen bir adımın hiç geçmediği çevrim. Yanlış basılan kayıt sayılmaz. */
export function openCycles(rows) {
  const steps = new Map(), all = new Set();
  for (const x of rows) {
    if (x.EndMs <= x.StartMs || recordMark(x) === "error") continue;
    all.add(x.Cycle);
    if (!steps.has(x.Step)) steps.set(x.Step, new Set());
    steps.get(x.Step).add(x.Cycle);
  }
  let last = null;
  for (const c of all) if (last === null || c > last) last = c;
  const open = new Set(last === null ? [] : [last]);
  for (const seen of steps.values()) if (seen.size === all.size - 1) for (const c of all) if (!seen.has(c)) open.add(c);
  return open;
}
/** Tekrarı kesin olmayan adımlar, çevrim numarasıyla: "Koli al (çevrim 3, 10)". Yoksa boş. C#: StepResult.UnsureText. */
export const unsureSteps = (rows, cycleWord) => rows.filter((r) => r.UnsureCycles.length).map((r) => `${r.Step} (${cycleWord} ${r.UnsureCycles.join(", ")})`).join(", ");
/** "Her N çevrim" hücresi: 1, 5, kayıtlardan bulunduysa kesirli olabilir (3 çevrimin 2'si: 1,5); çevrimde birden çoksa "1 (×3)". */
export const everyText = (r, lang = "tr") => {
  const n = (v) => v.toLocaleString(lang === "en" ? "en-GB" : "tr-TR", { maximumFractionDigits: 2, useGrouping: false });
  return r.Times > 1 ? `${n(r.Every)} (×${n(r.Times)})` : n(r.Every);
};
/**
 * Adım tam çevrimlerin kaçında görüldü (saha kararı, 28 Aralık 2026). Hepsindeyse null. Sıklık elle yazılmadıysa: "assumed" çoğunda (yarıdan
 * fazlasında) görüldü, kaydı unutulmuş sayılır, bölünmez; "two" en çok iki çevrim var, sıklık anlaşılamaz, bölünmez; "split" en çok yarısında ya da düzenli iki çevrimde bir (everyOther) görüldü, süresi görüldüğü çevrim oranına
 * bölünür. Elle yazıldıysa o geçerlidir: "manual"; 1 yazılı ama çevrimlerin en çok yarısında görülüyorsa "one" (eski sürüm 1'i kendiliğinden yazardı).
 * Süresi güvenilmez kayıtta iş yapılmıştır, görülmüş sayılır. Adımın yalnız "ölçüm hatası" ya da "kayıp" kaydı olan çevrimde yapılıp yapılmadığı
 * bilinmez: orana hiç girmez. full: yarıda kesilenler dışındaki çevrimler, cut: yarıda kesilenler. Karşılaştıracak tam çevrim kalmadığında da ne
 * yapıldığı söylenir, hesap değişmez: her videoda iki çevrim var ve ikincisi yarım sayıldıysa "two"; adım yalnız yarım çevrimde görüldüyse "cut". C#: Analysis.SeenIn.
 */
function seenIn(group, full, cut, written, clips) {
  const done = new Set(), unknown = new Set(), inCut = new Set();
  for (const x of group) {
    if (x.EndMs <= x.StartMs) continue;
    const did = ["", "unreliable"].includes(recordMark(x));
    if (full.has(x.Cycle)) (did ? done : unknown).add(x.Cycle);
    else if (did && cut.has(x.Cycle)) inCut.add(x.Cycle);
  }
  for (const c of done) unknown.delete(c);
  const Seen = done.size, OutOf = full.size - unknown.size, most = Seen * 2 > OutOf && !everyOther(clips.map((l) => l.map((c) => (done.has(c) ? true : unknown.has(c) ? null : false)))), total = full.size + cut.size;
  if (!Seen && inCut.size && OutOf) return { Seen: inCut.size, OutOf: total, As: written > 1 ? "manual" : written ? "one" : "cut" };
  if (Seen && Seen === full.size && cut.size === full.size && !inCut.size && !(written > 1)) return { Seen, OutOf: total, As: written ? "one" : "two" };
  if (!Seen || Seen >= OutOf) return null;
  const As = written > 1 ? "manual" : written ? (most ? null : "one") : most ? "assumed" : OutOf < 3 ? "two" : "split";
  return As && { Seen, OutOf, As };
}

/**
 * v2.3: eşzamanlı adımın yeri. Her geçerli kaydı için aynı çevrimde en çok örtüştüğü eşzamanlı olmayan kayıt bulunur;
 * en sık örtüşülen adım "ev sahibi"dir (eşitlikte süreç sırasında önce gelen). Offset: kaydın ev sahibi kaydı içindeki
 * göreli başlangıcının ortalaması (0–1). Örtüşen kayıt yoksa null. Core/Advanced.cs › ConcurrentHost ile aynı kural.
 */
export function concurrentHost(study, step) {
  const inner = concurrentSteps(study);
  const rows = study.Observations.filter((x) => !x.Excluded && x.EndMs > x.StartMs).sort((a, b) => a.StartMs - b.StartMs || a.EndMs - b.EndMs);
  const pairs = new Map();
  for (const o of rows.filter((x) => x.Step === step)) {
    let best = null, bestOverlap = 0;
    for (const h of rows) {
      if (h.Cycle !== o.Cycle || inner.has(h.Step)) continue;
      const overlap = Math.min(o.EndMs, h.EndMs) - Math.max(o.StartMs, h.StartMs);
      if (overlap > bestOverlap) { best = h; bestOverlap = overlap; }
    }
    if (!best) continue;
    const ratio = Math.min(1, Math.max(0, (o.StartMs - best.StartMs) / (best.EndMs - best.StartMs)));
    if (!pairs.has(best.Step)) pairs.set(best.Step, []);
    pairs.get(best.Step).push(ratio);
  }
  if (!pairs.size) return null;
  const order = stepOrder(study).filter((x) => pairs.has(x));
  const host = order.reduce((a, b) => (pairs.get(b).length > pairs.get(a).length ? b : a));
  const list = pairs.get(host);
  return { Host: host, Offset: list.reduce((s, v) => s + v, 0) / list.length };
}

/**
 * 28 Aralık 2026 (3. kural): makine adımının içinde yapılan işlerin (eşzamanlı) katkı toplamı makine adımının katkısını aşarsa çevrimi
 * operatörün işi belirler; aşan süre (sn/çevrim) makine adımının Overrun alanına yazılır ve toplama girer. Aynı makine adımındaki işler toplanır
 * (operatör tektir). Kaynak: Groover, Work Systems and the Methods, Measurement, and Management of Work (2007), soru 13.8, 13.12 ve 13.16.
 * El işi adımının içindeki eşzamanlı iş için kural yoktur: eskisi gibi eklenmez. C#: Analysis.MarkOverrun.
 */
function markOverrun(study, rows) {
  const load = new Map();
  for (const r of rows) {
    if (!r.Concurrent || r.Machine || r.Contribution === null) continue;
    const host = concurrentHost(study, r.Step)?.Host;
    if (host !== undefined) load.set(host, (load.get(host) ?? 0) + r.Contribution);
  }
  for (const r of rows) {
    const over = r.Machine && !r.Concurrent && r.Contribution !== null && load.has(r.Step) ? load.get(r.Step) - r.Contribution : 0;
    if (over > 1e-9) r.Overrun = over;
  }
  return rows;
}

/** rule: yalnız eski sonucu göstermek için (resultChange); hesap her yerde bugünkü kuralla yapılır. */
export function analyzeSteps(study, rule = RULE) {
  const settings = study.Settings;
  validateSettings(settings);
  const inner = concurrentSteps(study);
  // Makinenin hızı operatörün temposuna bağlı değildir: makine adımında (adıma özel tempo yoksa) tempo 100.
  // Beklemede tempo yoktur, bekleyen kişi hızlı bekleyemez: genel tempo da, adıma ya da kayda yazılan tempo da uygulanmaz.
  const typed = (type) => new Set((study.Steps ?? []).filter((x) => x.Type === type).map((x) => x.Name));
  const machine = typed("Machine"), waiting = rule < 5 ? new Set() : typed("Wait"), manual = rule < 4 ? new Map() : cleanStepTimes(study.StepTimes);
  const byStep = new Map();
  for (const row of study.Observations) {
    if (!byStep.has(row.Step)) byStep.set(row.Step, []);
    byStep.get(row.Step).push(row);
  }
  const cycleCount = new Set(study.Observations.filter((x) => !x.Excluded && x.EndMs > x.StartMs).map((x) => x.Cycle)).size;
  const single = rule < 4 && cycleCount < 2;
  let openSet = null;
  const open = () => (openSet ??= openCycles(study.Observations)); // yalnız güvenilmez kaydı olan adım isterse hesaplanır
  const cutNow = cutCycles(study, rule < 8), fullSet = new Set(study.Observations.filter((x) => x.EndMs > x.StartMs && ["", "unreliable"].includes(recordMark(x)) && !cutNow.has(x.Cycle)).map((x) => x.Cycle));
  const clipOfFull = new Map(study.Observations.filter((x) => fullSet.has(x.Cycle)).map((x) => [x.Cycle, clipOf(x.StartMs)]));
  const clips = groupByClip([...fullSet].sort((a, b) => a - b), clipOfFull); // tam çevrimler, video video
  const cut = rule < 2 ? new Set() : cutNow, full = (list) => list.filter((x) => !cut.has(x.Cycle));
  const keys = [...byStep.keys()].sort(collator.compare);
  const rows = keys.map((key) => {
    const group = byStep.get(key);
    const values = group.filter((x) => !x.Excluded && x.EndMs > x.StartMs).map((x) => x.EndMs - x.StartMs).sort((a, b) => a - b);
    const n = values.length;
    const mean = n === 0 ? null : values.reduce((s, x) => s + x, 0) / n / 1000;
    const median = n === 0 ? null : (values[(n - 1) >> 1] / 2 + values[n >> 1] / 2) / 1000;
    const sd = n < 2 ? null : Math.sqrt(values.reduce((s, x) => s + Math.pow(x / 1000 - mean, 2), 0) / (n - 1));
    const t = n < 2 ? null : studentInv(n - 1, (1 + settings.Confidence / 100) / 2);
    const error = t === null || sd === null || mean === null ? null : t * sd / (Math.sqrt(n) * mean) * 100;

    const buckets = new Map();
    for (const x of values) {
      const k = Math.round(x / settings.GroupMs) * settings.GroupMs; // değerler pozitif: AwayFromZero ile aynı
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(x);
    }
    const groups = [...buckets.values()]
      .map((g) => ({ Seconds: g.reduce((s, x) => s + x, 0) / g.length / 1000, Count: g.length }))
      .sort((a, b) => b.Count - a.Count || a.Seconds - b.Seconds);
    // "mode": en kalabalık grup (groups bu sırada); "lowest": en az iki kayıtlı grupların en kısası (Rother & Harris 2001).
    const twice = groups.filter((g) => g.Count >= 2);
    const lowestRule = repeatedRule(settings) === "lowest";
    const repeated = (lowestRule ? twice.reduce((a, g) => (a === null || g.Seconds < a.Seconds ? g : a), null) : twice[0]) ?? null;

    const basis = settings.RepeatedLow ? (repeated ? repeated.Seconds : null) : mean;
    // Adıma özel tempo (yalnız tarayıcı, v1.6) yoksa genel tempo. Windows sürümü genel tempoyu kullanır.
    const basePace = waiting.has(key) ? 100 : study.StepPace instanceof Map && study.StepPace.has(key) ? study.StepPace.get(key) : machine.has(key) ? 100 : settings.Pace;
    // v1.8: kayıt başına tempo varsa adımın temposu kayıtlardan gelir (puansız kayıt adım/genel tempoyu alır).
    // Ortalama yönteminde süreyle ağırlıklı (= kayıtların normal sürelerinin ortalaması), tekrar yönteminde düz ortalama.
    const valid = group.filter((x) => !x.Excluded && x.EndMs > x.StartMs);
    const rated = waiting.has(key) ? 0 : valid.filter((x) => cleanRating(x.Rating) !== null).length;
    let pace = basePace;
    if (rated > 0) {
      const r = (x) => cleanRating(x.Rating) ?? basePace;
      if (settings.RepeatedLow) pace = valid.reduce((sum, x) => sum + r(x), 0) / valid.length;
      else pace = valid.reduce((sum, x) => sum + (x.EndMs - x.StartMs) * r(x), 0) / valid.reduce((sum, x) => sum + (x.EndMs - x.StartMs), 0);
    }
    const normal = basis === null ? null : basis * pace / 100;
    // Dinlenme payı çalışmanın karşılığıdır: bekleme adımına eklenmez (ürün kararı, 28 Aralık 2026); işin payı değişmez.
    const noRest = rule >= 9 && waiting.has(key);
    const standard = normal === null ? null : noRest ? normal : !machine.has(key) ? withAllowance(normal, settings)
      : rule >= 6 ? withAllowance(normal, { ...settings, Allowance: machineRate(settings) }) : machineAllowance(settings) ? withAllowance(normal, settings) : normal;
    const whole = cut.size ? full(valid) : valid; // tam çevrimlerdeki geçerli kayıtlar
    const { Times: times, Unsure: unsure } = rule < 1 ? { Times: 1, Unsure: [] } : manual.has(key) ? { Times: manual.get(key), Unsure: [] } : whole.length ? timesPerCycle(cut.size ? full(group) : group, whole, single, open) : timesPerCycle(group, valid, single, open);
    const seen = rule < 7 ? null : seenIn(group, fullSet, cutNow, study.Frequency.get(key), clips);
    const every = seen?.As === "split" ? seen.OutOf / seen.Seen : Math.max(1, study.Frequency.has(key) ? study.Frequency.get(key) : 1);
    return {
      Step: key, Count: n, Excluded: group.length - n, Mean: mean, Median: median, Pace: pace, Rated: rated,
      Min: n === 0 ? null : values[0] / 1000, Max: n === 0 ? null : values[n - 1] / 1000,
      Deviation: sd, CriticalT: t, ErrorPercent: error,
      Sufficiency: error === null ? "Hesaplanamıyor" : error <= settings.TargetError ? "Yeterli" : "Yetersiz",
      Base: basis, Normal: normal, Standard: standard, Every: every, Times: times, UnsureCycles: unsure,
      Contribution: standard === null ? null : standard * times / every,
      // "Tekrarlanan düşük süre" anahtarı v1.13'ten kalır (eşdeğerlik dosyası); ekranda "En sık görülen süre (mod)" diye çevrilir.
      Method: settings.RepeatedLow ? (repeated === null ? "Tekrar yok; ortalamayı seçebilirsiniz" : lowestRule ? "En düşük tekrar eden süre" : "Tekrarlanan düşük süre") : "Ortalama",
      Groups: groups, Concurrent: inner.has(key), Machine: machine.has(key), Waiting: waiting.has(key), Overrun: 0,
      // Hesap adımları tablosu bu ara değerleri gösterir: Rate uygulanan pay (%), TimesSet tekrar elle yazıldı, OneCycle tek çevrimde birden çok kez ölçüldü (sonucun üstünde sorulur), Seen/OutOf/SeenAs adım her çevrimde görülmediyse (seenIn)
      Rate: noRest ? 0 : machine.has(key) ? machineRate(settings) : settings.Allowance, TimesSet: manual.has(key), OneCycle: cycleCount < 2 && (manual.has(key) || times > 1), Seen: seen?.Seen ?? null, OutOf: seen?.OutOf ?? null, SeenAs: seen?.As ?? null
    };
  });
  return rule < 3 || inner.size === 0 ? rows : markOverrun(study, rows);
}

/**
 * Eski kuralla kaydedilmiş etüt bugün başka sonuç veriyorsa { Before, After, Rule, Why, Parts }; fark yoksa ya da etüt bugünkü kuralla kaydedildiyse
 * null. Why: sonucu değiştiren kurallar (k: k. kuraldan k+1.'ye geçiş), Parts: her
 * birinin kaç saniye değiştirdiği (ekrandaki sayılarla: toplamları şimdiki − önceki). Hangi kuralla kaydedildiği Rule'dan, yoksa kayıt tarihinden anlaşılır.
 * Bilinmiyorsa (RULE_UNKNOWN) eski kuralların hepsi aynı sonucu veriyorsa önceki sayı bellidir; vermiyorsa Before null döner: ekran "değişmiş
 * olabilir" der, sayı uydurmaz. C#: StudyRules.ResultChange.
 */
export function resultChange(study) {
  if (study.StudyType === "sampling" || currentRule(study.Rule)) return null;
  const saved = cleanRule(study.Rule), rule = savedRule(study);
  try {
    const totals = Array.from({ length: RULE + 1 }, (_, k) => totalStandard(analyzeSteps(study, k)).Total), after = totals[RULE];
    if (after === null) return null;
    const text = totals.map((v) => (v === null ? null : shown(v))), known = saved !== RULE_UNKNOWN || (text[0] === text[1] && text[1] === text[2]) ? (saved === RULE_UNKNOWN ? 2 : rule) : null;
    if (known === null) return text.slice(0, 3).some((v) => v !== text[RULE]) ? { Before: null, After: after, Rule: null, Why: [] } : null;
    if (totals[known] === null || text[known] === text[RULE]) return null;
    const Why = text.slice(known, RULE).flatMap((v, i) => (v !== text[known + i + 1] ? [known + i] : []));
    return { Before: totals[known], After: after, Rule: known, Why, Parts: Why.map((k) => shown(text[k + 1] - text[k])) };
  } catch { return null; } // geçersiz ayar: Analiz ekranı nedeni kendisi söyler
}

/** Çevrimler: ölçülen geçen süre (kayıtların birleşimi), iş yükü (kayıt sürelerinin toplamı) ve
 * v2.3: Concurrent = eşzamanlı (iç iş) adımların bu çevrimdeki süresi; iş yükünün içindedir, geçen süreye eklenmez. */
export function analyzeCycles(study) {
  const inner = concurrentSteps(study);
  const byCycle = new Map();
  for (const row of study.Observations) {
    if (row.Excluded || row.EndMs <= row.StartMs) continue;
    if (!byCycle.has(row.Cycle)) byCycle.set(row.Cycle, []);
    byCycle.get(row.Cycle).push(row);
  }
  return [...byCycle.keys()].sort((a, b) => a - b).map((cycle) => {
    const group = byCycle.get(cycle);
    let total = 0, end = 0;
    for (const row of [...group].sort((a, b) => a.StartMs - b.StartMs)) {
      total += Math.max(0, row.EndMs - Math.max(end, row.StartMs));
      end = Math.max(end, row.EndMs);
    }
    return { Cycle: cycle, Elapsed: total / 1000, Workload: group.reduce((s, x) => s + seconds(x), 0),
      Concurrent: group.filter((x) => inner.has(x.Step)).reduce((s, x) => s + seconds(x), 0) };
  });
}

// ---------------------------------------------------------------- dosya adları

// .NET char.IsWhiteSpace kümesi (JavaScript \s'ten farklı olarak U+FEFF içermez).
const DOTNET_WS = "\u0009\u000A\u000B\u000C\u000D \u0085                 　";
const isBlank = (s) => s === null || [...s].every((c) => DOTNET_WS.includes(c));
const dotnetTrim = (s) => {
  let a = 0, b = s.length;
  while (a < b && DOTNET_WS.includes(s[a])) a++;
  while (b > a && DOTNET_WS.includes(s[b - 1])) b--;
  return s.slice(a, b);
};

export const fileName = (path) => path.replaceAll("\\", "/").split("/").at(-1);

const RESERVED = ["CON", "PRN", "AUX", "NUL", ...Array.from({ length: 9 }, (_, i) => "COM" + (i + 1)), ...Array.from({ length: 9 }, (_, i) => "LPT" + (i + 1))];

export function suggestedFileName(study, extension, suffix = "") {
  let name = [...dotnetTrim(study.Code ?? "")].map((c) => (c.charCodeAt(0) < 32 || "<>:\"/\\|?*".includes(c) ? "_" : c)).join("");
  name = dotnetTrim(name).replace(/[. ]+$/, "");
  if (name.length === 0) name = "VideoZamanEtudu";
  if (RESERVED.includes(name.toUpperCase())) name += "_";
  if (name.length > 80) name = name.slice(0, 80);
  return name + suffix + extension;
}

// ---------------------------------------------------------------- paket

function validatePackage(data) {
  if (isBlank(data.Name) || isBlank(data.Code) || data.VideoName === null || data.Settings === null ||
      data.Observations === null || data.Frequency === null)
    throw new PackageError("Etüt paketinde zorunlu alanlar eksik.", "pkg.required");
  try {
    validateSettings(data.Settings);
  } catch (error) {
    throw new PackageError("Etüt paketindeki analiz ayarları geçersiz. " + error.message, "pkg.settings", { detail: { key: "settings.invalid" } });
  }
  if (data.Observations.some((row) => row === null || typeof row.StartMs === "bigint" || typeof row.EndMs === "bigint" ||
      row.StartMs < 0 || row.EndMs <= row.StartMs || row.EndMs > MAX_MS || row.Cycle < 1 ||
      isBlank(row.Step) || !CLASSES.includes(row.Classification)))
    throw new PackageError("Etüt paketinde geçersiz ölçüm var.", "pkg.observation");
  for (const [key, value] of data.Frequency)
    if (isBlank(key) || value < 1) throw new PackageError("Etüt paketinde geçersiz iş sıklığı var.", "pkg.frequency");
}

/** Etüt → .vzetud metni (masaüstüyle aynı alan adları ve sıra). Rule yalnız eski kural başka sonuç verecekse yazılır. */
export function exportPackage(study) {
  const data = {
    Kind: FORMAT, Version: PACKAGE_VERSION, Name: study.Name, Code: study.Code,
    VideoName: fileName(study.Video.length > 0 ? study.Video : study.ExpectedVideoName),
    Settings: study.Settings, Observations: study.Observations, Frequency: study.Frequency
  };
  validatePackage(data);
  const json = JSON.stringify({
    Kind: data.Kind, Version: data.Version, Name: data.Name, Code: data.Code, VideoName: data.VideoName,
    Settings: {
      Confidence: data.Settings.Confidence, TargetError: data.Settings.TargetError, Pace: data.Settings.Pace,
      Allowance: data.Settings.Allowance, RepeatedLow: data.Settings.RepeatedLow, GroupMs: data.Settings.GroupMs, Stable: data.Settings.Stable,
      // v2.3: pay yöntemi yalnız seçilmişse yazılır (yoksa eski kural ÷ (1 − p))
      ...(cleanAllowanceMethod(data.Settings.AllowanceMethod) ? { AllowanceMethod: cleanAllowanceMethod(data.Settings.AllowanceMethod) } : {}),
      ...(machineAllowance(data.Settings) ? {} : { MachineAllowance: false }),
      ...(machineRate(data.Settings) ? { MachineRate: machineRate(data.Settings) } : {}),
      ...(data.Settings.Allowance === 0 && typeof data.Settings.AllowanceEntered === "boolean" ? { AllowanceEntered: data.Settings.AllowanceEntered } : {}),
      // v1.13.4: tekrar kuralı yalnız "lowest" seçildiyse yazılır (yoksa v1.13 kuralı: en kalabalık grup)
      ...(cleanRepeatedRule(data.Settings.RepeatedRule) ? { RepeatedRule: "lowest" } : {})
    },
    Observations: data.Observations.map((o) => ({
      StartMs: o.StartMs, EndMs: o.EndMs, Seconds: seconds(o), Step: o.Step, Classification: o.Classification, Excluded: o.Excluded, Cycle: o.Cycle,
      ...(cleanNote(o.Note) ? { Note: cleanNote(o.Note) } : {}),
      ...(cleanRating(o.Rating) !== null ? { Rating: cleanRating(o.Rating) } : {}),
      ...(recordMark(o) === "loss" ? { Loss: true } : {}),
      ...(recordMark(o) === "unreliable" ? { Unreliable: true } : {})
    })),
    Frequency: Object.fromEntries(data.Frequency),
    // İsteğe bağlı (v1.5): Windows sürümü okurken yok sayar.
    ...(study.Steps?.length ? { Steps: cleanSteps(study.Steps) } : {}),
    ...(Object.keys(cleanInfo(study.Info)).length ? { Info: cleanInfo(study.Info) } : {}),
    ...(cleanStepPace(study.StepPace).size ? { StepPace: Object.fromEntries(cleanStepPace(study.StepPace)) } : {}),
    ...(cleanStepTimes(study.StepTimes).size ? { StepTimes: Object.fromEntries(cleanStepTimes(study.StepTimes)) } : {}),
    ...(cleanTakt(study.Takt) !== null ? { Takt: cleanTakt(study.Takt) } : {}),
    ...(Object.keys(matchingParts(study.AllowanceParts, data.Settings.Allowance)).length ? { AllowanceParts: matchingParts(study.AllowanceParts, data.Settings.Allowance) } : {}),
    // v1.14 / Windows v2.6: ILO önerisinin cevapları, yalnız kalemler hâlâ öneriyle aynıysa
    ...(allowanceBreakdown({ ...study, Settings: data.Settings }).length ? { AllowanceAnswers: cleanAllowanceAnswers(study.AllowanceAnswers) } : {}),
    // v1.8 iş örneklemesi
    ...(cleanStudyType(study.StudyType) ? { StudyType: cleanStudyType(study.StudyType) } : {}),
    ...(cleanCategories(study.Categories).length ? { Categories: cleanCategories(study.Categories) } : {}),
    ...(cleanSamples(study.Samples).length ? { Samples: cleanSamples(study.Samples) } : {}),
    ...(cleanSampleError(study.SampleError) !== null ? { SampleError: cleanSampleError(study.SampleError) } : {}),
    // v1.9: modüller (boş dizi de yazılır: "yalın araç yok" seçimi korunur), durum ve onay
    ...(cleanModules(study.Modules) !== null ? { Modules: cleanModules(study.Modules) } : {}),
    ...(cleanStatus(study.Status) ? { Status: cleanStatus(study.Status) } : {}),
    ...(cleanStatus(study.Status) === "approved" && text(study.ApprovedBy, 80) ? { ApprovedBy: text(study.ApprovedBy, 80) } : {}),
    ...(cleanStatus(study.Status) === "approved" && isoDate(study.ApprovedAt) ? { ApprovedAt: isoDate(study.ApprovedAt) } : {}),
    // Sayısı kural değişikliğiyle değişen onay: { By, At, Total }; Total bilinmiyorsa yazılmaz
    ...(cleanPriorApproval(study.PriorApproval) ? { PriorApproval: (({ Total, ...p }) => (Total === null ? p : { ...p, Total }))(cleanPriorApproval(study.PriorApproval)) } : {}),
    // v2.3 / v1.11: farklı adlı video bağlandıysa ilk ad (inceleme C51)
    ...(cleanOriginalVideoName(study.OriginalVideoName, data.VideoName) ? { OriginalVideoName: cleanOriginalVideoName(study.OriginalVideoName, data.VideoName) } : {}),
    // v1.12 (tarayıcı): tempo ve tolerans onayı; Windows v2.3 okurken yok sayar
    ...(cleanBasis(study.Basis) ? { Basis: cleanBasis(study.Basis) } : {}),
    // v1.13 / Windows v2.5: ek videolar (ilki VideoName'dedir)
    ...(cleanExtraVideos(study.ExtraVideos).length ? { ExtraVideos: cleanExtraVideos(study.ExtraVideos) } : {}),
    ...(currentRule(study.Rule) && resultChange({ ...study, Rule: RULE_UNKNOWN }) ? { Rule: cleanRule(study.Rule) } : {})
  });
  const bytes = new TextEncoder().encode(json);
  if (bytes.length <= 0 || bytes.length > MAX_BYTES) throw new PackageError("Etüt paketi boş olamaz ve 32 MB’ı aşamaz.", "pkg.size");
  return json;
}

function readSettings(node) {
  const obj = readObject(node);
  if (obj === null) return null;
  const s = newSettings();
  const fields = { Confidence: readDouble, TargetError: readDouble, Pace: readDouble, Allowance: readDouble, RepeatedLow: readBool, GroupMs: readInt32, Stable: readBool };
  for (const [name, read] of Object.entries(fields)) if (obj.has(name)) s[name] = read(obj.get(name));
  // v2.3 pay yöntemi: isteğe bağlı, hoşgörüyle okunur (bozuksa yok sayılır = eski kural)
  if (obj.has("AllowanceMethod")) {
    const m = obj.get("AllowanceMethod");
    if (typeof m === "string" && cleanAllowanceMethod(m)) s.AllowanceMethod = m;
  }
  if (obj.get("MachineAllowance") === false) s.MachineAllowance = false;
  if (typeof obj.get("AllowanceEntered") === "boolean") s.AllowanceEntered = obj.get("AllowanceEntered");
  if (obj.has("MachineRate")) {
    const rate = cleanMachineRate(plain(obj.get("MachineRate")));
    if (rate !== null) s.MachineRate = rate;
  }
  if (obj.get("RepeatedRule") === "lowest") s.RepeatedRule = "lowest";
  return s;
}

function readObservation(node) {
  if (node === null) return null;
  if (!(node instanceof JsonObject)) throw new JsonError();
  const o = newObservation();
  const fields = { StartMs: readInt64, EndMs: readInt64, Step: readString, Classification: readString, Excluded: readBool, Cycle: readInt32 };
  if (!node.has("Step")) throw new JsonError(); // adı yazılmamış ölçüm "Adım" adıyla sessizce hesaba giriyordu (27 Aralık 2026)
  for (const [name, read] of Object.entries(fields)) if (node.has(name)) o[name] = read(node.get(name));
  return o;
}

function readFrequency(node) {
  const obj = readObject(node);
  if (obj === null) return null;
  const map = new Map();
  for (const [key, value] of obj.entries()) map.set(key, readInt32(value));
  return map;
}

/** .vzetud baytları → yeni etüt. Geçersiz paket PackageError fırlatır; kayıt oluşturulmaz. */
export function importPackage(bytes) {
  if (bytes.length <= 0 || bytes.length > MAX_BYTES) throw new PackageError("Etüt paketi boş olamaz ve 32 MB’ı aşamaz.", "pkg.size");
  let data;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    const root = parseStrict(text);
    if (!(root instanceof JsonObject) || typeof root.get("Kind") !== "string" || root.get("Kind") !== FORMAT || !root.has("Version"))
      throw new PackageError("Bu dosya bir Video İş Etüdü paketi değil.", "pkg.notPackage");
    let version;
    try { version = readInt32(root.get("Version")); } catch { throw new PackageError("Bu dosya bir Video İş Etüdü paketi değil.", "pkg.notPackage"); }
    if (version !== PACKAGE_VERSION) throw new PackageError("Bu etüt paketi sürümü desteklenmiyor.", "pkg.version");
    for (const required of ["Kind", "Version", "Name", "Code", "VideoName", "Settings", "Observations", "Frequency"])
      if (!root.has(required)) throw new JsonError();
    const observations = readArray(root.get("Observations"));
    data = {
      Name: readString(root.get("Name")), Code: readString(root.get("Code")), VideoName: readString(root.get("VideoName")),
      Settings: readSettings(root.get("Settings")),
      Observations: observations === null ? null : observations.map(readObservation),
      Frequency: readFrequency(root.get("Frequency")),
      Steps: readOptional(root, "Steps"), Info: readOptional(root, "Info"),
      StepPace: readOptional(root, "StepPace"), StepTimes: readOptional(root, "StepTimes"), Takt: readOptional(root, "Takt"), AllowanceParts: readOptional(root, "AllowanceParts"),
      AllowanceAnswers: readOptional(root, "AllowanceAnswers"),
      Notes: observations === null ? null : observations.map((node) => { try { return node instanceof JsonObject && node.has("Note") ? cleanNote(plain(node.get("Note"))) : ""; } catch { return ""; } }),
      Ratings: observations === null ? null : observations.map((node) => { try { return node instanceof JsonObject && node.has("Rating") ? cleanRating(plain(node.get("Rating"))) : null; } catch { return null; } }),
      Losses: observations === null ? null : observations.map((node) => node instanceof JsonObject && node.has("Loss") && node.get("Loss") === true),
      Unreliables: observations === null ? null : observations.map((node) => node instanceof JsonObject && node.has("Unreliable") && node.get("Unreliable") === true),
      StudyType: readOptional(root, "StudyType"), Categories: readOptional(root, "Categories"),
      Samples: readOptional(root, "Samples"), SampleError: readOptional(root, "SampleError"),
      Modules: readOptional(root, "Modules"), Status: readOptional(root, "Status"),
      ApprovedBy: readOptional(root, "ApprovedBy"), ApprovedAt: readOptional(root, "ApprovedAt"), PriorApproval: readOptional(root, "PriorApproval"),
      OriginalVideoName: readOptional(root, "OriginalVideoName"), Basis: readOptional(root, "Basis"), ExtraVideos: readOptional(root, "ExtraVideos"), Rule: readOptional(root, "Rule")
    };
  } catch (error) {
    if (error instanceof PackageError) throw error;
    if (error instanceof JsonError || error instanceof TypeError) throw new PackageError("Etüt paketi eksik veya bozuk.", "pkg.corrupt");
    throw error;
  }
  validatePackage(data);
  return reviewApproval(newStudy({
    Name: data.Name, Code: data.Code, ExpectedVideoName: fileName(data.VideoName),
    Settings: data.Settings, Observations: data.Observations.map((o, i) => ({ ...o, ...(data.Notes?.[i] ? { Note: data.Notes[i] } : {}), ...(data.Ratings?.[i] != null ? { Rating: data.Ratings[i] } : {}), ...(data.Losses?.[i] && o.Excluded ? { Loss: true } : data.Unreliables?.[i] && o.Excluded ? { Unreliable: true } : {}) })), Frequency: data.Frequency,
    Steps: cleanSteps(data.Steps), Info: cleanInfo(data.Info), StepPace: cleanStepPace(data.StepPace), StepTimes: cleanStepTimes(data.StepTimes), Takt: cleanTakt(data.Takt),
    AllowanceParts: matchingParts(data.AllowanceParts, data.Settings.Allowance), AllowanceAnswers: cleanAllowanceAnswers(data.AllowanceAnswers),
    StudyType: cleanStudyType(data.StudyType), Categories: cleanCategories(data.Categories),
    Samples: cleanSamples(data.Samples), SampleError: cleanSampleError(data.SampleError),
    ...approval(data), OriginalVideoName: cleanOriginalVideoName(data.OriginalVideoName, fileName(data.VideoName)), Basis: cleanBasis(data.Basis), ExtraVideos: cleanExtraVideos(data.ExtraVideos), Rule: cleanRule(data.Rule) ?? RULE_UNKNOWN
  }));
}

/** İsteğe bağlı alanlar hoşgörüyle okunur: bozuksa yok sayılır (Windows sürümü de yok sayar). */
function readOptional(root, name) {
  if (!root.has(name)) return null;
  try { return plain(root.get(name)); } catch { return null; }
}
function plain(node) {
  if (node instanceof JsonObject) return Object.fromEntries([...node.entries()].map(([k, v]) => [k, plain(v)]));
  if (Array.isArray(node)) return node.map(plain);
  if (node instanceof RawNumber) return Number(node.raw);
  return typeof node === "bigint" ? Number(node) : node;
}

// ---------------------------------------------------------------- arayüz yardımcıları

/** Ad eşleştirme anahtarı: büyük/küçük harf ve baştaki boşluk önemsiz. "I" iki dilde de eşleşir ("PICKING" = "Picking", "KIRMA" = "Kırma"). Masaüstü: StudyRules.NameKey. */
export const nameKey = (s) => s.trim().toLocaleLowerCase("tr").replace(/ı/g, "i");

/**
 * İki ad aynı mı (ortak kural K3 "Harf"): Türkçe küçültmede ya da düz küçültmede eşitse, veya biri öbürünün İngilizce klavyeyle
 * bütünüyle büyük yazılmışıysa (IZMIR = İzmir, KAPI KILIDI = Kapı kilidi). KIL ile KİL, sır ile sir ayrı adlardır. Masaüstü: StudyRules.SameName.
 */
export function sameName(a, b) {
  const x = a.trim(), y = b.trim(), tr = (s) => s.toLocaleLowerCase("tr"), plain = (s) => s.split("İ").map((p) => p.toLowerCase()).join("İ");
  const caps = (s) => s.replace(/[iıİ]/g, "I").toUpperCase(), upper = (s) => s === s.toLocaleUpperCase("tr");
  return tr(x) === tr(y) || plain(x) === plain(y) || (caps(x) === caps(y) && ((x === caps(x) && !upper(y)) || (y === caps(y) && !upper(x))));
}

/**
 * Etütlerdeki adları ortak anahtara bağlar. lists: etüt başına ad listesi. Bir ad kümeye ancak kümedeki her adla aynıysa girer; önce
 * birebir aynı yazım aranır. separate: aynı etütte ayrı yazılmış iki ad ayrı kalır. Dönüş: ad → anahtar. Masaüstü: StudyRules.NameKeys.
 */
export function nameKeys(lists, separate = false) {
  const keys = new Map(), pools = new Map(), all = lists.map((l) => [...new Set(l.map((n) => n.trim()))]);
  all.forEach((names, study) => {
    const exact = names.filter((n) => keys.has(n));
    for (const n of exact) keys.get(n).studies.add(study);
    for (const n of names) {
      if (exact.includes(n)) continue;
      const k = nameKey(n), pool = pools.get(k) ?? [];
      let c = pool.find((g) => g.names.every((m) => sameName(m, n)) && !(separate && g.studies.has(study)));
      if (!c) { c = { key: pool.length ? `${k}\u0001${pool.length}` : k, names: [], studies: new Set() }; pool.push(c); pools.set(k, pool); }
      c.names.push(n); c.studies.add(study); keys.set(n, c);
    }
  });
  return (name) => keys.get(name.trim())?.key ?? nameKey(name);
}

/**
 * "1,5", "1.5", "1e2" kabul; binlik ayırıcı yok. lang verilirse iki türlü okunabilen yazım reddedilir:
 * İngilizcede "1,250" (bin iki yüz elli mi, 1,25 mi), Türkçede "1.250". Sessizce bin kat yanlış okunmasın.
 */
export function parseNumber(text, name, lang) {
  const t = String(text).trim();
  if (lang && (lang === "tr" ? /^[+-]?[1-9]\d{0,2}\.\d{3}$/ : /^[+-]?[1-9]\d{0,2},\d{3}$/).test(t))
    throw new ValidationError(`${name}: "${t}" iki türlü okunabilir.`, "number.ambiguous", { name, v: t, whole: t.replace(/[.,]/, "") });
  if (/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?$/.test(t)) {
    const v = Number(t.replace(",", "."));
    if (Number.isFinite(v)) return v;
  }
  throw new ValidationError(`${name} geçerli bir sayı olmalı.`, "number.invalid", { name });
}

export function parsePositiveInt(text, name) {
  const t = String(text).trim();
  if (/^\+?\d+$/.test(t)) {
    const v = Number(t);
    if (Number.isSafeInteger(v) && v > 0 && v <= 2147483647) return v;
  }
  throw new ValidationError(`${name} pozitif bir tam sayı olmalı.`, "int.invalid", { name });
}

/** IndexedDB kaydı ↔ çalışma nesnesi (Map yapısal kopyada saklanabilir ama açık tutuyoruz). */
export function toRecord(study) {
  return { ...study, Frequency: [...study.Frequency.entries()], StepPace: [...cleanStepPace(study.StepPace).entries()], StepTimes: [...cleanStepTimes(study.StepTimes).entries()] };
}

/** Kayıttaki ayarlar: eksik alanlar varsayılandan; geçersiz pay yöntemi atılır (yoksa eski kural). */
function cleanSettingsRecord(value) {
  const { AllowanceMethod, MachineAllowance, MachineRate, AllowanceEntered, RepeatedRule, ...rest } = { ...newSettings(), ...value };
  return { ...rest, ...(cleanAllowanceMethod(AllowanceMethod) ? { AllowanceMethod } : {}), ...(MachineAllowance === false ? { MachineAllowance } : {}),
    ...(cleanMachineRate(MachineRate) !== null ? { MachineRate } : {}), ...(typeof AllowanceEntered === "boolean" ? { AllowanceEntered } : {}),
    ...(cleanRepeatedRule(RepeatedRule) ? { RepeatedRule } : {}) };
}

export function fromRecord(record) {
  if (!record || typeof record.Id !== "string" || typeof record.Name !== "string" || typeof record.Code !== "string" ||
      !Array.isArray(record.Observations) || !record.Settings || !Array.isArray(record.Frequency))
    throw new ValidationError("Kayıt okunamadı.");
  return reviewApproval({
    Id: record.Id, Name: record.Name, Code: record.Code, Video: String(record.Video ?? ""),
    ExpectedVideoName: String(record.ExpectedVideoName ?? ""), Updated: String(record.Updated ?? ""),
    Observations: record.Observations.map((o) => newObservation(o)), Settings: cleanSettingsRecord(record.Settings),
    Frequency: new Map(record.Frequency),
    Steps: cleanSteps(record.Steps), Info: cleanInfo(record.Info),
    StepPace: cleanStepPace(new Map(Array.isArray(record.StepPace) ? record.StepPace : [])), StepTimes: cleanStepTimes(new Map(Array.isArray(record.StepTimes) ? record.StepTimes : [])), Takt: cleanTakt(record.Takt),
    AllowanceParts: matchingParts(record.AllowanceParts, { ...newSettings(), ...record.Settings }.Allowance),
    AllowanceAnswers: cleanAllowanceAnswers(record.AllowanceAnswers),
    StudyType: cleanStudyType(record.StudyType), Categories: cleanCategories(record.Categories),
    Samples: cleanSamples(record.Samples), SampleError: cleanSampleError(record.SampleError),
    ...approval(record),
    OriginalVideoName: cleanOriginalVideoName(record.OriginalVideoName, String(record.Video ?? "") ? fileName(String(record.Video)) : String(record.ExpectedVideoName ?? "")),
    Basis: cleanBasis(record.Basis), ExtraVideos: cleanExtraVideos(record.ExtraVideos), Rule: cleanRule(record.Rule)
  });
}

/**
 * Hedef hataya ulaşmak için gereken yaklaşık gözlem sayısı: bugünkü sapmayla bağıl hatayı hedefe indiren en küçük n. Yetersiz satırlar için.
 * t gözlem arttıkça küçülür: n ≥ (t(n−1)·k)² bir kez sağlanınca hep sağlanır, ikiye bölmeyle bulunur. 27 Aralık 2026'ya kadar yineleme az ölçümde
 * iki değer arasında gidip geliyor ve küçüğünü yazıyordu (6 yerine 4). C#: StudyRules.RequiredObservations.
 */
export function requiredObservations(r, settings) {
  const p = (1 + settings.Confidence / 100) / 2;
  const k = (r.Deviation * 100) / (settings.TargetError * r.Mean);
  const need = (n) => Math.ceil(Math.pow(studentInv(n - 1, p) * k, 2));
  let low = r.Count, high = Math.max(r.Count + 1, need(r.Count + 1)); // low yetmez, high yeter
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (need(mid) <= mid) high = mid; else low = mid;
  }
  return high;
}
