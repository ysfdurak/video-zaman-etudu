using MathNet.Numerics.Distributions;

namespace VideoZamanEtudu;

/// <summary>Toplu çıkarmada kaydın alacağı işaret: Mark "unreliable" (süresi güvenilmez) ya da "error" (yanlış basıldı); Long: ortancanın üstünde.</summary>
public record OutlierMark(Observation Row, string Mark, bool Long);
public record OutlierGroup(string Step, double Q1, double Q3, double Low, double High, IReadOnlyList<Observation> Rows);
public record HistogramBin(double From, double To, int Count);
/// <summary>Machine (v2.5.3): türü "Makine" olan adım; istasyonun operatör yüküne girmez.</summary>
public record BalanceStep(string Step, double Contribution, string Classification, bool Machine = false);
/// <summary>Load: operatör işi (sn/çevrim); MachineLoad (v2.5.3): istasyondaki makine adımlarının süresi, yüke girmez.</summary>
public record BalanceStation(string Station, double Load, IReadOnlyList<BalanceStep> Steps, double MachineLoad = 0);
/// <summary>Total: operatör işi; MachineTotal ve MachineOverTakt (v2.5.3): makine adımları ayrı (Rother &amp; Harris 2001).</summary>
public record BalanceResult(IReadOnlyList<BalanceStation> Stations, IReadOnlyList<BalanceStep> Unassigned, double? Total, double? Max,
    string? Bottleneck, double? Efficiency, double? Loss, int? MinOperators, IReadOnlyList<string> OverTakt,
    double? MachineTotal = null, IReadOnlyList<string>? MachineOverTakt = null);
/// <summary>
/// v2.5.3 takt uyumu (Web: taktCheck): Operator = makine ve eşzamanlı olmayan adımların katkı toplamı; Load (%) ve Operators
/// (gereken operatör) bundan; makine adımları ayrı, MachineOver taktı aşanlar. Makine adımı yoksa Operator = standart süre.
/// </summary>
public record TaktResult(double? Operator, IReadOnlyList<(string Step, double Seconds)> Machines, double? Load, double? Operators, IReadOnlyList<string> MachineOver);
public record WorkRow(string Step, string Type, double Start, double End, double Seconds, bool Concurrent = false);
/// <summary>v2.3: eşzamanlı adımın ev sahibi adımı ve onun kaydı içindeki ortalama göreli başlangıcı (0–1).</summary>
public record ConcurrentPlace(string Host, double Offset);
public record StandardWorkResult(IReadOnlyList<WorkRow> Rows, double Operator, double Total);
/// <summary>Loss (v2.5): adımın kayıp olarak işaretlenmiş ölçülen süresi (sn); katkısı boş NVA satırı boş görünmesin (inceleme C19).</summary>
public record Improvement(string Step, string Classification, string Waste, string Idea, double? Contribution, double? Share, double? Loss = null);
public record SamplingRow(string Category, string Classification, int Count, double? Share, double? Half, double? Low, double? High, int? Required);
public record SamplingResult(int N, double Z, double Error, IReadOnlyList<SamplingRow> Rows, int? Required, IReadOnlyDictionary<string, double>? ByClass)
{
    /// <summary>"Kaba bakış" ve ilk hedef: ikisi de ürün kararı (28 Aralık 2026), kesin bir istatistik kuralı değildir (tarayıcı: SAMPLE_ROUGH, SAMPLE_MIN).</summary>
    public const int Rough = 30, Minimum = 100;
    /// <summary>Gösterilen hedef: hesaplanan sayı, ama en az 100 (tarayıcı: sampleGoal). Hesap değişmez.</summary>
    public int? Goal => Required is int r ? Math.Max(Minimum, r) : null;
}

/// <summary>
/// v2.1 ileri analizler (tarayıcı karşılığı: Web/js/advanced.js): aykırı değer (IQR), histogram, hat dengeleme (Yamazumi),
/// otomatik dengeleme, standart iş kombinasyon tablosu, iyileştirme listesi, adım karesi ve iş örneklemesi.
/// Shared/ek-alanlar.json ile tarayıcıyla aynı sonucu verdiği denetlenir.
/// </summary>
public static class Advanced
{
    private static long Dur(Observation o) => o.EndMs - o.StartMs;
    private static bool Valid(Observation o) => !o.Excluded && o.EndMs > o.StartMs;

    /// <summary>Doğrusal ara değerli yüzdelik (R tip 7). Değerler sıralı olmalı.</summary>
    public static double Quantile(IReadOnlyList<double> sorted, double p)
    {
        double h = (sorted.Count - 1) * p;
        int lo = (int)Math.Floor(h), hi = (int)Math.Ceiling(h);
        return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
    }

    private static List<StepResult> Rows(Study study) => StudyRules.InProcessOrder(study, Analysis.Steps(study));

    /// <summary>IQR kuralının dışında kalan geçerli kayıtlar (en az 4 geçerli kayıtlı adımlarda). Niebel ve Freivalds 2009, s. 424-427 de 1,5 × çeyrekler arası kullanır; kitaptaki örnek bunu ortalamaya ekler, burada çeyreğe (Tukey) eklenir.</summary>
    public static IReadOnlyList<OutlierGroup> Outliers(Study study, double factor = 1.5)
    {
        var result = new List<OutlierGroup>();
        foreach (var step in Rows(study).Select(r => r.Step))
        {
            var rows = study.Observations.Where(o => o.Step == step && Valid(o)).ToList();
            if (rows.Count < 4) continue;
            var sorted = rows.Select(o => (double)Dur(o)).Order().ToList();
            double q1 = Quantile(sorted, 0.25), q3 = Quantile(sorted, 0.75), iqr = q3 - q1;
            double low = q1 - factor * iqr, high = q3 + factor * iqr;
            var outside = rows.Where(o => Dur(o) < low - 1e-9 || Dur(o) > high + 1e-9).OrderBy(o => o.StartMs).ToList();
            if (outside.Count > 0) result.Add(new OutlierGroup(step, q1 / 1000, q3 / 1000, low / 1000, high / 1000, outside));
        }
        return result;
    }

    /// <summary>Bir saniyeden kısa kayıt art arda iki basma olabilir. Web: MISPRESS_MS.</summary>
    public const double MispressMs = 1000;
    /// <summary>
    /// "Aykırıları hesaptan çıkar" her kayda hangi işareti verir? Uzun kayıt: iş yapıldı, süresi güvenilmez. Kısa kayıt: yanlış basıldı, hiç sayılmaz;
    /// kanıt varsa iş yapılmış sayılır. Kuralın açıklaması ve aynısı web'de: outlierMarks.
    /// </summary>
    public static IReadOnlyList<OutlierMark> OutlierMarks(Study study)
    {
        var open = Analysis.OpenCycles(study.Observations);
        var result = new List<OutlierMark>();
        foreach (var g in Outliers(study))
        {
            var small = g.Rows.Where(o => Dur(o) / 1000d < g.Low).ToList();
            var done = new HashSet<Observation>(ReferenceEqualityComparer.Instance);
            if (small.Count > 0)
            {
                var counts = study.Observations.Where(o => o.Step == g.Step && o.EndMs > o.StartMs && (o.Mark is "" or "unreliable")).GroupBy(o => o.Cycle).ToDictionary(x => x.Key, x => x.Count());
                var sizes = counts.Where(x => !open.Contains(x.Key)).GroupBy(x => x.Value).Select(x => (Size: x.Key, Seen: x.Count())).OrderByDescending(x => x.Seen).ThenBy(x => x.Size).ToList();
                int full = sizes.Sum(x => x.Seen), usual = sizes.Count > 0 ? sizes[0].Size : 0;
                bool steady = full >= 3 && sizes[0].Seen >= 0.75 * full;
                double least = Math.Max(MispressMs, 200 * Quantile(study.Observations.Where(o => o.Step == g.Step && Valid(o)).Select(o => Dur(o) / 1000d).Order().ToList(), 0.5));
                foreach (var cycle in small.GroupBy(o => o.Cycle))
                {
                    var own = cycle.OrderBy(o => Dur(o)).ThenBy(o => o.StartMs);
                    int extra = counts[cycle.Key] - usual;
                    done.UnionWith(steady && !open.Contains(cycle.Key) ? own.Skip(Math.Max(0, extra)) : own.Where(o => Dur(o) >= least && !(steady && extra > 0)));
                }
            }
            foreach (var o in g.Rows) { bool large = !small.Contains(o); result.Add(new OutlierMark(o, large || done.Contains(o) ? "unreliable" : "error", large)); }
        }
        return result;
    }

    /// <summary>Eşit genişlikte histogram; sınıf sayısı √n (3–10).</summary>
    public static IReadOnlyList<HistogramBin> Histogram(Study study, string step)
    {
        var values = study.Observations.Where(o => o.Step == step && Valid(o)).Select(o => Dur(o) / 1000d).Order().ToList();
        if (values.Count == 0) return Array.Empty<HistogramBin>();
        double min = values[0], max = values[^1];
        int bins = Math.Min(10, Math.Max(3, (int)Math.Ceiling(Math.Sqrt(values.Count))));
        if (max - min < 1e-9) return new[] { new HistogramBin(min, max, values.Count) };
        double width = (max - min) / bins;
        var counts = new int[bins];
        foreach (var v in values) counts[Math.Min(bins - 1, (int)Math.Floor((v - min) / width + 1e-9))]++;
        return Enumerable.Range(0, bins).Select(i => new HistogramBin(min + i * width, min + (i + 1) * width, counts[i])).ToList();
    }

    /// <summary>
    /// Hat dengeleme: istasyon yükleri, darboğaz, denge verimi ve kaybı, takt varsa en az operatör.
    /// v2.5.3: yük, toplam, verim, en az operatör ve taktı aşan istasyon yalnız operatörün işiyle; makine adımının süresi iş
    /// içeriği değildir, makine çevrimi taktla ayrı karşılaştırılır (Rother, M. &amp; Harris, R. (2001). Creating Continuous Flow.
    /// LEI, "What Is the Work?" ve "Distributing the Work"). Web: lineBalance.
    /// </summary>
    public static BalanceResult LineBalance(Study study, double? takt = null)
    {
        takt ??= study.Takt;
        // v2.3: eşzamanlı (iç iş) adımlar istasyon yüküne girmez.
        var rows = Rows(study).Where(r => r.Contribution is not null && !r.Concurrent).ToList();
        var defs = StudyRules.DeriveSteps(study).GroupBy(x => x.Name).ToDictionary(g => g.Key, g => g.First());
        var stations = new List<(string Station, double Load, double MachineLoad, List<BalanceStep> Steps)>();
        var unassigned = new List<BalanceStep>();
        foreach (var r in rows)
        {
            var def = defs.GetValueOrDefault(r.Step);
            var item = new BalanceStep(r.Step, r.Contribution!.Value, def?.Classification ?? "", r.Machine);
            string name = def?.Station ?? "";
            if (name.Length == 0) { unassigned.Add(item); continue; }
            int i = stations.FindIndex(s => s.Station == name);
            if (i < 0) { stations.Add((name, 0, 0, new List<BalanceStep>())); i = stations.Count - 1; }
            stations[i].Steps.Add(item);
            var st = stations[i];
            stations[i] = item.Machine ? (name, st.Load, st.MachineLoad + item.Contribution, st.Steps) : (name, st.Load + item.Contribution, st.MachineLoad, st.Steps);
        }
        var operatorRows = rows.Where(r => !r.Machine).ToList();
        var machineRows = rows.Where(r => r.Machine).ToList();
        double total = operatorRows.Aggregate(0d, (s, r) => s + r.Contribution!.Value);
        double assigned = stations.Aggregate(0d, (s, x) => s + x.Load);
        double? max = stations.Count > 0 ? stations.Max(s => s.Load) : null;
        string? bottleneck = max is double m ? stations.First(s => s.Load == m).Station : null;
        double? efficiency = stations.Count > 0 && max > 0 ? assigned / (stations.Count * max.Value) * 100 : null;
        return new BalanceResult(
            stations.Select(s => new BalanceStation(s.Station, s.Load, s.Steps, s.MachineLoad)).ToList(), unassigned,
            operatorRows.Count > 0 ? total : null, max, bottleneck, efficiency, efficiency is null ? null : 100 - efficiency,
            takt > 0 && operatorRows.Count > 0 ? (int)Math.Ceiling(total / takt.Value - 1e-9) : null,
            takt > 0 ? stations.Where(s => s.Load > takt.Value + 1e-9).Select(s => s.Station).ToList() : new List<string>(),
            machineRows.Count > 0 ? machineRows.Aggregate(0d, (s, r) => s + r.Contribution!.Value) : null,
            takt > 0 ? machineRows.Where(r => r.Contribution!.Value > takt.Value + 1e-9).Select(r => r.Step).ToList() : new List<string>());
    }

    /// <summary>v2.5.3 takt uyumu (Özet kartı ve Excel): operatör işi ÷ takt; makine adımları ayrı. Web: taktCheck.</summary>
    public static TaktResult TaktCheck(IEnumerable<StepResult> rows, double? takt)
    {
        var own = rows.Where(r => r.Contribution is not null && !r.Concurrent).ToList();
        var op = own.Where(r => !r.Machine).ToList();
        var machines = own.Where(r => r.Machine).Select(r => (r.Step, r.Contribution!.Value)).ToList();
        double? operatorTime = op.Count > 0 ? op.Aggregate(0d, (s, r) => s + r.Contribution!.Value) : null;
        return new TaktResult(operatorTime, machines,
            takt > 0 && operatorTime is double a ? a / takt.Value * 100 : null,
            takt > 0 && operatorTime is double b ? b / takt.Value : null,
            takt > 0 ? machines.Where(x => x.Item2 > takt.Value + 1e-9).Select(x => x.Step).ToList() : new List<string>());
    }

    /// <summary>Otomatik dengeleme: süreç sırası korunur, yük + adım > takt olunca sonraki istasyon ("1", "2", …).</summary>
    public static IReadOnlyList<(string Step, string Station)> AutoBalance(Study study, double? takt = null)
    {
        takt ??= study.Takt;
        var result = new List<(string, string)>();
        if (!(takt > 0)) return result;
        int station = 1;
        double load = 0;
        foreach (var r in Rows(study))
        {
            // v2.5.3: makine adımının süresi operatör yükü değildir; istasyonu doldurmaz.
            double c = r.Concurrent || r.Machine ? 0 : r.Contribution ?? 0;
            if (load > 0 && load + c > takt.Value + 1e-9) { station++; load = 0; }
            result.Add((r.Step, station.ToString()));
            load += c;
        }
        return result;
    }

    /// <summary>
    /// v2.3: eşzamanlı adımın yeri. Her geçerli kaydı için aynı çevrimde en çok örtüştüğü eşzamanlı olmayan kayıt bulunur;
    /// en sık örtüşülen adım ev sahibidir (eşitlikte süreç sırasında önce gelen). Offset: ev sahibi kaydı içindeki göreli
    /// başlangıcın ortalaması (0–1). Örtüşen kayıt yoksa null. Web: concurrentHost.
    /// </summary>
    public static ConcurrentPlace? ConcurrentHost(Study study, string step)
    {
        var inner = StudyRules.ConcurrentSteps(study);
        var rows = study.Observations.Where(Valid).OrderBy(o => o.StartMs).ThenBy(o => o.EndMs).ToList();
        var pairs = new Dictionary<string, List<double>>();
        foreach (var o in rows.Where(x => x.Step == step))
        {
            Observation? best = null;
            long bestOverlap = 0;
            foreach (var h in rows)
            {
                if (h.Cycle != o.Cycle || inner.Contains(h.Step)) continue;
                long overlap = Math.Min(o.EndMs, h.EndMs) - Math.Max(o.StartMs, h.StartMs);
                if (overlap > bestOverlap) { best = h; bestOverlap = overlap; }
            }
            if (best is null) continue;
            double ratio = Math.Min(1, Math.Max(0, (o.StartMs - best.StartMs) / (double)Dur(best)));
            if (!pairs.TryGetValue(best.Step, out var list)) pairs[best.Step] = list = new List<double>();
            list.Add(ratio);
        }
        if (pairs.Count == 0) return null;
        var order = StudyRules.StepOrder(study).Where(pairs.ContainsKey).ToList();
        string host = order.Aggregate((a, b) => pairs[b].Count > pairs[a].Count ? b : a);
        double sum = 0;
        foreach (var v in pairs[host]) sum += v;
        return new ConcurrentPlace(host, sum / pairs[host].Count);
    }

    /// <summary>
    /// Standart iş kombinasyon tablosu: el/yürüme/bekleme ardışık, makine işi paralel; süre = katkı.
    /// v2.3: eşzamanlı (iç iş) adım operatör süresine eklenmez; ev sahibi adımın çubuğunda ölçülen göreli yerinden başlar.
    /// </summary>
    public static StandardWorkResult StandardWork(Study study)
    {
        var defs = StudyRules.DeriveSteps(study).GroupBy(x => x.Name).ToDictionary(g => g.Key, g => g.First());
        double cursor = 0, end = 0;
        var rows = Rows(study).Where(r => r.Contribution is not null).ToList();
        var placed = new Dictionary<string, WorkRow>();
        foreach (var r in rows.Where(r => !r.Concurrent))
        {
            string type = defs.GetValueOrDefault(r.Step)?.Type is { Length: > 0 } t ? t : "Manual";
            double start = cursor, finish = start + r.Contribution!.Value;
            if (type != "Machine") cursor = finish;
            end = Math.Max(end, finish);
            placed[r.Step] = new WorkRow(r.Step, type, start, finish, r.Contribution.Value);
        }
        foreach (var r in rows.Where(r => r.Concurrent))
        {
            string type = defs.GetValueOrDefault(r.Step)?.Type is { Length: > 0 } t ? t : "Manual";
            var place = ConcurrentHost(study, r.Step);
            double start = place is not null && placed.TryGetValue(place.Host, out var host) ? host.Start + place.Offset * host.Seconds : 0;
            double finish = start + r.Contribution!.Value;
            end = Math.Max(end, finish);
            placed[r.Step] = new WorkRow(r.Step, type, start, finish, r.Contribution.Value, true);
        }
        return new StandardWorkResult(rows.Select(r => placed[r.Step]).ToList(), cursor, Math.Max(end, cursor));
    }

    /// <summary>İsraf türü ya da fikri girilmiş adımlar ve NVA adımlar; pay = katkı ÷ çevrim standardı.</summary>
    public static IReadOnlyList<Improvement> Improvements(Study study)
    {
        var rows = Rows(study);
        // v2.3: pay operatörün çevrim standardına göredir; eşzamanlı adım bu toplama girmez, payı boş kalır.
        double total = rows.Aggregate(0d, (s, r) => s + (r.Concurrent ? 0 : r.Contribution ?? 0));
        var defs = StudyRules.DeriveSteps(study).GroupBy(x => x.Name).ToDictionary(g => g.Key, g => g.First());
        return rows.Where(r => defs.TryGetValue(r.Step, out var d) && (d.Waste != null || d.Idea != null || d.Classification == "NVA" || StudyRules.StepLossSeconds(study, r.Step) is not null))
            .Select(r =>
            {
                var d = defs[r.Step];
                return new Improvement(r.Step, d.Classification, d.Waste ?? "", d.Idea ?? "", r.Contribution,
                    total > 0 && r.Contribution is double c && !r.Concurrent ? c / total * 100 : null, StudyRules.StepLossSeconds(study, r.Step));
            }).ToList();
    }

    /// <summary>Adım karesi: tanımlıysa o; yoksa adımın ilk geçerli kaydının ortası (ms).</summary>
    public static long? StepFrame(Study study, string step)
    {
        if (study.Steps.FirstOrDefault(x => x.Name == step)?.FrameMs is long f) return f;
        var first = study.Observations.Where(o => o.Step == step && Valid(o)).OrderBy(o => o.StartMs).FirstOrDefault();
        return first is null ? null : (long)Math.Round((first.StartMs + first.EndMs) / 2d, MidpointRounding.AwayFromZero);
    }

    /// <summary>Etüt listesinde gösterilen ölçüm sayısı: iş örneklemesinde gözlem, diğerlerinde kayıt (tarayıcı: measureCount).</summary>
    public static int MeasureCount(Study study) => study.IsSampling ? study.Samples.Count : study.Observations.Count;
    /// <summary>İş örneklemesinde hedefe kalan gözlem; hiç gözlem yoksa null (tarayıcı: samplesLeft).</summary>
    public static int? SamplesLeft(Study study)
    {
        var r = AnalyzeSampling(study);
        return r.N == 0 || r.Goal is not int goal ? null : Math.Max(0, goal - r.N);
    }

    /// <summary>İş örneklemesi: pay, p ± z·√(p(1−p)/n) ve hedef mutlak hata için gereken gözlem sayısı.</summary>
    public static SamplingResult AnalyzeSampling(Study study)
    {
        int n = study.Samples.Count;
        double z = Normal.InvCDF(0, 1, (1 + study.Settings.Confidence / 100) / 2);
        double e = (study.SampleError ?? 5) / 100;
        var names = study.Categories.Select(c => c.Name).ToList();
        foreach (var s in study.Samples) if (!names.Contains(s.Category)) names.Add(s.Category);
        var cls = study.Categories.GroupBy(c => c.Name).ToDictionary(g => g.Key, g => g.First().Classification);
        var rows = names.Select(name =>
        {
            int count = study.Samples.Count(s => s.Category == name);
            double? p = n > 0 ? (double)count / n : null;
            double? half = p is double pv ? z * Math.Sqrt(pv * (1 - pv) / n) : null;
            return new SamplingRow(name, cls.GetValueOrDefault(name) ?? "", count, p * 100, half * 100,
                p is null ? null : Math.Max(0, p.Value - half!.Value) * 100, p is null ? null : Math.Min(1, p.Value + half!.Value) * 100,
                p is double q ? (int)Math.Ceiling(z * z * q * (1 - q) / (e * e) - 1e-9) : null);
        }).ToList();
        Dictionary<string, double>? byClass = null;
        if (n > 0)
        {
            byClass = new() { ["VA"] = 0, ["SVA"] = 0, ["NVA"] = 0, [""] = 0 };
            foreach (var r in rows) byClass[r.Classification] += r.Share ?? 0;
        }
        return new SamplingResult(n, z, e * 100, rows, rows.Count > 0 && n > 0 ? rows.Max(r => r.Required) : null, byClass);
    }

    /// <summary>Rastgele gözlem anı: mevcut gözlemlere en az gap ms uzak (en fazla 200 deneme).</summary>
    public static long? RandomMoment(Study study, long durationMs, Random random, long gap = 1000)
    {
        if (durationMs <= 0) return null;
        for (int i = 0; i < 200; i++)
        {
            long at = (long)Math.Floor(random.NextDouble() * durationMs);
            if (study.Samples.All(s => Math.Abs((s.AtMs ?? 0) - at) >= gap)) return at;
        }
        return (long)Math.Floor(random.NextDouble() * durationMs);
    }
}
