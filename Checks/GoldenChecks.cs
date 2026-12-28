using System.Text.Json;

namespace VideoZamanEtudu;

/// <summary>
/// Altın sorular (Web/tests/altin/altin.json): beklenen sonuç uygulamadan bağımsız Python hesabından gelir (yöntem aynı klasörde BENI-OKU.md).
/// Tarayıcı uyarlayıcısının (uyarlayici.mjs) C# karşılığı. Burada yayındaki sürümle yarış yoktur; bilinen.json "acik" listesindeki sorular
/// (iki sürümde de bilinen yanlış) atlanır, gerisi doğru olmalıdır.
/// </summary>
internal static class GoldenChecks
{
    private static HashSet<string> browserOnly = new();
    private static readonly Dictionary<string, string> Marks = new() { ["g"] = "unreliable", ["k"] = "loss", ["h"] = "error" };
    private static readonly Dictionary<string, string> Enough = new() { ["Yeterli"] = "evet", ["Yetersiz"] = "hayir", ["Hesaplanamıyor"] = "na" };

    public static void Run(string folder)
    {
        using var set = JsonDocument.Parse(File.ReadAllBytes(Path.Combine(folder, "altin.json")));
        using var known = JsonDocument.Parse(File.ReadAllBytes(Path.Combine(folder, "bilinen.json")));
        var open = known.RootElement.GetProperty("acik").EnumerateArray().Select(x => x.GetProperty("soru").GetString()!).ToHashSet();
        browserOnly = set.RootElement.GetProperty("yalnizTarayici").EnumerateArray().Select(x => x.GetString()!).ToHashSet();
        int total = 0, unknowable = 0, skipped = 0, failures = 0;
        var closed = new List<string>();
        foreach (var q in set.RootElement.GetProperty("sorular").EnumerateArray())
        {
            string id = q.GetProperty("id").GetString()!, kind = q.GetProperty("tur").GetString()!;
            if (kind is not ("etut" or "saha" or "paket" or "ornekleme" or "pay" or "karsilastirma" or "gozlemci" or "konum")) { skipped++; continue; }
            total++;
            string? wrong = Answer(kind, q.GetProperty("girdi"), q.GetProperty("beklenen"));
            if (q.TryGetProperty("bilinemez", out _)) { unknowable++; continue; } // doğru sayı girdiden çıkmaz
            if (open.Contains(id)) { if (wrong is null) closed.Add(id); continue; }
            if (wrong is null) continue;
            failures++;
            if (failures <= 10) Console.WriteLine($"ALTIN SORU KALDI  {id} {q.GetProperty("konu").GetString()}: {wrong}");
        }
        if (failures > 0) throw new InvalidOperationException($"{failures}/{total} altın soru yanlış.");
        Console.WriteLine($"Altın sorular geçti: {total} soru ({open.Count} bilinen açık, {unknowable} bilinemez, {skipped} yalnız tarayıcıda sorulan)." +
            (closed.Count > 0 ? $" Windows'ta doğru çıkan bilinen açık: {string.Join(", ", closed)}." : ""));
    }

    /// <summary>Doğruysa null, değilse ilk farkın açıklaması.</summary>
    private static string? Answer(string kind, JsonElement g, JsonElement expected)
    {
        bool refuse = expected.TryGetProperty("hata", out _);
        try
        {
            if (kind is "etut" or "saha")
            {
                var study = Build(g);
                if (g.TryGetProperty("hedefEsit", out var equal))
                    study.Settings.TargetError = Analysis.Steps(study).Single(r => r.Step == equal[0].GetString()).ErrorPercent!.Value * equal[1].GetDouble();
                if (g.TryGetProperty("dugme", out _)) foreach (var m in Advanced.OutlierMarks(study)) m.Row.Mark = m.Mark;
                var direct = StudyValues(study);
                if (refuse) return "geçersiz ayar uyarısız hesaplandı";
                return Compare(expected, direct, "hesap") ?? Compare(expected, StudyValues(RoundTrip(study)), "paket");
            }
            Dictionary<string, object?> got = kind switch
            {
                "paket" => Package(g.GetProperty("metin").GetString()!),
                "ornekleme" => Sampling(g),
                "pay" => Allowance(g),
                "gozlemci" => Observe(g),
                "konum" => new() { ["genel › deger"] = StudyRules.ParseTime(g.GetProperty("metin").GetString(), "Alan") },
                _ => CompareTwo(g)
            };
            return refuse ? "bozuk paket kabul edildi" : Compare(expected, got, kind);
        }
        catch (Exception e) when (e is InvalidDataException or ArgumentException or FormatException) { return refuse ? null : "reddedildi: " + e.Message; }
    }

    private static Study Build(JsonElement g)
    {
        var s = g.GetProperty("ayar");
        double Num(string k, double d) => s.TryGetProperty(k, out var v) ? v.GetDouble() : d;
        string? repeat = s.TryGetProperty("tekrar", out var t) ? t.GetString() : null;
        var steps = g.GetProperty("adim").EnumerateArray().Select(a => (Row: a, Def: new StepDef
        {
            Name = a.GetProperty("ad").GetString()!, Classification = Text(a, "sinif") ?? "", Type = Text(a, "tur"), Station = Text(a, "ist"),
            Concurrent = a.TryGetProperty("es", out _) ? true : null
        })).ToList();
        var study = new Study
        {
            Name = "Altın soru", Code = "ALTIN", ExpectedVideoName = "video.mp4", Basis = Text(g, "dayanak") ?? "",
            Takt = g.TryGetProperty("takt", out var takt) && takt.ValueKind == JsonValueKind.Number ? takt.GetDouble() : null,
            Settings = new Settings
            {
                Confidence = Num("guven", 95), TargetError = Num("hedef", 5), Pace = Num("tempo", 100), Allowance = Num("pay", 0), GroupMs = (int)Num("grup", 100),
                AllowanceMethod = Text(s, "yontem"), RepeatedLow = repeat is not null, RepeatedRule = repeat, Stable = s.TryGetProperty("kararli", out _),
                MachineAllowance = s.TryGetProperty("makinePayi", out _) ? false : null, MachineRate = Num("makineOrani", 0),
                AllowanceEntered = s.TryGetProperty("payGirildi", out var typed) && typed.ValueKind is JsonValueKind.True or JsonValueKind.False ? typed.GetBoolean() : null
            },
            Steps = g.TryGetProperty("listesiz", out _) ? new() : steps.Select(x => x.Def).ToList(),
            ExtraVideos = Enumerable.Range(2, g.GetProperty("video").GetInt32() - 1).Select(i => new ExtraVideo { Name = $"video{i}.mp4" }).ToList()
        };
        foreach (var (row, def) in steps)
        {
            if (row.TryGetProperty("her", out var every)) study.Frequency[def.Name] = every.GetInt32();
            else if (row.TryGetProperty("herElle", out _)) study.Frequency[def.Name] = 1;
            if (row.TryGetProperty("tempo", out var pace)) study.StepPace[def.Name] = pace.GetDouble();
            if (row.TryGetProperty("elle", out var written)) study.StepTimes[def.Name] = written.GetInt32();
        }
        foreach (var r in g.GetProperty("kayit").EnumerateArray())
        {
            var def = steps[r[1].GetInt32()].Def;
            var o = new Observation { Cycle = r[0].GetInt32(), Step = def.Name, Classification = def.Classification, StartMs = r[2].GetInt64(), EndMs = r[3].GetInt64() };
            if (r.GetArrayLength() > 4 && Marks.TryGetValue(r[4].GetString()!, out var mark)) o.Mark = mark;
            if (r.GetArrayLength() > 5 && r[5].ValueKind == JsonValueKind.Number) o.Rating = r[5].GetDouble();
            if (r.GetArrayLength() > 6) o.Note = r[6].GetString();
            study.Observations.Add(o);
        }
        return study;
    }

    private static string? Text(JsonElement e, string key) => e.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.String && v.GetString()!.Length > 0 ? v.GetString() : null;

    private static Study RoundTrip(Study study)
    {
        string file = Path.GetTempFileName();
        try { StudyTransfer.Export(study, file); return StudyTransfer.Import(file); }
        finally { File.Delete(file); }
    }

    private static Dictionary<string, object?> StudyValues(Study study)
    {
        var rows = Analysis.Steps(study);
        var d = new Dictionary<string, object?>();
        foreach (var r in rows)
        {
            string p = $"adim › {r.Step} › ";
            d[p + "n"] = r.Count; d[p + "disi"] = r.Excluded; d[p + "tempo"] = r.Pace; d[p + "ort"] = r.Mean; d[p + "medyan"] = r.Median; d[p + "enaz"] = r.Min; d[p + "encok"] = r.Max;
            d[p + "sapma"] = r.Deviation; d[p + "t"] = r.CriticalT; d[p + "hata"] = r.ErrorPercent; d[p + "yeter"] = Enough.GetValueOrDefault(r.Sufficiency, r.Sufficiency);
            d[p + "gereken"] = r.Sufficiency == "Yetersiz" ? StudyRules.RequiredObservations(r, study.Settings) : null;
            d[p + "baz"] = r.Base; d[p + "normal"] = r.Normal; d[p + "std"] = r.Standard; d[p + "tekrar"] = r.Count > 0 ? r.Times : null; d[p + "katki"] = r.Contribution;
            if (r.SeenAs == "split") d[p + "gorulen"] = $"{r.Seen}/{r.OutOf}";
            if (r.SeenAs == "assumed") d[p + "kaydiYok"] = $"{r.OutOf - r.Seen}/{r.OutOf}";
            d[p + "herTR"] = r.EveryText(System.Globalization.CultureInfo.GetCultureInfo("tr-TR")); d[p + "herEN"] = r.EveryText(System.Globalization.CultureInfo.GetCultureInfo("en-GB"));
        }
        var total = StudyRules.TotalStandard(rows);
        var spread = StudyRules.StudyCycleSpread(study);
        var cycles = Analysis.Cycles(study);
        var guide = StudyRules.RecommendedCycles(study);
        var shares = StudyRules.ClassShares(study);
        const string g = "genel › ";
        var ordered = study.Observations.OrderBy(o => o.StartMs).ThenBy(o => o.EndMs).ToList();
        d[g + "notlar"] = string.Join(" | ", ordered.Select(o => string.IsNullOrEmpty(o.Note) ? "-" : o.Note));
        d[g + "puanlar"] = string.Join(" | ", ordered.Select(o => o.Rating?.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? "-"));
        d[g + "toplam"] = total.Total; d[g + "eksik"] = total.Incomplete; d[g + "eszamanli"] = StudyRules.ConcurrentStandard(rows);
        d[g + "yetersiz"] = rows.Count(r => r.Sufficiency == "Yetersiz"); d[g + "hesaplanamayan"] = rows.Count(r => r.Sufficiency == "Hesaplanamıyor" && r.Count > 0);
        d[g + "kayip"] = StudyRules.LossTime(study).Ms / 1000d; d[g + "yanlisBasma"] = StudyRules.ErrorTime(study).Ms / 1000d; d[g + "guvenilmez"] = StudyRules.UnreliableTime(study).Ms / 1000d;
        d[g + "aykiri"] = Advanced.Outliers(study).Sum(x => x.Rows.Count);
        d[g + "cevrim › n"] = spread.Count; d[g + "cevrim › ort"] = spread.Mean; d[g + "cevrim › cv"] = spread.Variation;
        d[g + "cevrim › yarim"] = string.Join(" ", spread.Rows.Where(c => c.Incomplete).Select(c => c.Cycle));
        d[g + "cevrim › isyuku"] = cycles.Sum(c => c.Workload); d[g + "cevrim › gecen"] = cycles.Sum(c => c.Elapsed);
        d[g + "cevrim › tablo"] = guide.Table; d[g + "cevrim › taban"] = guide.Floor;
        if (shares.AllMs > 0) foreach (var (k, v) in shares.ByClass) d[g + "pay › " + k] = v * 100d / shares.AllMs;
        foreach (var v in StudyRules.VideoSpread(study).Where(v => v.Cycles > 0)) d[g + $"video › v{v.Clip + 1}"] = v.Mean;
        d[g + "payEksik"] = StudyRules.AllowanceMissing(study);
        if (StudyRules.SplitTotal(rows) is var (workPart, waitPart)) { d[g + "bekleme › is"] = workPart; d[g + "bekleme › bekle"] = waitPart; }
        var balance = Advanced.LineBalance(study);
        var takt = Advanced.TaktCheck(rows, study.Takt);
        d[g + "takt › yuk"] = takt.Operator; d[g + "takt › sure"] = study.Takt; d[g + "takt › doluluk"] = takt.Load; d[g + "takt › operator"] = takt.Operators;
        d[g + "takt › makine"] = string.Join(" ", takt.MachineOver); d[g + "takt › enAz"] = balance.MinOperators;
        d[g + "dagitim"] = string.Join(" ", Advanced.AutoBalance(study).Select(x => x.Station));
        d[g + "denge › verim"] = balance.Efficiency; d[g + "denge › darbogaz"] = balance.Bottleneck; d[g + "denge › enb"] = balance.Max; d[g + "denge › yuk"] = balance.Stations.Sum(s => s.Load);
        if (total.Total is not null)
        {
            var work = Advanced.StandardWork(study);
            d[g + "operatorSuresi"] = work.Operator; d[g + "isSuresi"] = work.Total;
        }
        return d;
    }

    private static Dictionary<string, object?> Package(string text)
    {
        string file = Path.GetTempFileName();
        try
        {
            File.WriteAllText(file, text);
            var rows = Analysis.Steps(StudyTransfer.Import(file));
            return new() { ["genel › toplam"] = StudyRules.TotalStandard(rows).Total, ["genel › n"] = rows.Sum(r => r.Count) };
        }
        finally { File.Delete(file); }
    }

    private static Dictionary<string, object?> Sampling(JsonElement g)
    {
        var categories = g.GetProperty("kategori").EnumerateArray().Select(k => new SampleCategory { Name = k[0].GetString()!, Classification = k[1].GetString()! }).ToList();
        var study = new Study
        {
            Name = "Altın", Code = "ALTIN", StudyType = "sampling", SampleError = g.GetProperty("hedef").GetDouble(), Settings = new Settings { Confidence = g.GetProperty("guven").GetDouble() },
            Categories = categories, Samples = g.GetProperty("gozlem").EnumerateArray().Select((k, i) => new Sample { AtMs = i * 1500L, Category = categories[k.GetInt32()].Name }).ToList()
        };
        var r = Advanced.AnalyzeSampling(study);
        var d = new Dictionary<string, object?> { ["genel › n"] = r.N, ["genel › hedef"] = r.Goal, ["genel › kalan"] = Advanced.SamplesLeft(study), ["genel › listede"] = Advanced.MeasureCount(study) };
        foreach (var (k, v) in r.ByClass!) d["genel › pay › " + k] = v;
        foreach (var x in r.Rows)
        {
            string p = $"adim › {x.Category} › ";
            d[p + "sayi"] = x.Count; d[p + "pay"] = x.Share; d[p + "alt"] = x.Low; d[p + "ust"] = x.High; d[p + "gereken"] = x.Required;
        }
        return d;
    }

    private static Dictionary<string, object?> Allowance(JsonElement g)
    {
        var r = StudyRules.SuggestAllowance(g.GetProperty("cevap").EnumerateObject().ToDictionary(x => x.Name, x => x.Value.GetInt32()), g.GetProperty("kg").GetDouble(), g.GetProperty("kisisel").GetInt32());
        return new() { ["genel › kisisel"] = r.Personal, ["genel › yorgunluk"] = r.Fatigue, ["genel › toplam"] = r.Total };
    }

    private static readonly Dictionary<string, string> Reasons = new() { ["start"] = "başlangıç", ["end"] = "bitiş", ["duration"] = "süre", ["unmatched"] = "eşi olmayan ölçüm", ["nopair"] = "hiç eşleşme yok" };

    private static Dictionary<string, object?> Observe(JsonElement g)
    {
        var r = Observers.Agreement(Build(g.GetProperty("a")), Build(g.GetProperty("b")));
        var d = new Dictionary<string, object?> { ["genel › satir"] = r.Rows.Count, ["genel › bakilacak"] = r.Checked };
        foreach (var x in r.Rows)
        {
            string p = $"adim › {x.Step} › ";
            d[p + "ortA"] = x.MeanA; d[p + "ortB"] = x.MeanB; d[p + "yuzde"] = x.DiffPercent; d[p + "bas"] = x.StartDiff; d[p + "bit"] = x.EndDiff; d[p + "cift"] = x.Pairs;
            d[p + "essiz"] = x.Unmatched; d[p + "durum"] = x.Ok ? "tamam" : "bak"; d[p + "neden"] = string.Join(", ", x.Reasons.Select(k => Reasons.GetValueOrDefault(k, k)));
        }
        return d;
    }

    private static Dictionary<string, object?> CompareTwo(JsonElement g)
    {
        var r = StudyRules.Compare(Build(g.GetProperty("once")), Build(g.GetProperty("sonra")));
        var d = new Dictionary<string, object?> { ["genel › once"] = r.Before, ["genel › sonra"] = r.After, ["genel › fark"] = r.Diff, ["genel › yuzde"] = r.DiffPercent, ["genel › satir"] = r.Rows.Count,
            ["genel › ortak"] = r.Rows.Count(x => x.Before is not null && x.After is not null) };
        foreach (var x in r.Rows) { d[$"adim › {x.Step} › once"] = x.Before; d[$"adim › {x.Step} › sonra"] = x.After; d[$"adim › {x.Step} › fark"] = x.Diff; }
        return d;
    }

    /// <summary>Beklenen her alan karşılaştırılır; altin.json "yalnizTarayici" listesindekiler (tarayıcının Excel dosyası) burada sorulmaz.</summary>
    private static string? Compare(JsonElement expected, Dictionary<string, object?> got, string view)
    {
        foreach (var (key, want) in Flat(expected, ""))
        {
            if (key.Split(" › ").Any(browserOnly.Contains)) continue;
            if (!got.TryGetValue(key, out var have)) return $"{view} › {key}: alan yok";
            bool same = want.ValueKind switch
            {
                JsonValueKind.Null => have is null,
                JsonValueKind.Number => have is int or long or double && Close(want.GetDouble(), Convert.ToDouble(have), key.EndsWith("› gereken") ? 1 : 1e-9),
                JsonValueKind.True or JsonValueKind.False => have is bool b && b == want.GetBoolean(),
                _ => have is string s && s == want.GetString()
            };
            if (!same) return $"{view} › {key}: beklenen {want.GetRawText()}, gelen {(have is IFormattable f ? f.ToString(null, System.Globalization.CultureInfo.InvariantCulture) : have ?? "boş")}";
        }
        return null;
    }

    private static bool Close(double a, double b, double absolute) => Math.Abs(a - b) <= Math.Max(absolute, 1e-7 * Math.Abs(a));

    private static IEnumerable<(string Key, JsonElement Value)> Flat(JsonElement e, string prefix)
    {
        foreach (var p in e.EnumerateObject())
        {
            string key = prefix.Length == 0 ? p.Name : prefix + " › " + p.Name;
            if (p.Value.ValueKind == JsonValueKind.Object) { foreach (var x in Flat(p.Value, key)) yield return x; }
            else yield return (key, p.Value);
        }
    }
}
