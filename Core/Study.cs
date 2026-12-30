using System.Text.Json;
using System.Text.Json.Serialization;
using MathNet.Numerics.Distributions;

namespace VideoZamanEtudu;

public sealed class Observation
{
    public long StartMs { get; set; }
    public long EndMs { get; set; }
    public double Seconds => (EndMs - StartMs) / 1000d;
    public string Step { get; set; } = "Adım";
    public string Classification { get; set; } = "";
    public bool Excluded { get; set; }
    public int Cycle { get; set; } = 1;

    private string? note;
    /// <summary>Kayıt notu (v2, isteğe bağlı): boşsa yazılmaz; en fazla 200 karakter. Metin olmayan değer okunurken yok sayılır.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    [JsonConverter(typeof(LenientStringConverter))]
    public string? Note { get => note; set => note = StudyRules.CleanNote(value); }

    private double? rating;
    /// <summary>Kayıt başına tempo puanı (%, v2.1, isteğe bağlı): en az 10, en fazla 300; değilse yok.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    [JsonConverter(typeof(LenientNumberConverter))]
    public double? Rating { get => rating; set => rating = StudyRules.CleanRating(value); }

    private bool? loss;
    /// <summary>v2.5: gözlenen kayıp (standarda girmez, israf payına girer). Yalnız Excluded kayıtta anlamlıdır; yoksa yazılmaz. Web: Observation.Loss.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    [JsonConverter(typeof(LenientBoolConverter))]
    public bool? Loss { get => Excluded && loss == true ? true : null; set => loss = value; }

    private bool? unreliable;
    /// <summary>İş yapıldı ama süresi güvenilmez: ortalamaya girmez, adımın çevrimdeki tekrarı sayılır. Yalnız Excluded kayıtta anlamlıdır; yoksa yazılmaz. Web: Observation.Unreliable.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    [JsonConverter(typeof(LenientBoolConverter))]
    public bool? Unreliable { get => Excluded && loss != true && unreliable == true ? true : null; set => unreliable = value; }

    /// <summary>Hesaptaki yeri: "" standarda girer, "loss" kayıp, "unreliable" süresi güvenilmez, "error" ölçüm hatası, yanlış basıldı (eski kayıtlar ve eski "kapsam dışı"). Web: recordMark.</summary>
    [JsonIgnore]
    public string Mark
    {
        get => !Excluded ? "" : Loss == true ? "loss" : Unreliable == true ? "unreliable" : "error";
        set { Excluded = value is "loss" or "error" or "unreliable"; loss = value == "loss" ? true : null; unreliable = value == "unreliable" ? true : null; }
    }
}

/// <summary>v2.5: etüde eklenen başka bir video. Path yalnız bu bilgisayardaki kayıttadır, pakete yazılmaz.</summary>
public sealed class ExtraVideo
{
    [JsonConverter(typeof(LenientStringConverter))] public string Name { get; set; } = "";
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull), JsonConverter(typeof(LenientStringConverter))]
    public string? Operator { get; set; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull), JsonConverter(typeof(LenientStringConverter))]
    public string? Path { get; set; }
}

/// <summary>Adım listesindeki bir iş adımı: ad, sınıf, bitiş anı açıklaması (v2); tür, istasyon, israf, fikir, kare (v2.1).</summary>
public sealed class StepDef
{
    [JsonConverter(typeof(LenientStringConverter))] public string Name { get; set; } = "";
    [JsonConverter(typeof(LenientStringConverter))] public string Classification { get; set; } = "";
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull), JsonConverter(typeof(LenientStringConverter))]
    public string? Note { get; set; }
    /// <summary>Manual, Machine, Walk, Wait (standart iş tablosu).</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull), JsonConverter(typeof(LenientStringConverter))]
    public string? Type { get; set; }
    /// <summary>Hat dengelemede istasyon / operatör adı.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull), JsonConverter(typeof(LenientStringConverter))]
    public string? Station { get; set; }
    /// <summary>7 israftan biri (Transport, Inventory, Motion, Waiting, Overproduction, Overprocessing, Defects).</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull), JsonConverter(typeof(LenientStringConverter))]
    public string? Waste { get; set; }
    /// <summary>İyileştirme fikri.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull), JsonConverter(typeof(LenientStringConverter))]
    public string? Idea { get; set; }
    /// <summary>Adım karesi (ms): storyboard görseli.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull), JsonConverter(typeof(LenientLongConverter))]
    public long? FrameMs { get; set; }
    /// <summary>v2.3 eşzamanlı (iç iş): başka adımın içinde yapılır; ölçülür, ayrı gösterilir, operatör süresine eklenmez. Yalnız true yazılır.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull), JsonConverter(typeof(LenientBoolConverter))]
    public bool? Concurrent { get; set; }

    /// <summary>Bütün alanlarıyla kopya. Alan alan kopyalamak yeni eklenen alanı düşürüyordu (v2.3'te Concurrent).</summary>
    public StepDef Copy() => (StepDef)MemberwiseClone();
}

/// <summary>İş örneklemesi kategorisi (v2.1).</summary>
public sealed class SampleCategory
{
    [JsonConverter(typeof(LenientStringConverter))] public string Name { get; set; } = "";
    [JsonConverter(typeof(LenientStringConverter))] public string Classification { get; set; } = "";
}

/// <summary>İş örneklemesi gözlemi: videodaki an ve o anda görülen kategori (v2.1).</summary>
public sealed class Sample
{
    [JsonConverter(typeof(LenientLongConverter))] public long? AtMs { get; set; }
    [JsonConverter(typeof(LenientStringConverter))] public string Category { get; set; } = "";
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull), JsonConverter(typeof(LenientStringConverter))]
    public string? Note { get; set; }
}

/// <summary>Sayı bekleyen isteğe bağlı alan: başka türde değer gelirse null okunur.</summary>
public sealed class LenientNumberConverter : JsonConverter<double?>
{
    public override double? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.Number && reader.TryGetDouble(out var v)) return v;
        reader.Skip();
        return null;
    }
    public override void Write(Utf8JsonWriter writer, double? value, JsonSerializerOptions options)
    {
        if (value is double v) writer.WriteNumberValue(v); else writer.WriteNullValue();
    }
}

/// <summary>Tam sayı bekleyen isteğe bağlı alan (ms): ondalık, metin ya da sınır dışı değer null okunur.</summary>
public sealed class LenientLongConverter : JsonConverter<long?>
{
    public override long? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.Number && reader.TryGetInt64(out var v)) return v;
        reader.Skip();
        return null;
    }
    public override void Write(Utf8JsonWriter writer, long? value, JsonSerializerOptions options)
    {
        if (value is long v) writer.WriteNumberValue(v); else writer.WriteNullValue();
    }
}

/// <summary>Mantıksal değer bekleyen isteğe bağlı alan: başka türde değer gelirse null okunur.</summary>
public sealed class LenientBoolConverter : JsonConverter<bool?>
{
    public override bool? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.True) return true;
        if (reader.TokenType == JsonTokenType.False) return false;
        reader.Skip();
        return null;
    }
    public override void Write(Utf8JsonWriter writer, bool? value, JsonSerializerOptions options)
    {
        if (value is bool v) writer.WriteBooleanValue(v); else writer.WriteNullValue();
    }
}

/// <summary>Metin bekleyen isteğe bağlı alan: başka türde değer gelirse null okunur (paketi reddettirmez).</summary>
public sealed class LenientStringConverter : JsonConverter<string?>
{
    public override string? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.String) return reader.GetString();
        reader.Skip();
        return null;
    }
    public override void Write(Utf8JsonWriter writer, string? value, JsonSerializerOptions options)
    {
        if (value is null) writer.WriteNullValue(); else writer.WriteStringValue(value);
    }
}

public sealed class Study
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = "";
    public string Code { get; set; } = "";
    public string Video { get; set; } = "";
    public string ExpectedVideoName { get; set; } = "";
    public string VideoLabel => Video.Length > 0 ? System.IO.Path.GetFileName(Video) : ExpectedVideoName;
    public DateTime Updated { get; set; } = DateTime.Now;
    public List<Observation> Observations { get; set; } = new();
    public Settings Settings { get; set; } = new();
    public Dictionary<string, int> Frequency { get; set; } = new();

    // v2 (tarayıcı v1.5–v1.7 ile aynı): hepsi isteğe bağlı.
    /// <summary>Süreç sırasıyla adım listesi.</summary>
    public List<StepDef> Steps { get; set; } = new();
    /// <summary>Etüt bilgileri: Operator, Station, Shift, Date, Observer, Note.</summary>
    public Dictionary<string, string> Info { get; set; } = new();
    /// <summary>Adıma özel tempo (%). Yoksa genel tempo.</summary>
    public Dictionary<string, double> StepPace { get; set; } = new();
    /// <summary>Çevrimde kaç kez: kullanıcının elle yazdığı tekrar sayısı (1-999). Yoksa kayıtlardan sayılır. Web: Study.StepTimes.</summary>
    public Dictionary<string, int> StepTimes { get; set; } = new();
    /// <summary>Takt süresi (sn).</summary>
    public double? Takt { get; set; }
    /// <summary>Tolerans kalemleri (Personal, Fatigue, Delay, Other); toplamları Settings.Allowance'a eşittir.</summary>
    public Dictionary<string, double> AllowanceParts { get; set; } = new();
    /// <summary>v2.6: "Bu oranı yaz" ile yazılan ILO önerisinin cevapları (Personal 5/7, Weight kg, soru dizinleri). Web: Study.AllowanceAnswers.</summary>
    public Dictionary<string, double> AllowanceAnswers { get; set; } = new();

    // v2.1 iş örneklemesi: StudyType "sampling" ise ölçüm yerine Samples kullanılır.
    public string StudyType { get; set; } = "";
    public List<SampleCategory> Categories { get; set; } = new();
    public List<Sample> Samples { get; set; } = new();
    /// <summary>Hedef mutlak hata (yüzde puanı); boşsa 5.</summary>
    public double? SampleError { get; set; }
    [JsonIgnore] public bool IsSampling => StudyType == "sampling";

    // v2.2: etüdün amacına göre modüller (null = eski etüt, hepsi açık; boş liste = yalın araç yok), durum ve onay.
    public List<string>? Modules { get; set; }
    /// <summary>"" taslak, "done" tamamlandı, "approved" onaylandı, "reapprove" onaylanan sayı yeni hesap kuralıyla değişti.</summary>
    public string Status { get; set; } = "";
    public string ApprovedBy { get; set; } = "";
    /// <summary>Onay tarihi (yyyy-MM-dd).</summary>
    public string ApprovedAt { get; set; } = "";
    /// <summary>Sayısı hesap kuralı değişince değişen onayın kaydı; Status "reapprove" iken ve sonrasında durur. Web: Study.PriorApproval.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] public PriorApproval? PriorApproval { get; set; }
    /// <summary>v2.3: farklı adlı video bağlandıysa ilk video adı (inceleme C51); yoksa boş.</summary>
    public string OriginalVideoName { get; set; } = "";
    /// <summary>v2.4: tempo ve tolerans onayı: "pending", "confirmed"; boş = alan yok (eski etüt). Tarayıcı: Study.Basis.</summary>
    public string Basis { get; set; } = "";
    /// <summary>v2.5: ek videolar (ilki Video'dur). n. videonun konumları n × StudyRules.ClipMs'ten başlar. Web: Study.ExtraVideos.</summary>
    public List<ExtraVideo> ExtraVideos { get; set; } = new();
    /// <summary>Etüdün en son kaydedildiği hesap kuralı (Web: Rule). Yoksa eski sürüm; yalnız "sonuç değişti" bilgisi için, hesabı değiştirmez.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] public int? Rule { get; set; }
    public bool HasModule(string module) => Modules is null || Modules.Contains(module);
}

/// <summary>Önceki onay: onaylayan, tarih ve onaylanan süre (sn/çevrim; bilinmiyorsa null).</summary>
public sealed class PriorApproval
{
    [JsonConverter(typeof(LenientStringConverter))] public string By { get; set; } = "";
    [JsonConverter(typeof(LenientStringConverter))] public string At { get; set; } = "";
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull), JsonConverter(typeof(LenientNumberConverter))] public double? Total { get; set; }
}

public sealed class Settings
{
    public double Confidence { get; set; } = 95;
    public double TargetError { get; set; } = 5;
    public double Pace { get; set; } = 100;
    public double Allowance { get; set; }
    public bool RepeatedLow { get; set; }
    public int GroupMs { get; set; } = 100;
    public bool Stable { get; set; }

    private string? allowanceMethod;
    /// <summary>
    /// v2.3 pay yöntemi (tarayıcı: Settings.AllowanceMethod): "normal" = pay normal sürenin yüzdesi, Standart = Normal × (1 + p)
    /// (yeni etütlerin varsayılanı); "shift" = pay vardiyanın yüzdesi, Standart = Normal ÷ (1 − p). Yoksa (null: eski ya da
    /// içe alınan etüt) "shift" sayılır, sonuçlar değişmez. Geçersiz değer null okunur; null ise pakete yazılmaz.
    /// </summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    [JsonConverter(typeof(LenientStringConverter))]
    public string? AllowanceMethod { get => allowanceMethod; set => allowanceMethod = value is "normal" or "shift" ? value : null; }
    /// <summary>Kullanılan yöntem: "normal" ya da "shift".</summary>
    [JsonIgnore] public string Method => AllowanceMethod ?? "shift";
    private bool? machineAllowance;
    /// <summary>v2.5-v2.9 anahtarı: false ise makine adımına dinlenme payı eklenmezdi. 6. kuraldan beri hiç eklenmez; alan yalnız eski sonucu göstermek için saklanır (ResultChange). Web: Settings.MachineAllowance.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    [JsonConverter(typeof(LenientBoolConverter))]
    public bool? MachineAllowance { get => machineAllowance; set => machineAllowance = value == false ? false : null; }
    private double? machineRate;
    /// <summary>Makine payı (%): malzeme bekleme, bozulma, hız kaybı. Kullanıcı yazar; yoksa (null) 0. Yalnız makine adımına, dinlenme payıyla aynı yöntemle eklenir. 0 ile 100 dışındaki değer null okunur. Web: Settings.MachineRate.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    [JsonConverter(typeof(LenientNumberConverter))]
    public double? MachineRate { get => machineRate; set => machineRate = value is > 0 and < 100 ? value : null; }
    private bool? allowanceEntered;
    /// <summary>Pay 0 iken: true bilerek yazıldı, false boş bırakıldı; yoksa (null) eski etüt. Pay 0 değilse anlamsızdır, yazılmaz. Web: Settings.AllowanceEntered.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    [JsonConverter(typeof(LenientBoolConverter))]
    public bool? AllowanceEntered { get => Allowance == 0 ? allowanceEntered : null; set => allowanceEntered = value; }
    private string? repeatedRule;
    /// <summary>
    /// v2.5.3 (tarayıcı v1.13.4: Settings.RepeatedRule): "tekrar eden süre" yönteminin kuralı. "lowest" = en az iki kez görülen
    /// grupların en kısası; Toyota'nın "lowest repeatable time" tanımı (Rother, M. &amp; Harris, R. (2001). Creating Continuous Flow.
    /// Lean Enterprise Institute, "What Is the Work?"). Yoksa (null) v2.5.2 ve önceki kural, en kalabalık grup (mod): kaydedilmiş
    /// etütlerin standart süresi sessizce değişmez. Geçersiz değer null okunur; null ise pakete yazılmaz.
    /// </summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    [JsonConverter(typeof(LenientStringConverter))]
    public string? RepeatedRule { get => repeatedRule; set => repeatedRule = value == "lowest" ? value : null; }
    /// <summary>Kullanılan tekrar kuralı: "lowest" ya da "mode".</summary>
    [JsonIgnore] public string Rule => RepeatedRule ?? "mode";
    /// <summary>Normal süreye payı uygular.</summary>
    public double WithAllowance(double normal) => WithRate(normal, Allowance);
    /// <summary>Normal süreye makine payını uygular.</summary>
    public double WithMachineRate(double normal) => WithRate(normal, MachineRate ?? 0);
    private double WithRate(double normal, double rate) => Method == "normal" ? normal * (1 + rate / 100) : normal / (1 - rate / 100);
    /// <summary>Yeni açılan etüdün ayarları: pay normal sürenin yüzdesi.</summary>
    public static Settings ForNewStudy() => new() { AllowanceMethod = "normal" };

    public void Validate()
    {
        if (!double.IsFinite(Confidence) || Confidence <= 0 || Confidence >= 100 ||
            !double.IsFinite(TargetError) || TargetError <= 0 || !StudyRules.PaceValid(Pace) ||
            !double.IsFinite(Allowance) || Allowance < 0 || Allowance >= 100 || GroupMs <= 0)
            throw StudyRules.Keyed(new ArgumentException("Güven 0–100 arasında, tempo %10–%300 arasında, hedef hata pozitif, tolerans %0–%100 aralığında (%100 hariç) ve grup hassasiyeti pozitif olmalı."), "settings.invalid");
    }
}

public record DurationGroup(double Seconds, int Count);
public record StepResult(string Step, int Count, int Excluded, double? Mean, double? Median,
    double? Min, double? Max, double? Deviation, double? CriticalT, double? ErrorPercent,
    string Sufficiency, double? Base, double? Normal, double? Standard, double Every,
    double? Contribution, string Method, IReadOnlyList<DurationGroup> Groups, double Pace = 100, int Rated = 0, bool Concurrent = false, bool Machine = false,
    double Times = 1, IReadOnlyList<int>? UnsureCycles = null, bool Waiting = false,
    double Rate = 0, bool TimesSet = false, int Seen = 0, int OutOf = 0, string SeenAs = "", double Overrun = 0, bool OneCycle = false)
{
    /// <summary>Çevrimdeki tekrarı kesin olmayan adım ve çevrimleri: "Koli al (çevrim 3, 10)"; kesinse boş. Web: unsureSteps.</summary>
    public string UnsureText(string cycleWord) => UnsureCycles is { Count: > 0 } u ? $"{Step} ({cycleWord} {string.Join(", ", u)})" : "";
    // Hesap adımları tablosu ara değerleri gösterir: Rate uygulanan pay (%), TimesSet tekrar elle yazıldı, Seen/OutOf/SeenAs adım her çevrimde görülmediyse (0 ve boş: yok).
    /// <summary>"Her N çevrim" hücresi: 1, 5, kayıtlardan bulunduysa kesirli olabilir (3 çevrimin 2'si: 1,5); çevrimde birden çoksa "1 (×3)". Web: everyText.</summary>
    public string EveryText(System.Globalization.CultureInfo culture) => Times > 1 ? $"{EveryOnly(culture)} (×{Times.ToString("0.##", culture)})" : EveryOnly(culture);
    public string EveryOnly(System.Globalization.CultureInfo culture) => Every.ToString("0.##", culture);
}
/// <summary>Concurrent (v2.3): eşzamanlı (iç iş) adımların çevrimdeki süresi (sn); iş yükünün içindedir, geçen süreye eklenmez.</summary>
public record CycleResult(int Cycle, double Elapsed, double Workload, double Concurrent = 0);

public static class Analysis
{
    /// <summary>rule: yalnız eski sonucu göstermek için (StudyRules.ResultChange); hesap her yerde bugünkü kuralla yapılır.</summary>
    public static IReadOnlyList<StepResult> Steps(Study study, int rule = StudyRules.CurrentRule)
    {
        var settings = study.Settings;
        settings.Validate();
        var inner = StudyRules.ConcurrentSteps(study);
        // Makinenin hızı operatörün temposuna bağlı değildir: makine adımında (adıma özel tempo yoksa) tempo 100.
        // Beklemede tempo yoktur, bekleyen kişi hızlı bekleyemez: genel tempo da, adıma ya da kayda yazılan tempo da uygulanmaz.
        HashSet<string> Typed(string type) => study.Steps.Where(x => x.Type == type).Select(x => x.Name).ToHashSet();
        var machine = Typed("Machine");
        var waiting = rule < 5 ? new HashSet<string>() : Typed("Wait");
        var manual = rule < 4 ? new Dictionary<string, int>() : StudyRules.CleanStepTimes(study.StepTimes);
        bool oneCycle = study.Observations.Where(x => !x.Excluded && x.EndMs > x.StartMs).Select(x => x.Cycle).Distinct().Count() < 2, single = rule < 4 && oneCycle;
        var cutNow = StudyRules.CutCycles(study, rule < 8);
        IReadOnlySet<int> cut = rule < 2 ? new HashSet<int>() : cutNow;
        var full = study.Observations.Where(x => x.EndMs > x.StartMs && x.Mark is "" or "unreliable" && !cutNow.Contains(x.Cycle)).Select(x => x.Cycle).ToHashSet();
        var clipOfFull = study.Observations.Where(x => full.Contains(x.Cycle)).GroupBy(x => x.Cycle).ToDictionary(g => g.Key, g => StudyRules.ClipOf(g.Last().StartMs));
        var clips = full.Order().GroupBy(c => clipOfFull[c]).Select(g => g.ToList()).ToList(); // tam çevrimler, video video
        var open = new Lazy<HashSet<int>>(() => OpenCycles(study.Observations)); // yalnız güvenilmez kaydı olan adım isterse hesaplanır
        var rows = study.Observations.GroupBy(x => x.Step).OrderBy(g => g.Key).Select(group =>
        {
            var values = group.Where(x => !x.Excluded && x.EndMs > x.StartMs)
                .Select(x => x.EndMs - x.StartMs).Order().ToArray();
            int n = values.Length;
            double? mean = n == 0 ? null : values.Average() / 1000;
            double? median = n == 0 ? null : (values[(n - 1) / 2] / 2d + values[n / 2] / 2d) / 1000;
            double? sd = n < 2 ? null : Math.Sqrt(values.Sum(x => Math.Pow(x / 1000d - mean!.Value, 2)) / (n - 1));
            double? t = n < 2 ? null : StudentT.InvCDF(0, 1, n - 1, (1 + settings.Confidence / 100) / 2);
            double? error = t * sd / (Math.Sqrt(n) * mean) * 100;
            var groups = values.GroupBy(x => (long)Math.Round(x / (double)settings.GroupMs,
                    MidpointRounding.AwayFromZero) * settings.GroupMs)
                .Select(g => new DurationGroup(g.Average() / 1000, g.Count()))
                .OrderByDescending(g => g.Count).ThenBy(g => g.Seconds).ToArray();
            // "mode": en kalabalık grup (groups bu sırada); "lowest": en az iki kayıtlı grupların en kısası (Rother & Harris 2001).
            bool lowestRule = settings.Rule == "lowest";
            var twice = groups.Where(g => g.Count >= 2).ToList();
            var repeated = lowestRule ? twice.OrderBy(g => g.Seconds).FirstOrDefault() : twice.FirstOrDefault();
            double? basis = settings.RepeatedLow ? repeated?.Seconds : mean;
            // Adıma özel tempo (v2) yoksa genel tempo.
            double basePace = waiting.Contains(group.Key) ? 100 : study.StepPace != null && study.StepPace.TryGetValue(group.Key, out var stepPace) ? stepPace : machine.Contains(group.Key) ? 100 : settings.Pace;
            // Kayıt başına tempo (v2.1): ortalama yönteminde süreyle ağırlıklı, tekrar yönteminde düz ortalama; puansız kayıt adım/genel tempoyu alır.
            var valid = group.Where(x => !x.Excluded && x.EndMs > x.StartMs).ToList();
            int rated = waiting.Contains(group.Key) ? 0 : valid.Count(x => x.Rating is not null);
            double pace = basePace;
            if (rated > 0)
            {
                double R(Observation x) => x.Rating ?? basePace;
                pace = settings.RepeatedLow
                    ? valid.Aggregate(0d, (sum, x) => sum + R(x)) / valid.Count
                    : valid.Aggregate(0d, (sum, x) => sum + (x.EndMs - x.StartMs) * R(x)) / valid.Aggregate(0d, (sum, x) => sum + (x.EndMs - x.StartMs));
            }
            double? normal = basis * pace / 100;
            // Dinlenme payı çalışmanın karşılığıdır: bekleme adımına eklenmez (ürün kararı, 28 Aralık 2026); işin payı değişmez.
            bool noRest = rule >= 9 && waiting.Contains(group.Key);
            double? standard = normal is not double nv ? null : noRest ? nv : !machine.Contains(group.Key) ? settings.WithAllowance(nv)
                : rule >= 6 ? settings.WithMachineRate(nv) : settings.MachineAllowance == false ? nv : settings.WithAllowance(nv);
            // Adımın geçtiği çevrimde ortalama kaç kez yapıldığı (web: timesPerCycle); katkı bununla çarpılır. Kullanıcı
            // sayıyı elle yazdıysa (StepTimes) o geçerlidir.
            // Süresi güvenilmez kayıt ortalamaya girmez, sayıya girer; ölçüm hatası (yanlış basıldı) ve kayıp ikisine de girmez (web: timesPerCycle).
            // Yarıda kesilen son çevrim sayıya girmez, süresi ortalamaya girer; adım yalnız orada ölçüldüyse eldeki tek sayı odur.
            var whole = cut.Count == 0 ? valid : valid.Where(x => !cut.Contains(x.Cycle)).ToList();
            var (times, unsure) = rule < 1 ? (1d, (IReadOnlyList<int>)Array.Empty<int>())
                : manual.TryGetValue(group.Key, out int written) ? ((double)written, (IReadOnlyList<int>)Array.Empty<int>())
                : whole.Count > 0 ? TimesPerCycle(cut.Count == 0 ? group : group.Where(x => !cut.Contains(x.Cycle)), whole, single, open)
                : TimesPerCycle(group, valid, single, open);
            var (seen, outOf, seenAs) = rule < 7 ? (0, 0, "") : SeenIn(group, full, cutNow, study.Frequency.TryGetValue(group.Key, out int typed) ? typed : null, clips);
            double every = seenAs == "split" ? (double)outOf / seen : Math.Max(1, study.Frequency.GetValueOrDefault(group.Key, 1));
            return new StepResult(group.Key, n, group.Count() - n, mean, median,
                n == 0 ? null : values[0] / 1000d, n == 0 ? null : values[^1] / 1000d,
                sd, t, error, error is null ? "Hesaplanamıyor" : error <= settings.TargetError ? "Yeterli" : "Yetersiz",
                basis, normal, standard, every, standard * times / every,
                // "Tekrarlanan düşük süre" anahtarı v2.5.2'den kalır (eşdeğerlik dosyası); ekranda "En sık görülen süre (mod)" diye çevrilir.
                settings.RepeatedLow ? repeated is null ? "Tekrar yok; ortalamayı seçebilirsiniz" : lowestRule ? "En düşük tekrar eden süre" : "Tekrarlanan düşük süre" : "Ortalama", groups, pace, rated,
                inner.Contains(group.Key), machine.Contains(group.Key), times, unsure, waiting.Contains(group.Key),
                noRest ? 0 : machine.Contains(group.Key) ? settings.MachineRate ?? 0 : settings.Allowance, manual.ContainsKey(group.Key), seen, outOf, seenAs, OneCycle: oneCycle && (manual.ContainsKey(group.Key) || times > 1));
        }).ToList();
        return rule < 3 || inner.Count == 0 ? rows : MarkOverrun(study, rows);
    }

    /// <summary>
    /// 28 Aralık 2026 (3. kural): makine adımının içinde yapılan işlerin (eşzamanlı) katkı toplamı makine adımının katkısını aşarsa çevrimi operatörün işi belirler;
    /// aşan süre Overrun'a yazılır ve toplama girer. Kaynak: Groover (2007), soru 13.8, 13.12, 13.16. El işi adımının içindeki iş eklenmez. Web: markOverrun.
    /// </summary>
    private static List<StepResult> MarkOverrun(Study study, List<StepResult> rows)
    {
        var load = new Dictionary<string, double>();
        foreach (var r in rows.Where(r => r.Concurrent && !r.Machine && r.Contribution is not null))
            if (Advanced.ConcurrentHost(study, r.Step)?.Host is string host)
                load[host] = load.GetValueOrDefault(host) + r.Contribution!.Value;
        return rows.Select(r => r.Machine && !r.Concurrent && r.Contribution is double c && load.TryGetValue(r.Step, out var sum) && sum - c > 1e-9 ? r with { Overrun = sum - c } : r).ToList();
    }

    /// <summary>Adım, geçtiği çevrimde ortalama kaç kez yapılıyor; Unsure: kesin olmadığı çevrimler. Kuralın açıklaması ve aynısı web'de: timesPerCycle.</summary>
    private static (double Times, IReadOnlyList<int> Unsure) TimesPerCycle(IEnumerable<Observation> group, List<Observation> valid, bool single, Lazy<HashSet<int>> open)
    {
        var none = Array.Empty<int>();
        if (valid.Count == 0) return (1, none);
        if (!group.Any(x => x.Mark == "unreliable" && x.EndMs > x.StartMs))
            return (single ? 1 : (double)valid.Count / valid.Select(x => x.Cycle).Distinct().Count(), none);
        var seen = group.Where(x => x.EndMs > x.StartMs && x.Mark != "error").GroupBy(x => x.Cycle).Select(g => (
                Id: g.Key, Valid: g.Count(x => !x.Excluded), All: g.Count(x => x.Mark != "loss"), Loss: g.Any(x => x.Mark == "loss")))
            .Where(c => c.All > 0).ToList();
        var used = seen.Where(c => c.Valid > 0).ToList();
        int[] Ids(IEnumerable<(int Id, int Valid, int All, bool Loss)> list) => list.Select(c => c.Id).OrderBy(x => x).ToArray();
        if (single) return seen.Count < 2 ? (1, none) : seen.All(c => c.All == seen[0].All) ? (seen[0].All, none) : (1, Ids(seen.Where(c => c.Valid == 0)));
        var unknown = seen.Where(c => c.Valid == 0 && (c.Loss || open.Value.Contains(c.Id))).ToList();
        var known = seen.Except(unknown).ToList();
        long knownSum = known.Sum(c => (long)c.All), allSum = seen.Sum(c => (long)c.All);
        double without = (double)knownSum / known.Count;
        if (knownSum * seen.Count == allSum * known.Count) return (without, none);
        if (known.Count > 1 && known.All(c => c.All == known[0].All) && unknown.All(c => c.All <= known[0].All)) return (without, none);
        double withAll = (double)allSum / seen.Count, old = (double)used.Sum(c => (long)c.Valid) / used.Count;
        return (Math.Min(Math.Max(without, withAll), Math.Max(Math.Min(without, withAll), old)), Ids(unknown));
    }

    /// <summary>
    /// Adım tam çevrimlerin kaçında görüldü; hepsindeyse (0, 0, ""). As: "assumed" çoğunda görüldü, bölünmez; "two" iki çevrimden sıklık anlaşılamaz,
    /// bölünmez; "cut" yalnız yarım çevrimde görüldü, bölünmez; "split" en çok yarısında ya da düzenli iki çevrimde bir görüldü, o orana bölünür; "manual" sıklık elle yazıldı; "one" sıklıkta 1 yazılı ama az görüldü. Kural web'de: seenIn.
    /// </summary>
    private static (int Seen, int OutOf, string As) SeenIn(IEnumerable<Observation> group, HashSet<int> full, IReadOnlySet<int> cut, int? written, List<List<int>> clips)
    {
        var rows = group.Where(x => x.EndMs > x.StartMs && full.Contains(x.Cycle)).ToList();
        var done = rows.Where(x => x.Mark is "" or "unreliable").Select(x => x.Cycle).ToHashSet();
        int seen = done.Count, outOf = full.Count - rows.Select(x => x.Cycle).Where(c => !done.Contains(c)).Distinct().Count();
        int inCut = group.Where(x => x.EndMs > x.StartMs && x.Mark is "" or "unreliable" && cut.Contains(x.Cycle)).Select(x => x.Cycle).Distinct().Count(), total = full.Count + cut.Count;
        // Karşılaştıracak tam çevrim kalmadığında da ne yapıldığı söylenir, hesap değişmez
        if (seen == 0 && inCut > 0 && outOf > 0) return (inCut, total, written > 1 ? "manual" : written is not null ? "one" : "cut");
        if (seen > 0 && seen == full.Count && cut.Count == full.Count && inCut == 0 && !(written > 1)) return (seen, total, written is not null ? "one" : "two");
        if (seen == 0 || seen >= outOf) return (0, 0, "");
        var unknown = rows.Select(x => x.Cycle).Where(c => !done.Contains(c)).ToHashSet();
        bool most = seen * 2 > outOf && !StudyRules.EveryOther(clips.Select(l => l.Select(c => done.Contains(c) ? true : unknown.Contains(c) ? (bool?)null : false).ToList()).ToList());
        string kind = written > 1 ? "manual" : written is not null ? (most ? "" : "one") : most ? "assumed" : outOf < 3 ? "two" : "split";
        return kind.Length > 0 ? (seen, outOf, kind) : (0, 0, "");
    }

    /// <summary>Yarım kalmış olabilecek çevrimler: etüdün son çevrimi ve öteki bütün çevrimlerde geçen bir adımın hiç geçmediği çevrim; yanlış basılan kayıt sayılmaz. Web: openCycles.</summary>
    internal static HashSet<int> OpenCycles(IEnumerable<Observation> rows)
    {
        var timed = rows.Where(x => x.EndMs > x.StartMs && x.Mark != "error").ToList();
        var all = timed.Select(x => x.Cycle).ToHashSet();
        var open = new HashSet<int>();
        if (all.Count == 0) return open;
        open.Add(all.Max());
        foreach (var step in timed.GroupBy(x => x.Step))
        {
            var cycles = step.Select(x => x.Cycle).ToHashSet();
            if (cycles.Count == all.Count - 1) open.UnionWith(all.Where(c => !cycles.Contains(c)));
        }
        return open;
    }

    public static IReadOnlyList<CycleResult> Cycles(Study study)
    {
        var inner = StudyRules.ConcurrentSteps(study);
        return study.Observations.Where(x => !x.Excluded && x.EndMs > x.StartMs)
        .GroupBy(x => x.Cycle).OrderBy(g => g.Key).Select(group =>
        {
            long total = 0, end = 0;
            foreach (var row in group.OrderBy(x => x.StartMs))
            {
                total += Math.Max(0, row.EndMs - Math.Max(end, row.StartMs));
                end = Math.Max(end, row.EndMs);
            }
            return new CycleResult(group.Key, total / 1000d, group.Sum(x => x.Seconds),
                group.Where(x => inner.Contains(x.Step)).Sum(x => x.Seconds));
        }).ToList();
    }
}

/// <summary>ILO önerisinin bir kalemi: Key (Personal, Basic, Weight ya da soru), seçilen dizin, kg ve pay. Web: suggestAllowance().Lines.</summary>
public sealed record AllowanceLine(string Key, int? Index, double? Kg, double Value);

/// <summary>ILO önerisi: toplam, kalemler; ikinci sütunda yük payı birinci sütundan alındıysa WeightFirstColumn. Web: suggestAllowance.</summary>
public sealed record AllowanceSuggestion(double Personal, int Fatigue, double Total, bool OverWeight, IReadOnlyList<AllowanceLine> Lines, bool WeightFirstColumn);
