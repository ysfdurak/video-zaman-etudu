namespace VideoZamanEtudu;

/// <summary>Bir adımın iki kişideki tanımı: başlangıç = önceki adımın bitiş notu, bitiş = adımın kendi notu. null: adım o ölçümde yok.</summary>
public record ObserverDefinition(string? Prev, string? StartA, string? StartB, string? EndA, string? EndB, bool Same);
public record ObserverRow(string Step, int CountA, int CountB, int Pairs, int Unmatched, double? MeanA, double? MeanB, double? DiffPercent,
    double? StartDiff, double? EndDiff, double? StartSigned, double? EndSigned, IReadOnlyList<string> Reasons, ObserverDefinition Definition)
{
    public bool Ok => Reasons.Count == 0;
}
public record ObserverResult(IReadOnlyList<ObserverRow> Rows, bool SameVideo, int Checked, double? MeanBoundary, long TolMs, double TolPct);

/// <summary>
/// İki gözlemci karşılaştırması (ölçüm tutarlılığı): aynı videoyu iki kişi bağımsız ölçer. Tarayıcıdaki
/// Web/js/core.js › observerAgreement ile aynı kural; ortak örnekler Shared/ek-alanlar.json › Gozlemci.
/// Adımlar ada göre, ölçümler çevrim numarası ve çevrim içindeki sırayla eşleşir. Kapsam dışı ve süresiz kayıt girmez.
/// </summary>
public static class Observers
{
    private sealed record Item(string Step, string Key, Observation Row);

    /// <summary>Ölçümler: anahtar (adım | çevrim # sıra); sıra başlangıca göre.</summary>
    private static List<Item> Index(Study study, Func<string, string> key)
    {
        var seen = new Dictionary<string, int>();
        var list = new List<Item>();
        foreach (var o in study.Observations.Where(o => !o.Excluded && o.EndMs > o.StartMs).OrderBy(o => o.StartMs).ThenBy(o => o.EndMs))
        {
            string step = key(o.Step), group = step + "|" + o.Cycle;
            int i = seen.GetValueOrDefault(group);
            seen[group] = i + 1;
            list.Add(new Item(step, group + "#" + i, o));
        }
        return list;
    }

    private sealed record Definition(string End, string? Start, string? Prev);
    private static Dictionary<string, Definition> Definitions(Study study, Func<string, string> key)
    {
        var steps = StudyRules.DeriveSteps(study);
        var map = new Dictionary<string, Definition>();
        for (int i = 0; i < steps.Count; i++)
            map[key(steps[i].Name)] = new Definition(steps[i].Note ?? "", i == 0 ? null : steps[i - 1].Note ?? "", i == 0 ? null : steps[i - 1].Name);
        return map;
    }

    public static ObserverResult Agreement(Study a, Study b, long tolMs = 500, double tolPct = 5)
    {
        static double? Mean(IReadOnlyCollection<double> v) => v.Count > 0 ? v.Sum() / v.Count : null;
        var key = StudyRules.NameKeys([StudyRules.StepOrder(a), StudyRules.StepOrder(b)]);
        List<Item> ia = Index(a, key), ib = Index(b, key);
        Dictionary<string, Definition> da = Definitions(a, key), db = Definitions(b, key);
        var rows = new List<ObserverRow>();
        var done = new HashSet<string>();
        foreach (var name in StudyRules.StepOrder(a).Concat(StudyRules.StepOrder(b)))
        {
            string k = key(name);
            if (done.Contains(k)) continue;
            var pa = ia.Where(x => x.Step == k).ToList();
            var pb = ib.Where(x => x.Step == k).ToList();
            if (pa.Count == 0 && pb.Count == 0) continue;
            done.Add(k);
            var other = pb.ToDictionary(x => x.Key, x => x.Row);
            var pairs = pa.Where(x => other.ContainsKey(x.Key)).Select(x => (A: x.Row, B: other[x.Key])).ToList();
            double? meanA = Mean(pa.Select(x => x.Row.Seconds).ToList()), meanB = Mean(pb.Select(x => x.Row.Seconds).ToList());
            double? start = Mean(pairs.Select(p => Math.Abs(p.B.StartMs - p.A.StartMs) / 1000d).ToList());
            double? end = Mean(pairs.Select(p => Math.Abs(p.B.EndMs - p.A.EndMs) / 1000d).ToList());
            double? diff = meanA is double m && m != 0 && meanB is double n ? (n - m) / m * 100 : null;
            int unmatched = pa.Count + pb.Count - 2 * pairs.Count;
            var reasons = new List<string>();
            if (start * 1000 > tolMs) reasons.Add("start");
            if (end * 1000 > tolMs) reasons.Add("end");
            if (diff is double d && Math.Abs(d) > tolPct) reasons.Add("duration");
            if (unmatched > 0) reasons.Add("unmatched");
            if (pairs.Count == 0) reasons.Add("nopair");
            Definition? x = da.GetValueOrDefault(k), y = db.GetValueOrDefault(k);
            rows.Add(new ObserverRow(name, pa.Count, pb.Count, pairs.Count, unmatched, meanA, meanB, diff, start, end,
                Mean(pairs.Select(p => (p.B.StartMs - p.A.StartMs) / 1000d).ToList()), Mean(pairs.Select(p => (p.B.EndMs - p.A.EndMs) / 1000d).ToList()), reasons,
                new ObserverDefinition(x?.Prev ?? y?.Prev, x?.Start, y?.Start, x?.End, y?.End, (x?.End ?? "") == (y?.End ?? "") && (x?.Start ?? "") == (y?.Start ?? ""))));
        }
        var paired = rows.Where(r => r.Pairs > 0).ToList();
        return new ObserverResult(rows, VideoOf(a) == VideoOf(b), rows.Count(r => !r.Ok),
            Mean(paired.SelectMany(r => new[] { r.StartDiff!.Value, r.EndDiff!.Value }).ToList()), tolMs, tolPct);
    }

    public static string VideoOf(Study s) => s.ExpectedVideoName.Length > 0 ? s.ExpectedVideoName : s.VideoLabel;
}
