using System.Globalization;
using System.Text.RegularExpressions;
using MathNet.Numerics.Distributions;

namespace VideoZamanEtudu;

/// <summary>Concurrent (v2.3): eşzamanlı (iç iş) adımların çevrimdeki süresi (sn).</summary>
public record CycleSpreadRow(int Cycle, double Elapsed, double Workload, double? DiffPercent, bool Outlier, bool Incomplete = false, double Concurrent = 0);
public record CycleSpreadResult(double? Mean, double? Deviation, double? Variation, IReadOnlyList<CycleSpreadRow> Rows)
{
    /// <summary>Ortalamaya giren (tam) çevrim sayısı.</summary>
    public int Count => Rows.Count(r => !r.Incomplete);
}
public record CompareRow(string Step, double? Before, double? After, double? Diff, double? DiffPercent);
public record Comparison(IReadOnlyList<CompareRow> Rows, double? Before, double? After, double? Diff, double? DiffPercent);
public record ResumePoint(int Step, int Cycle, long? At);
/// <summary>Onaydan önce sorulan adım: Kind "insufficient" (Required: yaklaşık gereken gözlem) ya da "na" (hesaplanamıyor).</summary>
public record ApprovalIssue(string Step, string Kind, int Count, int? Required);
/// <summary>Kayıp ya da hata işaretli kayıtlar (Web: lossTime, errorTime): süre (ms), adımlar ve ölçülen bütün süre (ms).</summary>
public record MarkedTimeResult(long Ms, long AllMs, IReadOnlyList<string> Steps);
/// <summary>v2.5: bir videodan gelen tam çevrimler ve ortalama çevrim süresi (sn).</summary>
public record VideoSpreadRow(int Clip, string Name, string Operator, int Cycles, double? Mean);

/// <summary>
/// v2 kuralları: tarayıcı sürümündeki Web/js/core.js (v1.5–v1.7) işlevlerinin C# karşılığı.
/// Hesap çekirdeği (Analysis) değişmez; bunlar adım listesi, etüt bilgileri, özet ve karşılaştırma içindir.
/// </summary>
public static class StudyRules
{
    public static readonly string[] InfoFields = { "Operator", "Station", "Shift", "Date", "Observer", "Note" };
    public static readonly string[] AllowancePartNames = { "Personal", "Fatigue", "Delay", "Other" };
    public static readonly string[] Classes = { "", "VA", "SVA", "NVA" };
    public static readonly string[] WorkTypes = { "Manual", "Machine", "Walk", "Wait" };
    public static readonly string[] Wastes = { "Transport", "Inventory", "Motion", "Waiting", "Overproduction", "Overprocessing", "Defects" };
    private const long MaxMs = 922337203685477;
    public static readonly string[] ModuleNames = { "Balance", "Work", "Ideas", "Cards" };

    /// <summary>Bilinen modüller, sabit sırada; liste değilse null (eski etüt: hepsi açık).</summary>
    public static List<string>? CleanModules(IEnumerable<string?>? value) =>
        value is null ? null : ModuleNames.Where(m => value.Contains(m)).ToList();

    public static string CleanStatus(string? value) => value is "done" or "approved" or "reapprove" ? value : "";

    public static string CleanBasis(string? value) => value is "pending" or "confirmed" ? value : "";

    /// <summary>
    /// v2.4 (tarayıcı: standardPending): tempo ve tolerans onaylanana kadar sonuç "standart süre" diye gösterilmez. Alanı
    /// olmayan eski etütte yalnız hiçbir değer girilmemişse ve etüt onaylı değilse beklemede sayılır. Hesap değişmez.
    /// </summary>
    public static bool StandardPending(Study study)
    {
        if (study.IsSampling) return false;
        string basis = CleanBasis(study.Basis);
        return basis.Length > 0 ? basis == "pending" : study.Status is not ("approved" or "reapprove") && NothingApplied(study);
    }

    /// <summary>
    /// Pay oranı girilmedi mi? Oranı kullanıcı yazar, program koymaz; girilmemişse hesap paysızdır ve sonuç bunu söyler. Alan yoksa (eski etüt):
    /// tempo ve tolerans onaylanmışsa 0 bilerek yazılmıştır (o sürümlerde boş pay onaylanamıyordu), onay alanı da yoksa girilmemiş sayılır. Web: allowanceMissing.
    /// </summary>
    public static bool AllowanceMissing(Study study) => !study.IsSampling && study.Settings.Allowance == 0 &&
        !(study.Settings.AllowanceEntered ?? CleanBasis(study.Basis) == "confirmed");

    private static bool NothingApplied(Study study) =>
        study.Settings.Pace == 100 && study.Settings.Allowance == 0 && study.Settings.MachineRate is null && study.StepPace.Count == 0 && study.Observations.All(o => o.Rating is null);

    /// <summary>Beklemedeki sonuç düz ortalama mı (tempo ya da pay uygulanmadı)? Tarayıcı: plainAverage.</summary>
    public static bool PlainAverage(Study study) => NothingApplied(study) && !study.Settings.RepeatedLow;

    /// <summary>yyyy-MM-dd ya da ISO zaman damgası; değilse boş.</summary>
    public static string CleanIsoDate(string? value)
    {
        var t = (value ?? "").Trim();
        return System.Text.RegularExpressions.Regex.IsMatch(t, @"^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2})?)?$") ? t : "";
    }

    /// <summary>Durum, onaylayan ve tarih (onaylayan/tarih yalnız onaylı etütte).</summary>
    public static void CleanApproval(Study study)
    {
        study.Status = CleanStatus(study.Status);
        bool approved = study.Status == "approved";
        study.ApprovedBy = approved ? Clip(study.ApprovedBy, 80) ?? "" : "";
        study.ApprovedAt = approved ? CleanIsoDate(study.ApprovedAt) : "";
        study.PriorApproval = CleanPriorApproval(study.PriorApproval);
    }

    /// <summary>Başka etütten adım listesi: tanımlar gelir, adım karesi (öteki videoya ait) gelmez.</summary>
    public static List<StepDef> CopySteps(Study source) =>
        CleanSteps(DeriveSteps(source).Select(x => new StepDef
        {
            Name = x.Name, Classification = x.Classification, Note = x.Note, Type = x.Type,
            Station = x.Station, Waste = x.Waste, Idea = x.Idea, Concurrent = x.Concurrent
        }));
    public const int MaxText = 200;
    public const int MaxSteps = 50;
    public const int MaxStepName = 80;

    /// <summary>Hata iletisine çeviri anahtarı ekler (arayüz dili İngilizceyse ileti çevrilir).</summary>
    public static T Keyed<T>(T error, string key, params (string Name, object Value)[] values) where T : Exception
    {
        error.Data["key"] = key;
        foreach (var (name, value) in values) error.Data["p:" + name] = value;
        return error;
    }

    public static string? CleanNote(string? value)
    {
        if (value is null) return null;
        var text = value.Trim();
        if (text.Length > MaxText) text = text[..MaxText];
        return text.Length == 0 ? null : text;
    }

    private static string? Clip(string? value, int max)
    {
        var text = (value ?? "").Trim();
        if (text.Length > max) text = text[..max];
        return text.Length == 0 ? null : text;
    }

    /// <summary>Kayıt temposu (%): en az 10, en fazla 300 (karar 19 Aralık 2026); değilse null.</summary>
    public static double? CleanRating(double? value) => value is double v && PaceValid(v) ? v : null;

    public static string CleanStudyType(string? value) => value == "sampling" ? value : "";

    public static List<SampleCategory> CleanCategories(IEnumerable<SampleCategory?>? list) =>
        CleanSteps(list?.Select(c => c is null ? null : new StepDef { Name = c.Name ?? "", Classification = c.Classification ?? "" }))
            .Select(s => new SampleCategory { Name = s.Name, Classification = s.Classification }).ToList();

    public static List<Sample> CleanSamples(IEnumerable<Sample?>? list)
    {
        var result = new List<Sample>();
        if (list is null) return result;
        foreach (var x in list)
        {
            if (x?.AtMs is not long at || at < 0 || at > MaxMs || Clip(x.Category, 80) is not string category) continue;
            result.Add(new Sample { AtMs = at, Category = category, Note = CleanNote(x.Note) });
            if (result.Count >= 10000) break;
        }
        return result;
    }

    public static double? CleanSampleError(double? value) => value is double v && double.IsFinite(v) && v > 0 && v < 50 ? v : null;

    public static Dictionary<string, string> CleanInfo(IDictionary<string, string>? info)
    {
        var result = new Dictionary<string, string>();
        if (info is null) return result;
        foreach (var field in InfoFields)
            if (info.TryGetValue(field, out var value) && CleanNote(value) is string text) result[field] = text;
        return result;
    }

    public static List<StepDef> CleanSteps(IEnumerable<StepDef?>? steps)
    {
        var result = new List<StepDef>();
        if (steps is null) return result;
        foreach (var step in steps)
        {
            var name = (step?.Name ?? "").Trim();
            if (name.Length > MaxStepName) name = name[..MaxStepName];
            if (name.Length == 0 || result.Any(x => x.Name == name)) continue;
            var station = Clip(step!.Station, 40);
            result.Add(new StepDef
            {
                Name = name,
                Classification = Classes.Contains(step.Classification ?? "") ? step.Classification ?? "" : "",
                Note = CleanNote(step.Note),
                Type = WorkTypes.Contains(step.Type) ? step.Type : null,
                Station = station,
                Waste = Wastes.Contains(step.Waste) ? step.Waste : null,
                Idea = CleanNote(step.Idea),
                FrameMs = step.FrameMs is long f && f >= 0 && f <= MaxMs ? f : null,
                Concurrent = step.Concurrent == true ? true : null
            });
            if (result.Count >= MaxSteps) break;
        }
        return result;
    }

    public static Dictionary<string, double> CleanStepPace(IDictionary<string, double>? value)
    {
        var result = new Dictionary<string, double>();
        if (value is null) return result;
        foreach (var (key, pace) in value)
        {
            var name = (key ?? "").Trim();
            if (name.Length > 0 && PaceValid(pace)) result[name] = pace;
        }
        return result;
    }

    /// <summary>Elle yazılan "çevrimde kaç kez" sayıları: 1 ile StepTimesMax arasında; geçersizler atılır. Web: cleanStepTimes.</summary>
    public const int StepTimesMax = 999;
    public static Dictionary<string, int> CleanStepTimes(IEnumerable<KeyValuePair<string, int>>? value)
    {
        var result = new Dictionary<string, int>();
        foreach (var (key, times) in value ?? Array.Empty<KeyValuePair<string, int>>())
            if ((key ?? "").Trim() is { Length: > 0 } name && times is >= 1 and <= StepTimesMax) result[name] = times;
        return result;
    }

    public static double? CleanTakt(double? value) =>
        value is double v && double.IsFinite(v) && v > 0 && v < 1e7 ? v : null;

    public static Dictionary<string, double> CleanAllowanceParts(IDictionary<string, double>? value)
    {
        var result = new Dictionary<string, double>();
        if (value is null) return result;
        foreach (var name in AllowancePartNames)
            if (value.TryGetValue(name, out var part) && double.IsFinite(part) && part > 0 && part < 100) result[name] = part;
        return AllowanceSum(result) < 100 ? result : new();
    }

    /// <summary>Kalemlerin toplamı; ondalık kaymasını önlemek için 1e-9'a yuvarlanır.</summary>
    public static double AllowanceSum(IDictionary<string, double>? parts) =>
        Math.Round((parts?.Values.Sum() ?? 0) * 1e9, MidpointRounding.AwayFromZero) / 1e9;

    /// <summary>Kalemler ancak toplamları ayardaki toleransa eşitse geçerlidir.</summary>
    public static Dictionary<string, double> MatchingParts(IDictionary<string, double>? parts, double allowance)
    {
        var clean = CleanAllowanceParts(parts);
        return clean.Count > 0 && Math.Abs(AllowanceSum(clean) - allowance) < 1e-6 ? clean : new();
    }

    private static IEnumerable<Observation> TimeOrder(Study study) =>
        study.Observations.OrderBy(o => o.StartMs).ThenBy(o => o.EndMs);

    /// <summary>Adım listesi: tanımlıysa o; değilse ölçümlerden ilk görülme sırasıyla, sınıfı en sık kullanılan sınıf.</summary>
    public static IReadOnlyList<StepDef> DeriveSteps(Study study)
    {
        if (study.Steps is { Count: > 0 }) return study.Steps;
        var order = new List<string>();
        var classes = new Dictionary<string, List<(string Class, int Count)>>();
        foreach (var o in TimeOrder(study))
        {
            if (!classes.TryGetValue(o.Step, out var list)) { order.Add(o.Step); classes[o.Step] = list = new(); }
            int i = list.FindIndex(x => x.Class == o.Classification);
            if (i < 0) list.Add((o.Classification, 1)); else list[i] = (list[i].Class, list[i].Count + 1);
        }
        return order.Select(name => new StepDef
        {
            Name = name,
            Classification = classes[name].Where(x => x.Class != "").OrderByDescending(x => x.Count).Select(x => x.Class).FirstOrDefault() ?? ""
        }).ToList();
    }

    /// <summary>Süreç sırası: adım listesindeki sıra, listede olmayanlar ölçümdeki ilk görülme sırasıyla sonda.</summary>
    public static List<string> StepOrder(Study study)
    {
        var names = DeriveSteps(study).Select(x => x.Name).ToList();
        foreach (var o in TimeOrder(study))
            if (!names.Contains(o.Step)) names.Add(o.Step);
        return names;
    }

    public static List<StepResult> InProcessOrder(Study study, IEnumerable<StepResult> rows)
    {
        var order = StepOrder(study);
        int Rank(string step) { int i = order.IndexOf(step); return i < 0 ? order.Count : i; }
        return rows.OrderBy(r => Rank(r.Step)).ToList();
    }

    /// <summary>
    /// Çevrim değişkenliği: ortalama, standart sapma ve ortalamadan %20'den fazla sapan çevrimler (en az 3 çevrimde).
    /// incomplete: yarım kalan çevrimler (IncompleteCycles); listede kalır ama ortalamaya ve sapmaya girmez.
    /// </summary>
    public static CycleSpreadResult CycleSpread(IReadOnlyList<CycleResult> cycles, double limitPercent = 20, IReadOnlyCollection<int>? incomplete = null)
    {
        var skip = new HashSet<int>(incomplete ?? Array.Empty<int>());
        var used = cycles.Where(c => !skip.Contains(c.Cycle)).ToList();
        int n = used.Count;
        double? mean = n > 0 ? used.Sum(c => c.Elapsed) / n : null;
        double? sd = n > 1 ? Math.Sqrt(used.Sum(c => Math.Pow(c.Elapsed - mean!.Value, 2)) / (n - 1)) : null;
        var rows = cycles.Select(c =>
        {
            if (skip.Contains(c.Cycle)) return new CycleSpreadRow(c.Cycle, c.Elapsed, c.Workload, null, false, true, c.Concurrent);
            double? diff = mean is double m && m != 0 ? (c.Elapsed - m) / m * 100 : null;
            return new CycleSpreadRow(c.Cycle, c.Elapsed, c.Workload, diff, diff is double d && n > 2 && Math.Abs(d) > limitPercent, false, c.Concurrent);
        }).ToList();
        return new CycleSpreadResult(mean, sd, sd is null || mean is null or 0d ? null : sd / mean * 100, rows);
    }

    /// <summary>
    /// Yarım kalan son çevrim: her çevrimde yapılan (sıklığı 1) ve önceki bütün çevrimlerde ölçülmüş bir adım
    /// son çevrimde yoksa son çevrim yarımdır. En az iki çevrim gerekir. Web/js/core.js › incompleteCycles ile aynı kural.
    /// </summary>
    public static IReadOnlyList<int> IncompleteCycles(Study study, IReadOnlyList<CycleResult> cycles)
    {
        return CutEnds(study, cycles.Select(c => c.Cycle).ToList(), study.Observations.Where(o => !o.Excluded && o.EndMs > o.StartMs).ToList());
    }

    /// <summary>
    /// Düzenli iki çevrimde bir: adım her videoda sırayla var, yok, var diye gidiyor. En az dört çevrim ve videonun sonunda olmayan bir "yok" aranır.
    /// clips: video başına çevrimler; true var, false yok, null bilinmiyor. Kuralın açıklaması web'de: everyOther.
    /// </summary>
    internal static bool EveryOther(IReadOnlyList<List<bool?>> clips)
    {
        var several = clips.Where(c => c.Count > 1).ToList();
        var known = clips.SelectMany(c => c).Where(v => v is not null).ToList();
        return several.Sum(c => c.Count) >= 4 && known.Count(v => v == true) * 3 <= known.Count * 2 && several.Any(c => c.Take(c.Count - 1).Contains(false)) &&
            several.All(c => new[] { 0, 1 }.Any(phase => c.Select((v, i) => v is null || v == (i % 2 == phase)).All(x => x)));
    }

    /// <summary>
    /// Yarıda kesilen çevrimler: IncompleteCycles ile aynı kural, ama süresi güvenilmez kayıtta iş yapılmıştır, eksik sayılmaz. Bu çevrimde bir
    /// işin kaç kez yapıldığı bilinmez; tekrar ortalamasına girmez. Web: cutCycles.
    /// </summary>
    public static IReadOnlySet<int> CutCycles(Study study, bool legacy = false)
    {
        var rows = study.Observations.Where(o => o.EndMs > o.StartMs && o.Mark is "" or "unreliable").ToList();
        return CutEnds(study, rows.Select(o => o.Cycle).Distinct().Order().ToList(), rows, legacy).ToHashSet();
    }

    /// <summary>
    /// Adım önceki çevrimlerin yarısından fazlasında görülmüşse (kaydı unutulmuş olabilir; düzenli iki çevrimde bir görülüyorsa değil: EveryOther) düzenli sayılır, ama yalnız son çevrimde ondan sonra
    /// gelen hiçbir adım yoksa; karşılaştırılacak tek önceki çevrim varken de aynı koşul aranır. legacy: 7. kural ve öncesi. Web: cutEnds.
    /// </summary>
    private static IReadOnlyList<int> CutEnds(Study study, IReadOnlyList<int> cycles, IReadOnlyList<Observation> rows, bool legacy = false)
    {
        if (cycles.Count < 2) return Array.Empty<int>();
        var firstOf = cycles.ToDictionary(c => c, _ => new Dictionary<string, long>()); // çevrim → adım → adımın o çevrimdeki ilk anı
        foreach (var o in rows)
            if (firstOf.TryGetValue(o.Cycle, out var m) && !(m.TryGetValue(o.Step, out long at) && at <= o.StartMs)) m[o.Step] = o.StartMs;
        // Her videonun son çevrimi yarım kalmış olabilir (tek videoda yalnız son çevrim).
        var clipOfCycle = new Dictionary<int, int>();
        foreach (var o in rows) clipOfCycle[o.Cycle] = ClipOf(o.StartMs);
        var ends = cycles.GroupBy(c => clipOfCycle[c]).Select(g => g.Last()).ToList();
        var earlier = cycles.Where(c => !ends.Contains(c)).Select(c => firstOf[c]).ToList();
        int n = earlier.Count;
        if (n == 0) return Array.Empty<int>();
        var seen = earlier.SelectMany(m => m.Keys).Where(step => Math.Max(1, study.Frequency.GetValueOrDefault(step, 1)) == 1)
            .GroupBy(step => step).ToDictionary(g => g.Key, g => g.Count());
        // t, s'den sonra mı başlıyor: ikisinin birlikte görüldüğü önceki çevrimlerin çoğunda
        bool After(string t, string step)
        {
            var both = earlier.Where(m => m.ContainsKey(t) && m.ContainsKey(step)).ToList();
            return both.Count(m => m[t] > m[step]) * 2 > both.Count;
        }
        var byClip = cycles.GroupBy(c => clipOfCycle[c]).ToList();
        bool Regular(string step) => EveryOther(byClip.Select(g => g.Select(c => (bool?)firstOf[c].ContainsKey(step)).ToList()).ToList());
        // Tekrarlanan işin ortasında kesilme: çevrimin son işi önceki bütün çevrimlerde hep aynı sayıda, burada daha az yapılmış
        var done = study.Observations.Where(o => o.EndMs > o.StartMs && o.Mark is "" or "unreliable").ToList();
        bool CutInRepeat(int cycle)
        {
            var own = done.Where(o => o.Cycle == cycle).ToList();
            string? last = own.OrderByDescending(o => o.StartMs).FirstOrDefault()?.Step;
            var times = cycles.Where(c => !ends.Contains(c)).Select(c => done.Count(o => o.Cycle == c && o.Step == last)).ToList();
            return n > 1 && times.All(v => v == times[0]) && own.Count(o => o.Step == last) < times[0];
        }
        return ends.Where(cycle => seen.Any(p =>
        {
            var here = firstOf[cycle];
            if (here.ContainsKey(p.Key) || (legacy ? p.Value < n : !(p.Value * 2 > n && !Regular(p.Key)) && !CutInRepeat(cycle))) return false;
            return legacy || (p.Value == n && n > 1) || !here.Keys.Any(t => After(t, p.Key));
        })).Order().ToList();
    }

    /// <summary>
    /// Hesap kuralının sürümü (Study.Rule). 0: çevrimde birden çok kez yapılan adım bir kez girerdi (v2.7.4 ve öncesi). 1: yarım kalan son çevrim
    /// tekrar ortalamasına girerdi (v2.9.0'a kadar). 2: makineden uzun süren eşzamanlı iş çevrime hiç girmezdi. 3 (v2.10.0): tek çevrimde tekrar bir kez sayılır, bekleme tempoyla çarpılır, makineye dinlenme payı
    /// eklenirdi, yalnız bazı çevrimlerde görülen adım her çevrimde varmış gibi sayılırdı. 9: bugünkü; 4-8 hiç kaydedilmedi, altı değişiklik ayrı numara taşır ki hangisinin sonucu değiştirdiği söylenebilsin
    /// (3→4 tek çevrim, 4→5 bekleme, 5→6 makine, 6→7 seyrek adım, 7→8 unutulan kayıt varken yarım çevrim, 8→9 beklemeye pay yok). Yayımlanan numara başka anlama kullanılmaz. Hesap her etütte bugünkü kuralla yapılır. Web: RULE.
    /// </summary>
    public const int CurrentRule = 9;
    /// <summary>Alan 2. kuralla geldi; daha küçüğü yazılmadı. Web: RULE_WRITTEN.</summary>
    public const int WrittenRule = 2;
    /// <summary>Paketten gelen ve kuralı yazılmamış etüt; içe alınınca kayıtta kalır. Web: RULE_UNKNOWN.</summary>
    public const int UnknownRule = -1;
    private static readonly DateTime Rule1From = new(2026, 12, 24, 0, 0, 0, DateTimeKind.Utc); // v2.7.5'in günü

    /// <summary>
    /// Eski kuralla kaydedilmiş etüt bugün başka sonuç veriyorsa önceki ve şimdiki toplam; fark yoksa ya da etüt bugünkü kuralla kaydedildiyse null.
    /// Why: sonucu değiştiren kurallar (k: k. kuraldan k+1.'ye geçiş), Parts: her birinin kaç saniye değiştirdiği (toplamları şimdiki − önceki). Kural bilinmiyorsa (UnknownRule: paket tarih taşımaz) eski kuralların hepsi aynı
    /// sonucu veriyorsa önceki sayı bellidir; vermiyorsa Before null: ekran "değişmiş olabilir" der.
    /// Sınır: 1. kural çıktıktan sonra da eski programla kaydedilmiş etütte 0. kural ayırt edilemez. Web: resultChange.
    /// </summary>
    public static (double? Before, double After, int? Rule, IReadOnlyList<int> Why, IReadOnlyList<double> Parts)? ResultChange(Study study) =>
        study.Rule >= CurrentRule ? null : ResultChange(study, study.Rule == UnknownRule ? null : SavedRule(study));

    /// <summary>Etüdün kaydedildiği kural: Rule'dan, yoksa kayıt tarihinden (UnknownRule burada ele alınmaz). Web: savedRule.</summary>
    private static int SavedRule(Study study) => study.Rule is int r && r >= WrittenRule ? r : study.Updated.ToUniversalTime() < Rule1From ? 0 : 1;

    /// <summary>
    /// Onaylı etüdün sayısı kural değişikliğiyle değiştiyse "Onaylandı" sessizce kalmaz (C12): durum "reapprove" olur, onaylayan, tarih ve onaylanan
    /// sayı PriorApproval'a geçer ve etüt sonradan değişse de kalır. Sayısı aynı kalan onaylı etüde dokunulmaz. Etüt okunurken çağrılır; ayrıntı web'de: reviewApproval.
    /// </summary>
    public static Study ReviewApproval(Study study)
    {
        if (study.Status != "approved" || study.IsSampling || study.Rule >= CurrentRule) return study;
        var rules = study.Rule == UnknownRule ? new List<int> { 0, 1, 2 } : new List<int> { SavedRule(study) };
        // Onay 1. kuraldan eskiyse onaylayanın gördüğü sayı 0. kuralın sayısıdır
        if (study.Rule != UnknownRule && study.ApprovedAt.Length >= 10 && string.CompareOrdinal(study.ApprovedAt[..10], "2026-12-23") < 0) rules.Add(0);
        try
        {
            double? Shown(int rule) => TotalStandard(Analysis.Steps(study, rule)).Total is double v ? Math.Round(v, 3) : null;
            double? now = Shown(CurrentRule);
            var old = rules.Select(Shown).ToList();
            if (now is null || old.All(v => v == now)) return study;
            study.PriorApproval = new PriorApproval { By = study.ApprovedBy, At = study.ApprovedAt, Total = old.All(v => v == old[0]) ? old[0] : null };
            study.Status = "reapprove";
            study.ApprovedBy = study.ApprovedAt = "";
        }
        catch (ArgumentException) { /* geçersiz ayar: Analiz ekranı nedeni kendisi söyler */ }
        return study;
    }

    /// <summary>Web: cleanPriorApproval.</summary>
    public static PriorApproval? CleanPriorApproval(PriorApproval? value)
    {
        if (value is null) return null;
        var clean = new PriorApproval { By = Clip(value.By, 80) ?? "", At = CleanIsoDate(value.At), Total = value.Total is double v && double.IsFinite(v) && v > 0 ? v : null };
        return clean.By.Length > 0 || clean.At.Length > 0 || clean.Total is not null ? clean : null;
    }

    /// <summary>Aynı kodlu kayıtlı etütte olup içe alınan dosyada olmayan yeni alanlar (elle yazılan tekrar, makine payı): dosya eski bir sürümde
    /// kaydedilmiş olabilir. Web: losesNewFields.</summary>
    public static bool LosesNewFields(Study stored, Study incoming) => !(incoming.Rule >= CurrentRule) &&
        ((CleanStepTimes(stored.StepTimes).Count > 0 && CleanStepTimes(incoming.StepTimes).Count == 0) || (stored.Settings.MachineRate is not null && incoming.Settings.MachineRate is null));

    /// <summary>rule null: hangi eski kuralla kaydedildiği bilinmiyor.</summary>
    public static (double? Before, double After, int? Rule, IReadOnlyList<int> Why, IReadOnlyList<double> Parts)? ResultChange(Study study, int? rule)
    {
        if (study.IsSampling) return null;
        try
        {
            var totals = Enumerable.Range(0, CurrentRule + 1).Select(k => TotalStandard(Analysis.Steps(study, k)).Total).ToArray();
            if (totals[CurrentRule] is not double after) return null;
            double?[] shown = totals.Select(v => v is double x ? Shown(x) : (double?)null).ToArray();
            if (rule is null && shown[0] == shown[1] && shown[1] == shown[2]) rule = 2;
            if (rule is not int known)
                return shown.Take(3).Any(v => v != shown[CurrentRule]) ? (null, after, null, Array.Empty<int>(), Array.Empty<double>()) : null;
            if (totals[known] is not double before || shown[known] == shown[CurrentRule]) return null;
            var why = Enumerable.Range(known, CurrentRule - known).Where(k => shown[k] != shown[k + 1]).ToArray();
            return (before, after, known, why, why.Select(k => Shown(shown[k + 1]!.Value - shown[k]!.Value)).ToArray());
        }
        catch (ArgumentException) { return null; } // geçersiz ayar: Analiz ekranı nedeni kendisi söyler
    }

    /// <summary>Etüdün çevrim değişkenliği: yarım kalan son çevrim ortalamanın dışında (Web: studyCycleSpread).</summary>
    public static CycleSpreadResult StudyCycleSpread(Study study, double limitPercent = 20)
    {
        var cycles = Analysis.Cycles(study);
        return CycleSpread(cycles, limitPercent, IncompleteCycles(study, cycles));
    }

    /// <summary>
    /// Ölçüm ekranındaki "kaç tam çevrim ölçtünüz" sayısı. Tek çevrim varken onu karşılaştıracak önceki çevrim yoktur;
    /// tanımlı adımlardan biri ölçülmediyse çevrim henüz tam değildir (üç adımın ilki bitince "1 tam çevrim" yazıyordu,
    /// 23 Aralık 2026). Web: fullCycles.
    /// </summary>
    public static int FullCycles(Study study)
    {
        int n = StudyCycleSpread(study).Count;
        if (n != 1) return n;
        var measured = study.Observations.Where(o => !o.Excluded && o.EndMs > o.StartMs).Select(o => o.Step).ToHashSet();
        return study.Steps.Any(s => Math.Max(1, study.Frequency.GetValueOrDefault(s.Name, 1)) == 1 && !measured.Contains(s.Name)) ? 0 : 1;
    }

    /// <summary>
    /// Çevrim başına standart süre (katkıların toplamı) ve standardı hesaplanamayan ölçülmüş adım var mı.
    /// v2.3: eşzamanlı (iç iş) adımlar toplama girmez (ayrı toplam: ConcurrentStandard); makineden uzun sürerse aşan süre girer (Overrun). Web: totalStandard.
    /// </summary>
    public static (double? Total, bool Incomplete) TotalStandard(IEnumerable<StepResult> rows)
    {
        var list = rows.Where(r => !r.Concurrent).ToList();
        var with = list.Where(r => r.Contribution is not null).ToList();
        return (with.Count > 0 ? with.Sum(r => r.Contribution!.Value + r.Overrun) : null, list.Any(r => r.Contribution is null && r.Count > 0));
    }

    /// <summary>Ekranda yazılan üç basamaklı sayı. Web: shown.</summary>
    public static double Shown(double v) => double.Parse(v.ToString("0.000", System.Globalization.CultureInfo.InvariantCulture), System.Globalization.CultureInfo.InvariantCulture);

    /// <summary>
    /// Toplamın iş ve bekleme kısmı, ekranda yazıldığı gibi üç basamakla: Work + Waiting = ekrandaki toplam. Türü "Bekleme" olan adım yoksa null. Web: splitTotal.
    /// </summary>
    public static (double Work, double Waiting)? SplitTotal(IReadOnlyList<StepResult> rows)
    {
        var waiting = rows.Where(r => r.Waiting && !r.Concurrent && r.Contribution is not null).ToList();
        if (TotalStandard(rows).Total is not double total || waiting.Count == 0) return null;
        double w = Shown(waiting.Sum(r => r.Contribution!.Value));
        return (Shown(Shown(total) - w), w);
    }

    /// <summary>v2.3: eşzamanlı (iç iş) adımların katkı toplamı (sn/çevrim); eşzamanlı adım yoksa null. Web: totalStandard().Concurrent.</summary>
    public static double? ConcurrentStandard(IEnumerable<StepResult> rows)
    {
        var inner = rows.Where(r => r.Concurrent && r.Contribution is not null).ToList();
        return inner.Count > 0 ? inner.Sum(r => r.Contribution!.Value) : null;
    }

    /// <summary>v2.3: adım listesinde eşzamanlı (iç iş) işaretli adlar. Web: concurrentSteps.</summary>
    public static HashSet<string> ConcurrentSteps(Study study) =>
        (study.Steps ?? new()).Where(x => x.Concurrent == true).Select(x => x.Name).ToHashSet();

    // Üst üste kayıt (VZE-02, 24 Aralık 2026): iki sürümde aynı kural; ortak örnekler Shared/ek-alanlar.json › Kayit.

    /// <summary>Konumu kapsayan kayıt (başlangıç dahil, bitiş hariç); yoksa null. skip: bu adımların kayıtları sayılmaz. Web: recordAt.</summary>
    public static Observation? RecordAt(IEnumerable<Observation> observations, long ms, IReadOnlySet<string>? skip = null) =>
        observations.FirstOrDefault(o => skip?.Contains(o.Step) != true && o.StartMs <= ms && ms < o.EndMs);

    /// <summary>(a, b) aralığıyla çakışan, en erken başlayan kayıt; uç uca değen kayıt çakışmaz. Yoksa null. Web: overlappingRecord.</summary>
    public static Observation? OverlappingRecord(IEnumerable<Observation> observations, long a, long b, IReadOnlySet<string>? skip = null) =>
        observations.OrderBy(o => o.StartMs).FirstOrDefault(o => skip?.Contains(o.Step) != true && o.StartMs < b && o.EndMs > a);

    /// <summary>Kayıt düzenleyicideki konum: "24,5", "0:24,500", "1:02:03.250" → ms. Web: parseTime.</summary>
    public static long ParseTime(string? text, string name)
    {
        FormatException Bad() => Keyed(new FormatException($"{name} geçerli bir konum olmalı."), "msg.timeInvalid", ("name", name));
        var parts = (text ?? "").Trim().Split(':').Select(p => p.Trim()).ToArray();
        if (parts.Length > 3 || !Regex.IsMatch(parts[^1], @"^[0-9]+(?:[.,][0-9]*)?$|^[.,][0-9]+$")) throw Bad();
        double seconds = double.Parse(parts[^1].Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture), whole = 0;
        for (int i = 0; i < parts.Length - 1; i++)
        {
            if (!Regex.IsMatch(parts[i], "^[0-9]{1,9}$")) throw Bad();
            double unit = double.Parse(parts[i], CultureInfo.InvariantCulture);
            if (i > 0 && unit >= 60) throw Bad();
            whole = whole * 60 + unit;
        }
        if (parts.Length > 1 && seconds >= 60) throw Bad();
        double ms = Math.Floor((whole * 60 + seconds) * 1000 + 0.5);
        if (!(ms < ClipMs)) throw Bad();
        return (long)ms;
    }

    /// <summary>Kayıt düzeltmede izin verilen en büyük çevrim: şu ana kadarki en büyük çevrim + 1. Web: editableCycleMax.</summary>
    public static int EditableCycleMax(IEnumerable<Observation> observations) => observations.Select(o => o.Cycle).Append(0).Max() + 1;

    /// <summary>Kullanılmayan etüt kodu: "PW-03" → "PW-03 (2)" (içe almada "ikisini de tut"). Web: freeCode.</summary>
    public static string FreeCode(string code, IEnumerable<Study> studies)
    {
        var used = studies.Select(s => s.Code).ToHashSet();
        int i = 2;
        while (used.Contains($"{code} ({i})")) i++;
        return $"{code} ({i})";
    }

    private static readonly CultureInfo Turkish = CultureInfo.GetCultureInfo("tr-TR");

    /// <summary>Ad eşleştirme anahtarı: "I" iki dilde de eşleşir ("PICKING" = "Picking", "KIRMA" = "Kırma"). Web: nameKey.</summary>
    public static string NameKey(string s) => s.Trim().ToLower(Turkish).Replace('ı', 'i');

    /// <summary>
    /// İki ad aynı mı (ortak kural K3 "Harf"): Türkçe küçültmede ya da düz küçültmede eşitse, veya biri öbürünün İngilizce klavyeyle
    /// bütünüyle büyük yazılmışıysa (IZMIR = İzmir). KIL ile KİL, sır ile sir ayrı adlardır. Web: sameName.
    /// </summary>
    public static bool SameName(string a, string b)
    {
        string x = a.Trim(), y = b.Trim();
        static string Plain(string s) => string.Join('İ', s.Split('İ').Select(p => p.ToLowerInvariant()));
        static string Caps(string s) => s.Replace('i', 'I').Replace('ı', 'I').Replace('İ', 'I').ToUpperInvariant();
        static bool Upper(string s) => s == s.ToUpper(Turkish);
        return x.ToLower(Turkish) == y.ToLower(Turkish) || Plain(x) == Plain(y)
            || (Caps(x) == Caps(y) && ((x == Caps(x) && !Upper(y)) || (y == Caps(y) && !Upper(x))));
    }

    private sealed class NameGroup(string key)
    {
        public string Key { get; } = key;
        public List<string> Names { get; } = [];
        public HashSet<int> Studies { get; } = [];
    }

    /// <summary>
    /// Etütlerdeki adları ortak anahtara bağlar. Bir ad kümeye ancak kümedeki her adla aynıysa girer; önce birebir aynı yazım aranır.
    /// separate: aynı etütte ayrı yazılmış iki ad ayrı kalır. Dönüş: ad → anahtar. Web: nameKeys.
    /// </summary>
    public static Func<string, string> NameKeys(IReadOnlyList<IEnumerable<string>> lists, bool separate = false)
    {
        var keys = new Dictionary<string, NameGroup>();
        var pools = new Dictionary<string, List<NameGroup>>();
        for (int study = 0; study < lists.Count; study++)
        {
            var names = lists[study].Select(n => n.Trim()).Distinct().ToList();
            var exact = names.Where(keys.ContainsKey).ToHashSet();
            foreach (var n in exact) keys[n].Studies.Add(study);
            foreach (var n in names.Where(n => !exact.Contains(n)))
            {
                string k = NameKey(n);
                if (!pools.TryGetValue(k, out var pool)) pools[k] = pool = [];
                var group = pool.Find(g => g.Names.All(m => SameName(m, n)) && !(separate && g.Studies.Contains(study)));
                if (group is null) pool.Add(group = new NameGroup(pool.Count > 0 ? k + '\u0001' + pool.Count : k));
                group.Names.Add(n);
                group.Studies.Add(study);
                keys[n] = group;
            }
        }
        return name => keys.TryGetValue(name.Trim(), out var found) ? found.Key : NameKey(name);
    }

    /// <summary>Önce / sonra: adımlar ada göre eşleşir (büyük/küçük harf ve baştaki/sondaki boşluk önemsiz). Fark = sonra − önce.</summary>
    public static Comparison Compare(Study before, Study after)
    {
        var a = Analysis.Steps(before);
        var b = Analysis.Steps(after);
        // Önce ölçülen adımlar: aynı etütte ölçülmüş iki yazım tek satıra düşüp kaybolmaz
        var Key = NameKeys([a.Select(r => r.Step), b.Select(r => r.Step), StepOrder(before), StepOrder(after)], true);
        var rows = new List<CompareRow>();
        foreach (var name in StepOrder(before).Concat(StepOrder(after)))
        {
            if (rows.Any(r => Key(r.Step) == Key(name))) continue;
            var x = a.FirstOrDefault(r => Key(r.Step) == Key(name));
            var y = b.FirstOrDefault(r => Key(r.Step) == Key(name));
            if (x is null && y is null) continue;
            double? p = x?.Contribution, q = y?.Contribution;
            rows.Add(new CompareRow(name, p, q, p is not null && q is not null ? q - p : null,
                p is double pv && pv != 0 && q is not null ? (q - pv) / pv * 100 : null));
        }
        var tb = TotalStandard(a).Total;
        var ta = TotalStandard(b).Total;
        return new Comparison(rows, tb, ta, tb is not null && ta is not null ? ta - tb : null,
            tb is double tv && tv != 0 && ta is not null ? (ta - tv) / tv * 100 : null);
    }

    /// <summary>Hedef hataya ulaşmak için gereken yaklaşık gözlem sayısı: bağıl hatayı hedefe indiren en küçük n. Yetersiz satırlar için. Web: requiredObservations.</summary>
    public static int RequiredObservations(StepResult r, Settings settings)
    {
        double p = (1 + settings.Confidence / 100) / 2;
        double k = (r.Deviation ?? 0) * 100 / (settings.TargetError * (r.Mean ?? 1));
        int Need(int n) => (int)Math.Min(int.MaxValue, Math.Ceiling(Math.Pow(StudentT.InvCDF(0, 1, n - 1, p) * k, 2)));
        int low = r.Count, high = Math.Max(r.Count + 1, Need(r.Count + 1)); // low yetmez, high yeter
        while (high - low > 1)
        {
            int mid = low + (high - low) / 2;
            if (Need(mid) <= mid) high = mid; else low = mid;
        }
        return high;
    }

    /// <summary>
    /// Onaydan önce sorulacak adımlar (tarayıcıdaki approvalIssues): yetersiz ve hesaplanamayan (ölçümü olan) adımlar;
    /// liste ve Analiz özetiyle aynı sayım. Boşsa onay sorusuz yapılır.
    /// </summary>
    public static List<ApprovalIssue> ApprovalIssues(Study study)
    {
        if (study.Observations.Count == 0) return new();
        return Analysis.Steps(study).SelectMany(r =>
            r.Sufficiency == "Yetersiz" ? new[] { new ApprovalIssue(r.Step, "insufficient", r.Count, RequiredObservations(r, study.Settings)) }
            : r.Sufficiency == "Hesaplanamıyor" && r.Count > 0 ? new[] { new ApprovalIssue(r.Step, "na", r.Count, null) }
            : Array.Empty<ApprovalIssue>()).ToList();
    }

    /// <summary>Onaylayan adı (kırpılmış, en çok 80 karakter); "Onaylandı" durumu boş adla kaydedilmez.</summary>
    public static string ApproverName(string? value)
    {
        var by = (value ?? "").Trim();
        return by.Length > 80 ? by[..80] : by;
    }

    /// <summary>
    /// v2.3 (C12): onaylı etütte standart süreyi etkileyen değişikliğin türleri (tarayıcıdaki UNAPPROVE_REASONS, aynı sıra).
    /// Arayüz değişiklikten önce bir kez sorar; onaylanırsa RevokeApproval çağrılır.
    /// </summary>
    public static readonly string[] UnapproveReasons = { "measure", "recordAdd", "recordEdit", "recordDelete", "excluded", "step", "settings", "allowance" };
    /// <summary>Onay kaldırma kaydının başı (iki dilde); not sınıra gelince önce en eski bu kayıtlar atılır.</summary>
    public static readonly string[] UnapprovePrefixes = { "Onay kaldırıldı:", "Approval removed:" };
    private const string NoteSep = " | ";

    /// <summary>
    /// Etüt notuna onay kaldırma kaydı ekler; not 200 karakteri geçmez (tarayıcıdaki appendApprovalNote). Sığmazsa önce en eski
    /// onay kaldırma kayıtları, yine sığmazsa kullanıcının notunun sonu ("…" ile) kısaltılır; yeni kayıt her zaman tam kalır.
    /// </summary>
    public static string AppendApprovalNote(string? note, string entry)
    {
        var add = (entry ?? "").Trim();
        if (add.Length > MaxText) add = add[..MaxText];
        var text = (note ?? "").Trim();
        var parts = text.Length > 0 ? text.Split(NoteSep).ToList() : new List<string>();
        int Len() => string.Join(NoteSep, parts.Append(add)).Length;
        while (Len() > MaxText)
        {
            int i = parts.FindIndex(p => UnapprovePrefixes.Any(x => p.Trim().StartsWith(x, StringComparison.Ordinal)));
            if (i < 0) break;
            parts.RemoveAt(i);
        }
        if (Len() > MaxText)
        {
            int room = MaxText - add.Length - NoteSep.Length - 1;
            var user = string.Join(NoteSep, parts);
            parts = room > 0 ? new List<string> { user[..Math.Min(room, user.Length)].TrimEnd() + "…" } : new List<string>();
        }
        return string.Join(NoteSep, parts.Append(add));
    }

    /// <summary>
    /// C12: onayı kaldırır (tarayıcıdaki revokeApproval). Durum Taslak'a döner, onaylayan ve onay tarihi boşalır, kayıt etüt
    /// notuna (Info["Note"]) düşer; böylece Excel'de ve pakette görünür. Etüt onaylı değilse hiçbir şey yapmaz ve false döner.
    /// </summary>
    public static bool RevokeApproval(Study study, string entry)
    {
        if (CleanStatus(study.Status) != "approved") return false;
        study.Status = "";
        study.ApprovedBy = "";
        study.ApprovedAt = "";
        var info = CleanInfo(study.Info);
        info["Note"] = AppendApprovalNote(info.GetValueOrDefault("Note"), entry);
        study.Info = info;
        return true;
    }

    /// <summary>İşaretli kayıtların süresi, adımları (ilk görülme sırasıyla) ve ölçülen bütün süre.</summary>
    private static MarkedTimeResult MarkedTime(Study study, string mark)
    {
        long ms = 0, all = 0;
        var steps = new List<string>();
        foreach (var o in study.Observations.Where(o => o.EndMs > o.StartMs))
        {
            all += o.EndMs - o.StartMs;
            if (o.Mark != mark) continue;
            ms += o.EndMs - o.StartMs;
            if (!steps.Contains(o.Step)) steps.Add(o.Step);
        }
        return new MarkedTimeResult(ms, all, steps);
    }
    /// <summary>Gözlenen kayıp: standart süreye girmez, sınıf paylarında NVA sayılır (inceleme C19).</summary>
    public static MarkedTimeResult LossTime(Study study) => MarkedTime(study, "loss");
    /// <summary>Ölçüm hatası diye çıkarılan süre: hiçbir hesaba girmez, ayrıca yazılır.</summary>
    public static MarkedTimeResult ErrorTime(Study study) => MarkedTime(study, "error");
    /// <summary>İş yapıldı ama süresi güvenilmez: süresi hiçbir hesaba girmez, ayrıca yazılır. Web: unreliableTime.</summary>
    public static MarkedTimeResult UnreliableTime(Study study) => MarkedTime(study, "unreliable");

    /// <summary>
    /// Toplamı %100 olan paylar ekranda da 100 etsin: hepsi aşağı yuvarlanır, kalan birimler kesri en büyük olana verilir
    /// (eşitlikte önce gelene). Yalnız gösterim içindir; hesap ve Excel yuvarlanmamış değeri kullanır. Web: roundShares.
    /// </summary>
    public static double[] RoundShares(IReadOnlyList<double> values, int digits = 0)
    {
        double k = Math.Pow(10, digits);
        var low = values.Select(v => Math.Floor(v * k + 1e-7)).ToArray();
        double left = Math.Round(values.Sum() * k, MidpointRounding.AwayFromZero) - low.Sum();
        foreach (int i in Enumerable.Range(0, values.Count).OrderByDescending(i => Math.Round((values[i] * k - low[i]) * 1e6, MidpointRounding.AwayFromZero)))
        {
            if (left <= 0) break;
            low[i]++; left--;
        }
        return low.Select(v => v / k).ToArray();
    }

    /// <summary>
    /// Ölçülen sürenin sınıflara dağılımı (ms): hata ve süresi güvenilmez hariç; kayıp NVA sayılır. Sınıfsız = "". Web: classShares.
    /// v2.5.3: aynı an iki kez sayılmaz. Eşzamanlı (iç iş) adımın kaydının başka bir kaydın içine düşen kısmı ev sahibinin
    /// sınıfında zaten sayılmıştır; yalnız dışarıda kalan kısmı kendi sınıfına eklenir, içeride kalan ConcurrentMs olarak döner
    /// (Hines, P. &amp; Rich, N. (1997). The seven value stream mapping tools. IJOPM 17(1), 46–64).
    /// </summary>
    public static (Dictionary<string, long> ByClass, long AllMs, long ConcurrentMs) ClassShares(Study study)
    {
        var by = new Dictionary<string, long> { ["VA"] = 0, ["SVA"] = 0, ["NVA"] = 0, [""] = 0 };
        var inner = ConcurrentSteps(study);
        var counted = study.Observations.Where(o => (o.Mark is "" or "loss") && o.EndMs > o.StartMs).ToList();
        var union = new List<long[]>();
        foreach (var o in counted.Where(x => !inner.Contains(x.Step)).OrderBy(x => x.StartMs).ThenBy(x => x.EndMs))
        {
            if (union.Count > 0 && o.StartMs <= union[^1][1]) union[^1][1] = Math.Max(union[^1][1], o.EndMs);
            else union.Add(new[] { o.StartMs, o.EndMs });
        }
        long all = 0, concurrent = 0;
        foreach (var o in counted)
        {
            long ms = o.EndMs - o.StartMs;
            if (inner.Contains(o.Step))
            {
                long covered = union.Sum(u => Math.Max(0, Math.Min(u[1], o.EndMs) - Math.Max(u[0], o.StartMs)));
                concurrent += covered;
                ms -= covered;
            }
            by[o.Mark == "loss" ? "NVA" : o.Classification] += ms;
            all += ms;
        }
        return (by, all, concurrent);
    }

    /// <summary>v2.5.3: tempo için kaynak ölçek (Niebel &amp; Freivalds 2009, 12. bs., s. 362: 50–150). Web: PACE_SCALE.</summary>
    public const double PaceLow = 50, PaceHigh = 150, PaceMax = 300;
    /// <summary>Kullanıcı kararı (19 Aralık 2026): tempo %10–%300 dışında reddedilir (genel, adım, kayıt). Web: PACE_MIN, paceValid.</summary>
    public const double PaceMin = 10;
    public static bool PaceValid(double v) => double.IsFinite(v) && v >= PaceMin && v <= PaceMax;
    /// <summary>Kullanıcı kararı (19 Aralık 2026): pay %40'ın üstündeyse "olağan dışı yüksek" uyarısı; hesap değişmez. Web: ALLOWANCE_HIGH, allowanceHigh.</summary>
    public const double AllowanceHighLimit = 40;
    public static bool AllowanceHigh(Settings s) => double.IsFinite(s.Allowance) && s.Allowance > AllowanceHighLimit + 1e-9;
    public static bool PaceOutOfScale(double v) => double.IsFinite(v) && (v < PaceLow - 1e-9 || v > PaceHigh + 1e-9);
    /// <summary>
    /// v2.5.3: kaynak ölçeğin dışındaki tempolar: genel tempo (yoksa null), 300'ü aşıyor mu, adıma özel tempolar ve puanlı
    /// kayıt sayısı. Hesap değişmez, değer engellenmez; yalnız uyarı içindir. Web: paceWarnings.
    /// </summary>
    public static (double? General, bool OverMax, IReadOnlyList<(string Step, double Pace)> Steps, int Records) PaceWarnings(Study study)
    {
        var s = study.Settings;
        var steps = (study.StepPace ?? new Dictionary<string, double>()).Where(p => PaceOutOfScale(p.Value)).Select(p => (p.Key, p.Value)).ToList();
        int records = study.Observations.Count(o => o.Rating is double r && PaceOutOfScale(r));
        return (PaceOutOfScale(s.Pace) ? s.Pace : null, s.Pace > PaceMax + 1e-9, steps, records);
    }

    /// <summary>Bir adımın kayıp olarak işaretlenmiş kayıtlarının toplam süresi (sn); yoksa null.</summary>
    public static double? StepLossSeconds(Study study, string step)
    {
        long ms = study.Observations.Where(o => o.Step == step && o.Mark == "loss" && o.EndMs > o.StartMs).Sum(o => o.EndMs - o.StartMs);
        return ms > 0 ? ms / 1000d : null;
    }

    // ------------------------------------------------------------ v2.5: bir etütte birden çok video (Web: CLIP_MS ve ardından gelenler)

    /// <summary>Her video kendi zaman dilimini alır: n. videonun konumu = n × ClipMs + videodaki konum (ilk video n = 0).</summary>
    public const long ClipMs = 1_000_000_000;
    public const int MaxVideos = 20;
    public static int ClipOf(long ms) => (int)(ms / ClipMs);
    public static long LocalMs(long ms) => ms % ClipMs;
    public static long ClipBase(int clip) => clip * ClipMs;
    public static int VideoCount(Study study) => 1 + study.ExtraVideos.Count;
    public static string ClipName(Study study, int clip) => clip == 0 ? study.VideoLabel : clip <= study.ExtraVideos.Count ? study.ExtraVideos[clip - 1].Name : "";
    public static string ClipOperator(Study study, int clip) =>
        (clip == 0 ? study.Info.GetValueOrDefault("Operator") : clip <= study.ExtraVideos.Count ? study.ExtraVideos[clip - 1].Operator : null) ?? "";

    /// <summary>Ad ve operatör temizlenir; bilgisayardaki yol (Path) paketten alınmaz ve pakete yazılmaz.</summary>
    public static List<ExtraVideo> CleanExtraVideos(IEnumerable<ExtraVideo?>? list) =>
        (list ?? Array.Empty<ExtraVideo?>()).Take(MaxVideos - 1).Select(v => new ExtraVideo
        {
            Name = (Clip(v?.Name, 260) ?? "").Replace('\\', '/').Split('/')[^1] is { Length: > 0 } name ? name : "video",
            Operator = Clip(v?.Operator, MaxText)
        }).ToList();

    /// <summary>Ölçümün kapsamı: ölçüm yapılan video ve adı yazılmış farklı operatör sayısı.</summary>
    public static (int Videos, int Operators) MeasureScope(Study study)
    {
        var times = study.IsSampling ? study.Samples.Select(x => x.AtMs ?? 0)
            : study.Observations.Where(o => !o.Excluded && o.EndMs > o.StartMs).Select(o => o.StartMs);
        var clips = times.Select(ClipOf).Distinct().ToList();
        var names = clips.Select(c => ClipOperator(study, c).Trim()).Where(x => x.Length > 0).Distinct().ToList();
        return (clips.Count, names.Select(NameKeys([names])).Distinct().Count());
    }

    /// <summary>Videolara göre çevrim: tam çevrim sayısı ve ortalama çevrim süresi. Tek videoda boş liste.</summary>
    public static IReadOnlyList<VideoSpreadRow> VideoSpread(Study study)
    {
        if (VideoCount(study) < 2) return Array.Empty<VideoSpreadRow>();
        var clipOfCycle = study.Observations.Where(o => !o.Excluded && o.EndMs > o.StartMs).GroupBy(o => o.Cycle).ToDictionary(g => g.Key, g => g.Min(o => ClipOf(o.StartMs)));
        var rows = StudyCycleSpread(study).Rows.Where(c => !c.Incomplete).ToList();
        return Enumerable.Range(0, VideoCount(study)).Select(clip =>
        {
            var own = rows.Where(c => clipOfCycle[c.Cycle] == clip).ToList();
            return new VideoSpreadRow(clip, ClipName(study, clip), ClipOperator(study, clip), own.Count, own.Count > 0 ? own.Sum(c => c.Elapsed) / own.Count : null);
        }).ToList();
    }

    /// <summary>General Electric (Erie Works) Time Study Manual tablosu: çevrim süresi üst sınırı (dk) → önerilen çevrim.</summary>
    private static readonly (double Minutes, int Cycles)[] CycleTable =
        { (0.1, 200), (0.25, 100), (0.5, 60), (0.75, 40), (1, 30), (2, 20), (5, 15), (10, 10), (20, 8), (40, 5), (double.PositiveInfinity, 3) };

    /// <summary>Floor: sonucun "ön sonuç" sayılmadığı en az çevrim; Table: tablonun önerisi (tam çevrim yoksa null). Web: recommendedCycles.</summary>
    public static (int Floor, int? Table) RecommendedCycles(Study study, double? mean = null)
    {
        double m = mean ?? StudyCycleSpread(study).Mean ?? 0;
        int? table = m > 0 ? CycleTable.First(x => m / 60 <= x.Minutes + 1e-9).Cycles : null;
        return (Math.Min(study.Settings.Stable ? 5 : 10, table ?? int.MaxValue), table);
    }

    /// <summary>
    /// ILO'nun önerdiği paylar, normal sürenin yüzdesi (Kanawaty 1992; Niebel ve Freivalds 2009, Tabla 11.9); tablonun birinci sütunu.
    /// v2.6.1 (kullanıcı kararı): tablodaki zihinsel yük ve usandırıcılık soru değildir; kutunun altındaki not kendi tolerans ya da
    /// tempo değerine eklenmesini söyler. Tekdüzelik zihinsel yetinin tekrarıdır (Niebel ve Freivalds 2009, s. 376). Sıra ekrandaki sıradır.
    /// Web: ALLOWANCE_FACTORS.
    /// </summary>
    public static readonly IReadOnlyDictionary<string, int[]> AllowanceFactors = new Dictionary<string, int[]>
    {
        ["Posture"] = new[] { 0, 2, 4, 9 }, ["Light"] = new[] { 0, 2, 5 }, ["Noise"] = new[] { 0, 2, 5 },
        ["Attention"] = new[] { 0, 2, 5 }, ["Monotony"] = new[] { 0, 1, 4 }
    };
    /// <summary>Tablonun ikinci sütunu (kişisel ihtiyaç %7), yalnız farklı satırlar (Abu Bakar vd. Tablo 3). Web: ALLOWANCE_FACTORS_SECOND.</summary>
    public static readonly IReadOnlyDictionary<string, int[]> AllowanceFactorsSecond = new Dictionary<string, int[]>
    {
        ["Posture"] = new[] { 0, 4, 7, 11 }
    };
    /// <summary>Kişisel ihtiyaç payı seçenekleri: birinci ve ikinci sütun. Web: PERSONAL_OPTIONS.</summary>
    public static readonly int[] PersonalOptions = { 5, 7 };
    /// <summary>Öneri kutusundaki başlıklar ve sorular; "Weight" kg kutusudur. Web: ALLOWANCE_GROUPS.</summary>
    public static readonly (string Group, string[] Keys)[] AllowanceGroups =
        { ("Body", new[] { "Posture", "Weight" }), ("Environment", new[] { "Light", "Noise" }), ("Mental", new[] { "Attention", "Monotony" }) };
    /// <summary>İkinci sütunun yük satırlarının bittiği ağırlık (kg; Abu Bakar vd. Tablo 4). Web: SECOND_COLUMN_MAX_KG.</summary>
    public const double SecondColumnMaxKg = 20;
    public const double PoundKg = 0.45359237;
    /// <summary>Niebel ve Freivalds 2009, Tablo 11.9, s. 456. Kg karşılığı ve ara değerin üst satıra yuvarlanması bizim. Web: WEIGHT_TABLE.</summary>
    public static readonly (int Pounds, int Percent)[] WeightTable =
        { (5, 0), (10, 1), (15, 2), (20, 3), (25, 4), (30, 5), (35, 7), (40, 9), (45, 11), (50, 13), (60, 17), (70, 22) };

    /// <summary>
    /// Kişisel ihtiyaç (kullanıcının yazdığı oran) + temel yorgunluk 4 + koşullar; second verilmezse %7 eski etüdün ikinci sütunudur; kg tablonun bir üst satırına yuvarlanır. İkinci sütunda yük payı
    /// birinci sütundan alınır (WeightFirstColumn) ve 20 kg üstü OverWeight. Web: suggestAllowance.
    /// </summary>
    public static AllowanceSuggestion SuggestAllowance(IReadOnlyDictionary<string, int> answers, double weightKg, double personal = 5, bool? column2 = null)
    {
        if (!PersonalValid(personal)) personal = PersonalOptions[0];
        bool second = column2 ?? personal == PersonalOptions[1];
        double kg = double.IsFinite(weightKg) ? Math.Max(0, weightKg) : (weightKg > 0 ? double.MaxValue : 0);
        double pounds = kg / PoundKg;
        int row = Array.FindIndex(WeightTable, x => pounds <= x.Pounds + 1e-9);
        int weight = (row < 0 ? WeightTable[^1] : WeightTable[row]).Percent;
        var lines = new List<AllowanceLine>();
        if (personal > 0) lines.Add(new("Personal", null, null, personal));
        lines.Add(new("Basic", null, null, 4));
        int fatigue = 4;
        foreach (var (_, keys) in AllowanceGroups)
            foreach (var key in keys)
            {
                if (key == "Weight") { if (weight > 0) lines.Add(new("Weight", null, kg, weight)); fatigue += weight; continue; }
                var values = second && AllowanceFactorsSecond.TryGetValue(key, out var alt) ? alt : AllowanceFactors[key];
                if (!answers.TryGetValue(key, out int i) || i < 0 || i >= values.Length) continue;
                if (values[i] > 0) lines.Add(new(key, i, null, values[i]));
                fatigue += values[i];
            }
        return new AllowanceSuggestion(personal, fatigue, personal + fatigue, row < 0 || (second && kg > SecondColumnMaxKg), lines, second && weight > 0);
    }

    /// <summary>Saklanan cevaplarla öneri (Personal, Weight ve soru dizinleri tek sözlükte). Web: suggestAllowance(answers).</summary>
    public static AllowanceSuggestion SuggestAllowance(IReadOnlyDictionary<string, double> answers, bool? column2 = null) =>
        SuggestAllowance(answers.Where(p => AllowanceFactors.ContainsKey(p.Key)).ToDictionary(p => p.Key, p => (int)p.Value),
            answers.TryGetValue("Weight", out var kg) ? kg : 0, answers.TryGetValue("Personal", out var pe) ? pe : 5, column2);
    public static bool PersonalValid(double value) => double.IsFinite(value) && value >= 0 && value < 100;

    /// <summary>
    /// "Bu oranı yaz" ile saklanan cevaplar (v2.6, isteğe bağlı): Personal (kullanıcının yazdığı oran, 0 ile 100 arası) zorunlu, soru dizini 1..n−1 tamsayı, Weight &gt; 0
    /// (1000 ile sınırlı). Sıra: Personal, sonra soruların sırası. Web: cleanAllowanceAnswers.
    /// </summary>
    public static Dictionary<string, double> CleanAllowanceAnswers(IDictionary<string, double>? value)
    {
        var result = new Dictionary<string, double>();
        if (value is null || !value.TryGetValue("Personal", out var personal) || !PersonalValid(personal)) return result;
        result["Personal"] = personal;
        foreach (var (_, keys) in AllowanceGroups)
            foreach (var key in keys)
            {
                if (!value.TryGetValue(key, out var v) || !double.IsFinite(v)) continue;
                if (key == "Weight") { if (v > 0) result[key] = Math.Min(v, 1000); }
                else if (v == Math.Floor(v) && v > 0 && v < AllowanceFactors[key].Length) result[key] = v;
            }
        return result;
    }

    /// <summary>Excel ve ekran için öneri kalemleri: cevaplar saklıysa ve kişisel ihtiyaç ile yorgunluk kalemleri hâlâ önerininse. Web: allowanceBreakdown.</summary>
    public static IReadOnlyList<AllowanceLine> AllowanceBreakdown(Study study)
    {
        var answers = CleanAllowanceAnswers(study.AllowanceAnswers);
        if (answers.Count == 0) return Array.Empty<AllowanceLine>();
        var parts = MatchingParts(study.AllowanceParts, study.Settings.Allowance);
        // Önce kitaptaki tek sütun, tutmazsa eski etüdün ikinci sütunu (%7)
        foreach (bool column2 in answers["Personal"] == PersonalOptions[1] ? new[] { false, true } : new[] { false })
        {
            var s = SuggestAllowance(answers, column2);
            if (parts.GetValueOrDefault("Personal") == s.Personal && parts.TryGetValue("Fatigue", out var f) && f == s.Fatigue) return s.Lines;
        }
        return Array.Empty<AllowanceLine>();
    }

    /// <summary>İlk video adı (inceleme C51): yalnız dosya adı, en çok 260 karakter; bugünkü adla aynıysa boş (tarayıcıdaki cleanOriginalVideoName).</summary>
    public static string CleanOriginalVideoName(string? value, string current = "")
    {
        var name = (value ?? "").Trim().Replace('\\', '/').Split('/')[^1];
        if (name.Length > 260) name = name[..260];
        return name.Length > 0 && !string.Equals(name, current, StringComparison.OrdinalIgnoreCase) ? name : "";
    }

    /// <summary>Videoyu yeniden bağlarken ilk adı korur: ilk farklı bağlamada eski ad saklanır, ilk ada dönülünce silinir.</summary>
    public static void RelinkVideo(Study study, string path)
    {
        string before = study.VideoLabel;
        string picked = System.IO.Path.GetFileName(path);
        string original = study.OriginalVideoName.Length > 0 ? study.OriginalVideoName
            : before.Length > 0 && !string.Equals(before, picked, StringComparison.OrdinalIgnoreCase) ? before : "";
        study.Video = path;
        study.OriginalVideoName = CleanOriginalVideoName(original, picked);
    }

    /// <summary>Kaldığı yerden devam: son geçerli kaydın ardındaki adım ve çevrim; video son kaydın bitişine gider.</summary>
    public static ResumePoint Resume(Study study)
    {
        var list = study.Steps.Select(x => x.Name).ToList();
        var rows = study.Observations.OrderBy(o => o.EndMs).ThenBy(o => o.StartMs).ToList();
        long? at = rows.Count > 0 ? rows[^1].EndMs : null;
        var last = rows.AsEnumerable().Reverse().FirstOrDefault(o => !o.Excluded && list.Contains(o.Step));
        if (last is null) return new ResumePoint(0, Math.Max(1, study.Observations.Select(o => o.Cycle).DefaultIfEmpty(1).Max()), at);
        int i = list.IndexOf(last.Step);
        return i + 1 < list.Count ? new ResumePoint(i + 1, last.Cycle, at) : new ResumePoint(0, last.Cycle + 1, at);
    }
}

/// <summary>
/// Ölçüm sırası (tarayıcıdaki selectStep / afterRecord / advance): sıradaki adım ve çevrim.
/// Kapsam dışı kayıt sırayı ilerletmez; elle başka adıma geçilmişse önceki adıma döner.
/// </summary>
public sealed class MeasureFlow
{
    public int Index { get; set; }
    public int? Resume { get; set; }
    public int Cycle { get; set; } = 1;

    /// <summary>Elle adım seçimi; önceki adım hatırlanır.</summary>
    public void Select(int index, int count)
    {
        if (index < 0 || index >= count) return;
        if (index != Index) Resume = Index;
        Index = index;
    }

    /// <summary>Sıradaki adıma geçer; son adımdan sonra ilk adıma döner ve çevrimi artırır.</summary>
    public void Advance(int count)
    {
        if (Index + 1 < count) Index++;
        else { Index = 0; Cycle++; }
    }

    public void AfterRecord(bool excluded, bool autoAdvance, int count)
    {
        if (excluded)
        {
            if (Resume is int r && r < count) Index = r;
            Resume = null;
            return;
        }
        Resume = null;
        if (autoAdvance) Advance(count);
    }

    /// <summary>Yeni adım eklendi ve seçildi (araya giren bir kayıtsa sonra önceki adıma dönülür).</summary>
    public void Added(int count)
    {
        if (count > 1) Resume = Index;
        Index = count - 1;
    }

    public void Clamp(int count)
    {
        if (Index >= count) Index = Math.Max(0, count - 1);
    }
}
