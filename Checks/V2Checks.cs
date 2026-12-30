using System.Text.Json;

namespace VideoZamanEtudu;

/// <summary>
/// Masaüstü v2 (tarayıcı v1.5–v1.7 kuralları): isteğe bağlı paket alanları, adım temposu, tolerans kalemleri,
/// süreç sırası, karşılaştırma, devam noktası, ölçüm sırası ve toplu yedek.
/// Shared/ek-alanlar.json tarayıcı çekirdeğinden üretilir; C# aynı paketi aynı metinle yazmalı ve aynı sonuçları bulmalıdır.
/// </summary>
internal static class V2Checks
{
    private static int pass, fail;

    public static void Run(string? demoPath, string? sharedPath)
    {
        Rules();
        Flow();
        Transfer();
        Remaining(demoPath);
        if (demoPath != null) Backup(demoPath);
        if (sharedPath != null) Shared(sharedPath, demoPath);
        Console.WriteLine($"v2 kontrolleri: {pass} geçti, {fail} kaldı.");
        if (fail > 0) throw new Exception($"{fail} v2 kontrolü başarısız.");
    }

    private static void Check(string name, Func<bool> test)
    {
        bool ok;
        string detail = "";
        try { ok = test(); }
        catch (Exception error) { ok = false; detail = $" ({error.GetType().Name}: {error.Message})"; }
        if (ok) pass++;
        else { fail++; Console.WriteLine("KALDI  " + name + detail); }
    }

    private static bool Same(double? actual, double? expected) =>
        actual is null || expected is null ? actual is null && expected is null
            : Math.Abs(actual.Value - expected.Value) <= 1e-9 * Math.Max(1, Math.Abs(expected.Value));

    private static double? Num(JsonElement e) => e.ValueKind == JsonValueKind.Null ? null : e.GetDouble();

    private static Observation R(long start, long end, string step, int cycle = 1, bool excluded = false, string cls = "") =>
        new() { StartMs = start, EndMs = end, Step = step, Cycle = cycle, Excluded = excluded, Classification = cls };

    private static Observation Loss(Observation o) { o.Mark = "loss"; return o; }

    private static void Rules()
    {
        Check("Tolerans kalemleri temizlenir", () =>
            StudyRules.CleanAllowanceParts(new Dictionary<string, double> { ["Personal"] = 5, ["Fatigue"] = 4, ["Delay"] = 0, ["Other"] = -1, ["Foo"] = 3 })
                is { Count: 2 } d && d["Personal"] == 5 && d["Fatigue"] == 4);
        Check("Tolerans kalemleri toplamı %100 olamaz", () =>
            StudyRules.CleanAllowanceParts(new Dictionary<string, double> { ["Personal"] = 60, ["Fatigue"] = 40 }).Count == 0);
        Check("Tolerans toplamı ondalık kaymasız", () => StudyRules.AllowanceSum(new Dictionary<string, double> { ["Personal"] = 0.1, ["Fatigue"] = 0.2 }) == 0.3);
        Check("Kalemler toplam tutmazsa düşer", () =>
            StudyRules.MatchingParts(new Dictionary<string, double> { ["Personal"] = 5, ["Fatigue"] = 4 }, 12).Count == 0 &&
            StudyRules.MatchingParts(new Dictionary<string, double> { ["Personal"] = 5, ["Fatigue"] = 4 }, 9).Count == 2);
        Check("Adım temposu (0, 300] aralığında", () =>
            StudyRules.CleanStepPace(new Dictionary<string, double> { ["A"] = 0, ["B"] = 301, [" C "] = 90 }) is { Count: 1 } p && p["C"] == 90);
        Check("Takt pozitif", () => StudyRules.CleanTakt(0) is null && StudyRules.CleanTakt(-3) is null && StudyRules.CleanTakt(20) == 20);
        Check("Adım listesi: boş ve tekrar atılır, sınıf denetlenir, not kısaltılır", () =>
            StudyRules.CleanSteps(new[] { new StepDef { Name = " A " }, new StepDef { Name = "A" }, new StepDef { Name = "" },
                new StepDef { Name = "B", Classification = "XYZ", Note = new string('x', 300) } }) is { Count: 2 } s &&
            s[0].Name == "A" && s[1].Classification == "" && s[1].Note!.Length == 200);
        Check("Etüt bilgileri: bilinmeyen alan ve boş değer atılır", () =>
            StudyRules.CleanInfo(new Dictionary<string, string> { ["Operator"] = " Ali ", ["Foo"] = "x", ["Shift"] = " " }) is { Count: 1 } i && i["Operator"] == "Ali");
        Check("Kayıt notu boşsa null", () => new Observation { Note = "  " }.Note is null && new Observation { Note = " a " }.Note == "a");

        // v2.3: pay yöntemi (Web/tests/v23.test.mjs ile aynı örnekler)
        var one = new Study { Observations = new() { R(0, 10000, "A") } };
        one.Settings = new Settings { Allowance = 15, AllowanceMethod = "normal" };
        Check("v2.3 pay yöntemi: normal sürenin yüzdesi × (1 + p)", () => Same(Analysis.Steps(one)[0].Standard, 11.5));
        one.Settings = new Settings { Allowance = 15, AllowanceMethod = "shift" };
        Check("v2.3 pay yöntemi: vardiyanın yüzdesi ÷ (1 − p)", () => Same(Analysis.Steps(one)[0].Standard, 10 / 0.85));
        one.Settings = new Settings { Allowance = 15 };
        Check("v2.3 pay yöntemi: alan yok = eski kural", () => one.Settings.Method == "shift" && Same(Analysis.Steps(one)[0].Standard, 10 / 0.85));
        Check("v2.3 pay yöntemi: geçersiz değer atılır, yeni etüt normal", () =>
            new Settings { AllowanceMethod = "garip" }.AllowanceMethod is null && Settings.ForNewStudy().Method == "normal" && new Settings().Method == "shift");
        Check("v2.3 eşzamanlı: yalnız true tutulur", () =>
            StudyRules.CleanSteps(new[] { new StepDef { Name = "A", Concurrent = true }, new StepDef { Name = "B", Concurrent = false } }) is [{ Concurrent: true }, { Concurrent: null }]);
        var inner = new Study
        {
            Steps = new() { new StepDef { Name = "Toplama" }, new StepDef { Name = "Tarama", Concurrent = true } },
            Observations = new() { R(2000, 7000, "Toplama"), R(5000, 7000, "Tarama") }
        };
        var innerRows = Analysis.Steps(inner);
        Check("v2.3 eşzamanlı: toplama girmez, ayrı toplam, çevrimde ayrı süre", () =>
            Same(StudyRules.TotalStandard(innerRows).Total, 5) && Same(StudyRules.ConcurrentStandard(innerRows), 2) &&
            Analysis.Cycles(inner).Single() is { Elapsed: 5d, Workload: 7d, Concurrent: 2d } &&
            StudyRules.StudyCycleSpread(inner).Rows.Single().Concurrent == 2d);
        Check("v2.3 eşzamanlı: ev sahibi adım ve göreli başlangıç", () => Advanced.ConcurrentHost(inner, "Tarama") is { Host: "Toplama", Offset: 0.6 });

        // C11: onaydan önce sorulacak adımlar (tarayıcıdaki approvalIssues ile aynı)
        var approval = new Study { Observations = new() { R(0, 1000, "A", 1), R(1000, 3000, "A", 2), R(3000, 6000, "A", 3), R(6000, 7000, "B", 1),
            R(7000, 9000, "C", 1), R(9000, 11000, "C", 2), R(11000, 13000, "C", 3) } };
        Check("C11 onay sorusu: yetersiz ve hesaplanamayan adımlar", () => StudyRules.ApprovalIssues(approval) is { Count: 2 } a &&
            a[0] is { Step: "A", Kind: "insufficient", Count: 3, Required: > 3 } && a[1] is { Step: "B", Kind: "na", Count: 1, Required: null });
        Check("C11 ölçümsüz etütte onay sorusu yok", () => StudyRules.ApprovalIssues(new Study()).Count == 0);
        Check("C11 onaylayan adı kırpılır", () => StudyRules.ApproverName("  M. Yıldız ") == "M. Yıldız" && StudyRules.ApproverName("  ") == "" &&
            StudyRules.ApproverName(null) == "" && StudyRules.ApproverName(new string('x', 100)).Length == 80);

        var study = new Study { Settings = new Settings { Pace = 100 }, Observations = new() { R(0, 1000, "A"), R(0, 2000, "B") } };
        study.StepPace["A"] = 120;
        var rows = Analysis.Steps(study).ToDictionary(r => r.Step);
        Check("Adım temposu yalnız o adımı etkiler", () => rows["A"].Pace == 120 && Same(rows["A"].Normal, 1.2) && rows["B"].Pace == 100 && Same(rows["B"].Normal, 2));

        var noSteps = new Study { Observations = new() { R(5000, 6000, "Son", cls: "NVA"), R(0, 1000, "İlk", cls: "VA"), R(1000, 2000, "İlk", cls: "SVA"), R(2000, 3000, "İlk", cls: "SVA") } };
        Check("Adım listesi yoksa ölçümlerden çıkar (ilk görülme sırası, en sık sınıf)", () =>
            StudyRules.DeriveSteps(noSteps) is { Count: 2 } d && d[0].Name == "İlk" && d[0].Classification == "SVA" && d[1].Classification == "NVA");
        noSteps.Steps = new() { new StepDef { Name = "Son" } };
        Check("Süreç sırası: liste önce, listede olmayanlar sonda", () => StudyRules.StepOrder(noSteps).SequenceEqual(new[] { "Son", "İlk" }));

        var spread = StudyRules.CycleSpread(new[] { new CycleResult(1, 10, 10), new CycleResult(2, 10, 10), new CycleResult(3, 10, 10), new CycleResult(4, 20, 20) });
        Check("Çevrim değişkenliği ve %20 sapma (tam %20 sapma işaretlenmez)", () => Same(spread.Mean, 12.5) && spread.Rows.Single(r => r.Outlier).Cycle == 4);
        Check("İki çevrimde sapma işaretlenmez", () =>
            StudyRules.CycleSpread(new[] { new CycleResult(1, 10, 10), new CycleResult(2, 30, 30) }).Rows.All(r => !r.Outlier));

        // Yarım kalan son çevrim (Web/tests/inceleme.test.mjs ile aynı örnek): 3 tam çevrim + 4. çevrimin yalnız ilk adımı.
        long[] marks = { 0, 1500, 4700, 5500, 7500, 9200, 12200, 13100, 15300, 16700, 20300, 21000, 23100 };
        string[] names = { "Pick pallet", "Wrap", "Label", "Move to dock" };
        var partial = new Study { Observations = Enumerable.Range(0, 12).Select(i => R(marks[i], marks[i + 1], names[i % 4], i / 4 + 1)).ToList() };
        partial.Observations.Add(R(24000, 25500, "Pick pallet", 4));
        var partialSpread = StudyRules.StudyCycleSpread(partial);
        Check("Yarım son çevrim ortalamaya girmez, işaretlenmez", () =>
            StudyRules.IncompleteCycles(partial, Analysis.Cycles(partial)).SequenceEqual(new[] { 4 }) &&
            partialSpread.Count == 3 && Same(partialSpread.Mean, 7.7) &&
            partialSpread.Rows.Single(r => r.Cycle == 4) is { Incomplete: true, Outlier: false, DiffPercent: null } &&
            partialSpread.Rows.All(r => !r.Outlier));
        partial.Observations.RemoveAt(partial.Observations.Count - 1);
        Check("Üç adımdan biri ölçülünce tam çevrim 0, hepsi ölçülünce 1", () =>
        {
            var one = new Study { Steps = { new StepDef { Name = "Al" }, new StepDef { Name = "Taşı" } }, Observations = { new Observation { Step = "Al", Cycle = 1, StartMs = 0, EndMs = 2000 } } };
            bool none = StudyRules.FullCycles(one) == 0;
            one.Observations.Add(new Observation { Step = "Taşı", Cycle = 1, StartMs = 2000, EndMs = 3000 });
            return none && StudyRules.FullCycles(one) == 1;
        });
        Check("Tam son çevrim yarım sayılmaz", () => StudyRules.IncompleteCycles(partial, Analysis.Cycles(partial)).Count == 0);
    }

    private static void Flow()
    {
        var f = new MeasureFlow { Cycle = 1 };
        f.Advance(3); f.Advance(3);
        Check("Ölçüm sırası: son adımdan sonra çevrim artar", () => { f.Advance(3); return f.Index == 0 && f.Cycle == 2; });
        f.Select(2, 3);
        f.AfterRecord(excluded: true, autoAdvance: true, count: 3);
        Check("Kapsam dışı kayıt önceki adıma döner, çevrimi değiştirmez", () => f.Index == 0 && f.Cycle == 2 && f.Resume is null);
        f.AfterRecord(excluded: false, autoAdvance: false, count: 3);
        Check("Otomatik ilerleme kapalıysa adım kalır", () => f.Index == 0);
        f.Added(4);
        Check("Yeni adım seçilir, önceki hatırlanır", () => f.Index == 3 && f.Resume == 0);

        var s = new Study
        {
            Steps = new() { new StepDef { Name = "A" }, new StepDef { Name = "B" } },
            Observations = new() { R(0, 1000, "A", 1), R(1000, 2000, "B", 1), R(2000, 3000, "A", 2), R(3000, 3500, "Bekle", 2, true) }
        };
        Check("Devam noktası: son geçerli kayıttan sonraki adım, son kaydın bitişi", () => StudyRules.Resume(s) == new ResumePoint(1, 2, 3500));
        s.Observations.Add(R(3500, 4000, "B", 2));
        Check("Devam noktası: son adımdan sonra çevrim artar", () => StudyRules.Resume(s) == new ResumePoint(0, 3, 4000));
        Check("Devam noktası: kayıt yoksa ilk adım, çevrim 1", () => StudyRules.Resume(new Study()) == new ResumePoint(0, 1, null));
    }

    /// <summary>
    /// İnceleme kalan maddeleri (tarayıcıdaki Web/tests/v24.test.mjs ile aynı kurallar):
    /// C19 kapsam dışı süre ayrı gösterilir; C51 farklı adlı video bağlanınca ilk ad korunur ve pakette taşınır;
    /// C47/C48 demo etüdünde bitiş anları ve etüt bilgileri dolu.
    /// </summary>
    private static void Remaining(string? demoPath)
    {
        var s = new Study { Name = "E", Code = "K", Observations = new() { R(0, 2000, "A"), Loss(R(2000, 3000, "B", cls: "NVA")), R(3000, 4000, "A", cycle: 2) } };
        Check("C19: kayıp süre, adımları ve ölçülen toplam", () =>
            StudyRules.LossTime(s) is { Ms: 1000, AllMs: 4000 } o && o.Steps.SequenceEqual(new[] { "B" }) &&
            StudyRules.StepLossSeconds(s, "B") == 1 && StudyRules.StepLossSeconds(s, "A") is null);
        s.Steps.Add(new StepDef { Name = "A", Classification = "VA" });
        s.Steps.Add(new StepDef { Name = "B", Classification = "NVA" });
        Check("C19: kayıp NVA adımı iyileştirme satırında ölçülen süreyle", () =>
            Advanced.Improvements(s) is [{ Step: "B", Contribution: null, Share: null, Loss: 1 }]);

        var v = new Study { Name = "E", Code = "K", ExpectedVideoName = "test.mp4", Observations = new() { R(0, 1000, "A") } };
        StudyRules.RelinkVideo(v, "C:/videolar/test.webm");
        Check("C51: farklı adlı video bağlanınca ilk ad saklanır", () => v.VideoLabel == "test.webm" && v.OriginalVideoName == "test.mp4");
        StudyRules.RelinkVideo(v, "C:/videolar/ucuncu.mp4");
        Check("C51: ikinci değişimde de ilk ad kalır", () => v.VideoLabel == "ucuncu.mp4" && v.OriginalVideoName == "test.mp4");
        var json = System.Text.Encoding.UTF8.GetString(StudyTransfer.ExportBytes(v));
        var back = StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(json));
        Check("C51: ilk ad pakette taşınır ve geri gelir", () =>
            json.Contains("\"OriginalVideoName\":\"test.mp4\"") && back.ExpectedVideoName == "ucuncu.mp4" && back.OriginalVideoName == "test.mp4");
        StudyRules.RelinkVideo(v, "C:/videolar/TEST.MP4");
        Check("C51: ilk ada dönülünce ilk ad silinir, pakete yazılmaz", () =>
            v.OriginalVideoName == "" && !System.Text.Encoding.UTF8.GetString(StudyTransfer.ExportBytes(v)).Contains("OriginalVideoName"));
        var bad = json.Replace("\"OriginalVideoName\":\"test.mp4\"", "\"OriginalVideoName\":5");
        Check("C51: bozuk ilk ad paketi reddettirmez", () => bad != json && StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(bad)).OriginalVideoName == "");
        var local = JsonSerializer.Deserialize<Study>(JsonSerializer.Serialize(back))!;
        Check("C51: yerel kayıt ilk adı geri getirir", () => local.OriginalVideoName == "test.mp4");

        // C12 (kullanıcı kararı B): onay kaldırılınca durum Taslak, onaylayan ve tarih boş, kayıt etüt notunun sonunda;
        // not 200 karakteri geçmez. Beklenen metinler Web/tests/v24.test.mjs ile aynı.
        const string entry = "Onay kaldırıldı: 14.12.2026, M. Yıldız, neden: kayıt eklendi";
        const string old1 = "Onay kaldırıldı: 01.12.2026, A. Kaya, neden: ayar değişti";
        const string old2 = "Approval removed: 2026-12-02, B. Demir, reason: step changed";
        const string user = "Raf düzeni gece vardiyasında değişti; ölçüm sabah tekrarlandı";
        Check("C12: boş nota kayıt", () => StudyRules.AppendApprovalNote(null, entry) == entry && StudyRules.AppendApprovalNote("  Kısa not ", entry) == "Kısa not | " + entry);
        Check("C12: sığmazsa önce en eski onay kaydı atılır, kullanıcı notu kalır", () =>
            StudyRules.AppendApprovalNote($"{user} | {old1} | {old2}", entry) == $"{user} | {old2} | {entry}");
        Check("C12: yine sığmazsa kullanıcı notunun sonu kısalır, toplam 200", () =>
            StudyRules.AppendApprovalNote(new string('a', 190), entry) is { Length: 200 } cut && cut == new string('a', 200 - entry.Length - 4) + "… | " + entry);
        Check("C12: tekrar tekrar eklenince 200'ü geçmez, son kayıt tam", () =>
        {
            string n = "";
            for (int i = 0; i < 8; i++) { n = StudyRules.AppendApprovalNote(n, entry); if (n.Length > 200 || !n.EndsWith(entry)) return false; }
            return true;
        });
        var ap = new Study { Name = "E", Code = "K", Status = "approved", ApprovedBy = "M. Yıldız", ApprovedAt = "2026-12-14",
            Info = new() { ["Note"] = "Kısa not", ["Operator"] = "A" }, Observations = new() { R(0, 1000, "A"), R(1000, 2500, "A", cycle: 2) } };
        double? standard = Analysis.Steps(ap)[0].Standard;
        Check("C12: onay kaldırılır, hesap değişmez", () => StudyRules.RevokeApproval(ap, entry) &&
            ap is { Status: "", ApprovedBy: "", ApprovedAt: "" } && ap.Info["Note"] == "Kısa not | " + entry && ap.Info["Operator"] == "A" &&
            Same(Analysis.Steps(ap)[0].Standard, standard));
        Check("C12: onaylı olmayan etütte bir şey değişmez", () => !StudyRules.RevokeApproval(ap, entry) && ap.Info["Note"] == "Kısa not | " + entry &&
            !StudyRules.RevokeApproval(new Study { Status = "done" }, entry));
        var apJson = System.Text.Encoding.UTF8.GetString(StudyTransfer.ExportBytes(ap));
        var apBack = StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(apJson));
        Check("C12: kayıt pakette taşınır, durum Taslak", () => !apJson.Contains("\"Status\"") && !apJson.Contains("ApprovedBy") &&
            apBack.Status == "" && apBack.Info["Note"].EndsWith(entry));
        Check("C12: değişiklik türleri tarayıcıyla aynı sırada", () => StudyRules.UnapproveReasons.SequenceEqual(new[] { "measure", "recordAdd", "recordEdit", "recordDelete", "excluded", "step", "settings", "allowance" }));

        if (demoPath == null) return;
        var demo = StudyTransfer.Import(demoPath);
        Check("C47: demo adımlarının hepsinde bitiş anı yazılı", () => demo.Steps.Count == 6 && demo.Steps.All(x => !string.IsNullOrWhiteSpace(x.Note)));
        Check("C48: demo etüt bilgileri dolu", () => StudyRules.InfoFields.All(k => demo.Info.TryGetValue(k, out var x) && x.Length > 0));
        Check("C19: demoda Bekleme 2 sn kapsam dışı, ölçülen toplamın parçası", () =>
            StudyRules.LossTime(demo) is { Ms: 2000 } o && o.Steps.SequenceEqual(new[] { "Bekleme" }) && o.AllMs > o.Ms);
    }

    private static void Transfer()
    {
        var study = new Study { Name = "E", Code = "K", Observations = new() { R(0, 1000, "A") } };
        var json = System.Text.Encoding.UTF8.GetString(StudyTransfer.ExportBytes(study));
        Check("Ek alan yoksa pakete yazılmaz (Windows v1.2 paketiyle aynı)", () =>
            !json.Contains("Steps") && !json.Contains("Info") && !json.Contains("StepPace") && !json.Contains("Takt") &&
            !json.Contains("AllowanceParts") && !json.Contains("Note"));
        foreach (var (name, replace) in new[]
        {
            ("Steps metin", "\"Steps\":\"x\""), ("Info dizi", "\"Info\":[1]"), ("StepPace metin", "\"StepPace\":{\"A\":\"y\"}"),
            ("Takt metin", "\"Takt\":\"20\""), ("AllowanceParts dizi", "\"AllowanceParts\":[5]")
        })
        {
            var bad = json[..^1] + "," + replace + "}";
            Check("Bozuk isteğe bağlı alan paketi reddettirmez: " + name, () =>
                StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(bad)) is { Steps.Count: 0, Info.Count: 0, StepPace.Count: 0, Takt: null, AllowanceParts.Count: 0 });
        }
        var badRating = json.Replace("\"Cycle\":1}", "\"Cycle\":1,\"Rating\":\"yüksek\"}");
        Check("v2.1: metin tempo puanı yok sayılır, paket açılır", () => badRating != json && StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(badRating)).Observations[0].Rating is null);
        var badFrame = json[..^1] + ",\"Steps\":[{\"Name\":\"A\",\"Classification\":\"VA\",\"FrameMs\":\"x\",\"Type\":\"Uçan\",\"Station\":\" 1 \"}]}";
        Check("v2.1: bozuk kare ve tür atılır, adım kalır", () =>
            StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(badFrame)).Steps is [{ Name: "A", FrameMs: null, Type: null, Station: "1" }]);
        Check("v2.1: tempo puanı sınırları", () => new Observation { Rating = 0 }.Rating is null && new Observation { Rating = 301 }.Rating is null && new Observation { Rating = 95 }.Rating == 95);
        var withNote = json.Replace("\"Cycle\":1}", "\"Cycle\":1,\"Note\":5}");
        Check("v2.3: pay yöntemi alanı yoksa yazılmaz", () => !json.Contains("AllowanceMethod"));
        foreach (var bad in new[] { "5", "\"yuzde\"", "null", "true" })
        {
            var withMethod = json.Replace("\"Stable\":false}", "\"Stable\":false,\"AllowanceMethod\":" + bad + "}");
            Check("v2.3: bozuk pay yöntemi paketi reddettirmez: " + bad, () => withMethod != json &&
                StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(withMethod)).Settings is { AllowanceMethod: null, Method: "shift" });
        }
        var badConcurrent = json[..^1] + ",\"Steps\":[{\"Name\":\"A\",\"Classification\":\"VA\",\"Concurrent\":\"evet\"}]}";
        Check("v2.3: metin eşzamanlı değeri yok sayılır, adım kalır", () =>
            StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(badConcurrent)).Steps is [{ Name: "A", Concurrent: null }]);
        Check("Metin olmayan kayıt notu yok sayılır", () => withNote != json && StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(withNote)).Observations[0].Note is null);
        Check("Hata iletilerinde çeviri anahtarı var", () =>
        {
            try { StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(json.Replace("\"Version\":1", "\"Version\":2"))); return false; }
            catch (InvalidDataException e) { return (string?)e.Data["key"] == "pkg.version"; }
        });

        var local = new Study { Name = "E", Code = "K", Takt = 20, Observations = new() { R(0, 1000, "A") } };
        local.Observations[0].Note = "not";
        local.Steps.Add(new StepDef { Name = "A", Classification = "VA", Note = "biter" });
        local.Info["Operator"] = "Ali";
        local.StepPace["A"] = 90;
        local.Settings.Allowance = 9;
        local.AllowanceParts["Personal"] = 5; local.AllowanceParts["Fatigue"] = 4;
        var back = JsonSerializer.Deserialize<Study>(JsonSerializer.Serialize(local))!;
        Check("Yerel kayıt v2 alanlarını geri getirir", () =>
            back.Takt == 20 && back.Observations[0].Note == "not" && back.Steps[0] is { Name: "A", Classification: "VA", Note: "biter" } &&
            back.Info["Operator"] == "Ali" && back.StepPace["A"] == 90 && back.AllowanceParts.Count == 2);
        var old = JsonSerializer.Deserialize<Study>("{\"Name\":\"E\",\"Code\":\"K\",\"Observations\":[],\"Settings\":{},\"Frequency\":{}}")!;
        Check("v1.2 yerel kaydı v2'de açılır (yeni alanlar boş)", () =>
            old.Steps.Count == 0 && old.Info.Count == 0 && old.StepPace.Count == 0 && old.Takt is null && old.AllowanceParts.Count == 0);
    }

    private static void Backup(string demoPath)
    {
        var dir = Path.Combine(Path.GetTempPath(), "vz-yedek-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        try
        {
            var a = StudyTransfer.Import(demoPath);
            var b = StudyTransfer.Import(demoPath); b.Name = "İkinci"; b.Observations = b.Observations.Take(4).ToList();
            var c = StudyTransfer.Import(demoPath); c.Code = "Başka/Kod";
            var zip = Path.Combine(dir, "yedek.zip");
            var written = StudyBackup.Write(new[] { a, b, c }, zip);
            Check("Yedek: üç etüt, ayrı dosya adları", () =>
            {
                using var archive = System.IO.Compression.ZipFile.OpenRead(zip);
                return written == new BackupResult(3, 0) && archive.Entries.Select(e => e.Name.ToLowerInvariant()).Distinct().Count() == 3 && StudyBackup.IsZip(zip);
            });
            Check("Yedek: boş depoya üçü eklenir", () => StudyBackup.Read(zip, Array.Empty<Study>()) is { Add.Count: 3, Same: 0, Failed.Count: 0 });
            Check("Yedek: kayıtlı olan ikinci kez eklenmez", () => StudyBackup.Read(zip, new[] { a }) is { Add.Count: 2, Same: 1 });
            Check("Yedek: 1.001 etüt alınır ve geri açılır (VZE-03)", () =>
            {
                var cok = Enumerable.Range(0, 1001).Select(i => { var s = new Study { Name = "E" + i, Code = "K" + i, ExpectedVideoName = "v.mp4", Observations = new() { R(0, 1000 + i, "A") } }; return s; }).ToList();
                var buyuk = Path.Combine(dir, "buyuk.zip");
                return StudyBackup.Write(cok, buyuk) == new BackupResult(1001, 0) && StudyBackup.Read(buyuk, Array.Empty<Study>()) is { Add.Count: 1001, Failed.Count: 0 };
            });
            Check("Yedek olmayan dosya .zip sayılmaz", () => !StudyBackup.IsZip(demoPath));
            var notZip = Path.Combine(dir, "x.zip");
            File.WriteAllText(notZip, "merhaba");
            Check("Bozuk yedek anahtarla reddedilir", () =>
            {
                try { StudyBackup.Read(notZip, Array.Empty<Study>()); return false; }
                catch (InvalidDataException e) { return (string?)e.Data["key"] == "backup.notZip"; }
            });
        }
        finally
        {
            Directory.Delete(dir, true);
        }
    }

    private static void Shared(string path, string? demoPath)
    {
        using var document = JsonDocument.Parse(File.ReadAllBytes(path));
        var root = document.RootElement;
        string package = root.GetProperty("Package").GetString()!;
        var e = root.GetProperty("Expected");
        var study = StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(package));
        Check("Ortak paket: C# aynı paketi aynı metinle yazar", () => System.Text.Encoding.UTF8.GetString(StudyTransfer.ExportBytes(study)) == package);
        var rows = StudyRules.InProcessOrder(study, Analysis.Steps(study));
        Check("Ortak paket: süreç sırası", () => rows.Select(r => r.Step).SequenceEqual(e.GetProperty("ProcessOrder").EnumerateArray().Select(x => x.GetString()!)));
        foreach (var x in e.GetProperty("Steps").EnumerateArray())
        {
            string step = x.GetProperty("Step").GetString()!;
            var r = rows.Single(r => r.Step == step);
            Check("Ortak paket: " + step + " tempo, normal, standart, katkı, yeterlilik", () =>
                Same(r.Pace, x.GetProperty("Pace").GetDouble()) && Same(r.Normal, Num(x.GetProperty("Normal"))) &&
                Same(r.Standard, Num(x.GetProperty("Standard"))) && Same(r.Contribution, Num(x.GetProperty("Contribution"))) &&
                r.Sufficiency == x.GetProperty("Sufficiency").GetString());
            if (x.GetProperty("Required").ValueKind == JsonValueKind.Number)
                Check("Ortak paket: " + step + " gereken n", () => StudyRules.RequiredObservations(r, study.Settings) == x.GetProperty("Required").GetInt32());
        }
        var (total, incomplete) = StudyRules.TotalStandard(rows);
        Check("Ortak paket: çevrim başına standart süre", () => Same(total, Num(e.GetProperty("Total"))) && incomplete == e.GetProperty("Incomplete").GetBoolean());
        var spread = StudyRules.CycleSpread(Analysis.Cycles(study));
        var es = e.GetProperty("Spread");
        Check("Ortak paket: çevrim değişkenliği", () =>
            Same(spread.Mean, Num(es.GetProperty("Mean"))) && Same(spread.Deviation, Num(es.GetProperty("Deviation"))) &&
            Same(spread.Variation, Num(es.GetProperty("Variation"))) &&
            spread.Rows.Where(c => c.Outlier).Select(c => c.Cycle).SequenceEqual(es.GetProperty("Outliers").EnumerateArray().Select(c => c.GetInt32())));
        Check("Ortak paket: tolerans kalemleri", () =>
            study.AllowanceParts.Count == e.GetProperty("Parts").EnumerateObject().Count() &&
            e.GetProperty("Parts").EnumerateObject().All(p => Same(study.AllowanceParts[p.Name], p.Value.GetDouble())));
        Check("Ortak paket: kayıt notları", () =>
            study.Observations.Where(o => o.Note != null).Select(o => (o.StartMs, o.Note!))
                .SequenceEqual(e.GetProperty("Notes").EnumerateArray().Select(n => (n.GetProperty("StartMs").GetInt64(), n.GetProperty("Note").GetString()!))));
        Check("Ortak paket: etüt bilgileri, adım açıklamaları, takt", () =>
            study.Info["Operator"] == "A. Kaya" && study.Steps[0].Note == "kutu masaya konunca biter" && study.Takt == 18.5);
        V21Shared(root, study);
        if (root.TryGetProperty("V23", out var v23)) V23Shared(v23);
        Check("v2.7.5 ortak dosyada üst üste kayıt örnekleri var", () => root.TryGetProperty("Kayit", out _));
        if (root.TryGetProperty("Kayit", out var records)) RecordsShared(records);
        Check("v2.8.0 ortak dosyada iki gözlemci örnekleri var", () => root.TryGetProperty("Gozlemci", out _));
        if (root.TryGetProperty("Gozlemci", out var observers)) ObserversShared(observers);
        Check("Ad eşleştirme örnekleri var", () => root.TryGetProperty("AdEslestirme", out _));
        if (root.TryGetProperty("AdEslestirme", out var adlar)) NamesShared(adlar);
        if (root.TryGetProperty("Yontem", out var yontem)) YontemShared(yontem, demoPath);
        if (root.TryGetProperty("PayOnerisi", out var pay)) PayOnerisiShared(pay);
        if (demoPath == null) return;
        var plain = StudyTransfer.Import(demoPath);
        Check("Ortak: adım listesi olmayan demoda çıkarılan adımlar", () =>
            StudyRules.DeriveSteps(plain).Select(s => (s.Name, s.Classification))
                .SequenceEqual(e.GetProperty("DerivedSteps").EnumerateArray().Select(s => (s.GetProperty("Name").GetString()!, s.GetProperty("Classification").GetString()!))));
        Check("Ortak: süreç sırası (adım listesiz)", () =>
            StudyRules.StepOrder(plain).SequenceEqual(e.GetProperty("PlainOrder").EnumerateArray().Select(s => s.GetString()!)));
        Check("Ad eşleştirme: I/i iki dilde de eşleşir", () =>
            StudyRules.NameKey("PICKING ") == StudyRules.NameKey("Picking") && StudyRules.NameKey("KIRMA") == StudyRules.NameKey("Kırma") && StudyRules.NameKey("Pick") != StudyRules.NameKey("Pack"));
        var cmp = StudyRules.Compare(plain, study);
        var ec = e.GetProperty("Compare");
        Check("Ortak: önce/sonra toplamları", () =>
            Same(cmp.Before, Num(ec.GetProperty("Before"))) && Same(cmp.After, Num(ec.GetProperty("After"))) &&
            Same(cmp.Diff, Num(ec.GetProperty("Diff"))) && Same(cmp.DiffPercent, Num(ec.GetProperty("DiffPercent"))));
        Check("Ortak: önce/sonra satırları", () =>
            cmp.Rows.Count == ec.GetProperty("Rows").GetArrayLength() &&
            cmp.Rows.Zip(ec.GetProperty("Rows").EnumerateArray()).All(p => p.First.Step == p.Second.GetProperty("Step").GetString() &&
                Same(p.First.Before, Num(p.Second.GetProperty("Before"))) && Same(p.First.After, Num(p.Second.GetProperty("After")))));
    }

    /// <summary>v2.3 (tarayıcı v2.3): eşzamanlı (iç iş) adım ve pay yöntemi — Tools/EkAlanlar/uret.mjs › v23().</summary>
    /// <summary>VZE-02 (24 Aralık 2026): üst üste kayıt ve konum okuma tarayıcıyla aynı.</summary>
    private static void RecordsShared(JsonElement shared)
    {
        var obs = shared.GetProperty("Observations").Deserialize<List<Observation>>()!;
        HashSet<string> Skip(JsonElement x) => x.GetProperty("Skip").EnumerateArray().Select(y => y.GetString()!).ToHashSet();
        int? Expected(JsonElement x, string field) => x.GetProperty(field).ValueKind == JsonValueKind.Null ? null : x.GetProperty(field).GetInt32();
        int? Index(Observation? o) => o is null ? null : obs.IndexOf(o);
        foreach (var x in shared.GetProperty("At").EnumerateArray())
            Check($"v2.7.5 konumdaki kayıt: {x.GetProperty("Ms")} ms, sayılmayan {x.GetProperty("Skip")}", () => Index(StudyRules.RecordAt(obs, x.GetProperty("Ms").GetInt64(), Skip(x))) == Expected(x, "Index"));
        foreach (var x in shared.GetProperty("Overlap").EnumerateArray())
            Check($"v2.7.5 üst üste kayıt: {x.GetProperty("A")}–{x.GetProperty("B")} ms, sayılmayan {x.GetProperty("Skip")}", () => Index(StudyRules.OverlappingRecord(obs, x.GetProperty("A").GetInt64(), x.GetProperty("B").GetInt64(), Skip(x))) == Expected(x, "Index"));
        foreach (var x in shared.GetProperty("Time").EnumerateArray())
            Check($"v2.7.5 konum okuma: \"{x.GetProperty("Text").GetString()}\"", () =>
            {
                long? ms = null;
                try { ms = StudyRules.ParseTime(x.GetProperty("Text").GetString(), "Başlangıç"); }
                catch (FormatException e) when (e.Data["key"] as string == "msg.timeInvalid") { }
                return ms == Expected(x, "Ms");
            });
    }

    /// <summary>v2.8.0 (24 Aralık 2026): iki gözlemci, çevrim sınırı ve boş kod tarayıcıyla aynı.</summary>
    /// <summary>KIL ile KİL ayrı adımdır (K3 "Harf"); tarayıcıyla aynı satırlar.</summary>
    private static void NamesShared(JsonElement shared)
    {
        Study Read(JsonElement x, string side) => StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(x.GetProperty(side).GetString()!));
        foreach (var (list, same) in new[] { ("Ayni", true), ("Farkli", false) })
            foreach (var x in shared.GetProperty(list).EnumerateArray())
            {
                string a = x[0].GetString()!, b = x[1].GetString()!;
                Check($"Ad {(same ? "aynı" : "ayrı")}: {a} / {b}", () => StudyRules.SameName(a, b) == same && StudyRules.SameName(b, a) == same);
            }
        // KİL, Kil ile aynı ama KIL ile ayrıdır: kümedeki her adla aynı olmayan ad girmez
        var key = StudyRules.NameKeys([["Kil"], ["KIL"], ["KİL"]]);
        Check("Ad kümesi: her adla aynı olmayan ad girmez", () => key("Kil") == key("KIL") && key("KİL") != key("Kil"));
        int no = 0;
        foreach (var x in shared.GetProperty("Karsilastirma").EnumerateArray())
        {
            Study a = Read(x, "A"), b = Read(x, "B");
            var rows = StudyRules.Compare(a, b).Rows;
            var seen = Observers.Agreement(a, b).Rows;
            Check($"Ad eşleştirme örnek {++no}: önce/sonra satırları", () => rows.Count == x.GetProperty("Rows").GetArrayLength() &&
                rows.Zip(x.GetProperty("Rows").EnumerateArray()).All(p => p.First.Step == p.Second.GetProperty("Step").GetString() &&
                    Same(p.First.Before, Num(p.Second.GetProperty("Before"))) && Same(p.First.After, Num(p.Second.GetProperty("After")))));
            Check($"Ad eşleştirme örnek {no}: gözlemci satırları", () => seen.Count == x.GetProperty("Observers").GetArrayLength() &&
                seen.Zip(x.GetProperty("Observers").EnumerateArray()).All(p => p.First.Step == p.Second.GetProperty("Step").GetString() &&
                    p.First.CountA == p.Second.GetProperty("CountA").GetInt32() && p.First.CountB == p.Second.GetProperty("CountB").GetInt32()));
        }
    }

    private static void ObserversShared(JsonElement shared)
    {
        Study Read(JsonElement x, string side) => StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(x.GetProperty(side).GetString()!));
        string? Str(JsonElement x, string field) => x.GetProperty(field).GetString();
        int no = 0;
        foreach (var x in shared.GetProperty("Cases").EnumerateArray())
        {
            no++;
            var e = x.GetProperty("Expected");
            var r = Observers.Agreement(Read(x, "A"), Read(x, "B"), x.GetProperty("TolMs").GetInt64(), x.GetProperty("TolPct").GetDouble());
            Check($"v2.8.0 iki gözlemci örnek {no}: özet", () => r.SameVideo == e.GetProperty("SameVideo").GetBoolean() && r.Checked == e.GetProperty("Checked").GetInt32() &&
                Same(r.MeanBoundary, Num(e.GetProperty("MeanBoundary"))) && r.Rows.Count == e.GetProperty("Rows").GetArrayLength());
            foreach (var (row, j) in r.Rows.Zip(e.GetProperty("Rows").EnumerateArray()))
                Check($"v2.8.0 iki gözlemci örnek {no}: {row.Step}", () =>
                {
                    var d = j.GetProperty("Definition");
                    return row.Step == Str(j, "Step") && row.CountA == j.GetProperty("CountA").GetInt32() && row.CountB == j.GetProperty("CountB").GetInt32() &&
                        row.Pairs == j.GetProperty("Pairs").GetInt32() && row.Unmatched == j.GetProperty("Unmatched").GetInt32() &&
                        Same(row.MeanA, Num(j.GetProperty("MeanA"))) && Same(row.MeanB, Num(j.GetProperty("MeanB"))) && Same(row.DiffPercent, Num(j.GetProperty("DiffPercent"))) &&
                        Same(row.StartDiff, Num(j.GetProperty("StartDiff"))) && Same(row.EndDiff, Num(j.GetProperty("EndDiff"))) &&
                        Same(row.StartSigned, Num(j.GetProperty("StartSigned"))) && Same(row.EndSigned, Num(j.GetProperty("EndSigned"))) &&
                        (row.Ok ? "ok" : "check") == Str(j, "Status") && row.Reasons.SequenceEqual(j.GetProperty("Reasons").EnumerateArray().Select(y => y.GetString()!)) &&
                        row.Definition == new ObserverDefinition(Str(d, "Prev"), Str(d, "StartA"), Str(d, "StartB"), Str(d, "EndA"), Str(d, "EndB"), d.GetProperty("Same").GetBoolean());
                });
        }
        foreach (var x in shared.GetProperty("CycleMax").EnumerateArray())
            Check($"v2.8.0 düzeltmede en büyük çevrim: {x.GetProperty("Cycles")}", () =>
                StudyRules.EditableCycleMax(x.GetProperty("Cycles").EnumerateArray().Select(c => new Observation { Cycle = c.GetInt32() })) == x.GetProperty("Max").GetInt32());
        foreach (var x in shared.GetProperty("FreeCode").EnumerateArray())
            Check($"v2.8.0 boş kod: {Str(x, "Code")}", () =>
                StudyRules.FreeCode(Str(x, "Code")!, x.GetProperty("Existing").EnumerateArray().Select(c => new Study { Code = c.GetString()! })) == Str(x, "Free"));
    }

    private static void V23Shared(JsonElement v23)
    {
        string package = v23.GetProperty("Package").GetString()!;
        var e = v23.GetProperty("Expected");
        var study = StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(package));
        Check("v2.3 ortak: C# aynı paketi aynı metinle yazar (AllowanceMethod, Concurrent)", () => System.Text.Encoding.UTF8.GetString(StudyTransfer.ExportBytes(study)) == package);
        Check("v2.3 ortak: pay yöntemi okunur", () => study.Settings.AllowanceMethod == e.GetProperty("AllowanceMethod").GetString());
        var rows = StudyRules.InProcessOrder(study, Analysis.Steps(study));
        Check("v2.3 ortak: adım standartları, katkılar ve eşzamanlı işareti", () =>
            rows.Count == e.GetProperty("Steps").GetArrayLength() &&
            rows.Zip(e.GetProperty("Steps").EnumerateArray()).All(p => p.First.Step == p.Second.GetProperty("Step").GetString() &&
                Same(p.First.Standard, Num(p.Second.GetProperty("Standard"))) && Same(p.First.Contribution, Num(p.Second.GetProperty("Contribution"))) &&
                p.First.Concurrent == p.Second.GetProperty("Concurrent").GetBoolean()));
        var (total, incomplete) = StudyRules.TotalStandard(rows);
        Check("v2.3 ortak: çevrim standardı eşzamanlı işi içermez, eşzamanlı toplam ayrı", () =>
            Same(total, Num(e.GetProperty("Total"))) && incomplete == e.GetProperty("Incomplete").GetBoolean() &&
            Same(StudyRules.ConcurrentStandard(rows), Num(e.GetProperty("Concurrent"))));
        var cycles = Analysis.Cycles(study);
        Check("v2.3 ortak: çevrimlerde eşzamanlı süre", () =>
            cycles.Count == e.GetProperty("Cycles").GetArrayLength() &&
            cycles.Zip(e.GetProperty("Cycles").EnumerateArray()).All(p => p.First.Cycle == p.Second.GetProperty("Cycle").GetInt32() &&
                Same(p.First.Elapsed, p.Second.GetProperty("Elapsed").GetDouble()) && Same(p.First.Workload, p.Second.GetProperty("Workload").GetDouble()) &&
                Same(p.First.Concurrent, p.Second.GetProperty("Concurrent").GetDouble())));
        var b = Advanced.LineBalance(study);
        var eb = e.GetProperty("Balance");
        Check("v2.3 ortak: hat dengeleme eşzamanlı adımı yüke katmaz", () =>
            Same(b.Total, Num(eb.GetProperty("Total"))) && Same(b.Max, Num(eb.GetProperty("Max"))) && Same(b.Efficiency, Num(eb.GetProperty("Efficiency"))) &&
            b.MinOperators == eb.GetProperty("MinOperators").GetInt32() &&
            b.Stations.Zip(eb.GetProperty("Stations").EnumerateArray()).All(p => p.First.Station == p.Second.GetProperty("Station").GetString() &&
                Same(p.First.Load, p.Second.GetProperty("Load").GetDouble()) &&
                p.First.Steps.Select(x => x.Step).SequenceEqual(p.Second.GetProperty("Steps").EnumerateArray().Select(x => x.GetString()!))));
        Check("v2.3 ortak: otomatik dengeleme (takt 10)", () =>
            Advanced.AutoBalance(study, 10).SequenceEqual(e.GetProperty("AutoBalance").EnumerateObject().Select(p => (p.Name, p.Value.GetString()!))));
        var w = Advanced.StandardWork(study);
        var ew = e.GetProperty("StandardWork");
        Check("v2.3 ortak: standart iş (eşzamanlı adım ev sahibinin içinde, operatör süresine eklenmez)", () =>
            Same(w.Operator, ew.GetProperty("Operator").GetDouble()) && Same(w.Total, ew.GetProperty("Total").GetDouble()) &&
            w.Rows.Count == ew.GetProperty("Rows").GetArrayLength() &&
            w.Rows.Zip(ew.GetProperty("Rows").EnumerateArray()).All(p => p.First.Step == p.Second.GetProperty("Step").GetString() &&
                Same(p.First.Start, p.Second.GetProperty("Start").GetDouble()) && Same(p.First.End, p.Second.GetProperty("End").GetDouble()) &&
                p.First.Concurrent == p.Second.GetProperty("Concurrent").GetBoolean()));
        var imp = Advanced.Improvements(study);
        Check("v2.3 ortak: iyileştirme payı (eşzamanlı adımda boş)", () =>
            imp.Count == e.GetProperty("Improvements").GetArrayLength() &&
            imp.Zip(e.GetProperty("Improvements").EnumerateArray()).All(p => p.First.Step == p.Second.GetProperty("Step").GetString() &&
                Same(p.First.Share, Num(p.Second.GetProperty("Share")))));
        var legacy = e.GetProperty("Legacy");
        var old = StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(package.Replace(",\"AllowanceMethod\":\"normal\"", "")));
        var oldRows = Analysis.Steps(old);
        Check("v2.3 ortak: pay yöntemi olmayan etüt eski kuralla (÷ (1 − p)) hesaplanır", () =>
            legacy.GetProperty("AllowanceMethod").ValueKind == JsonValueKind.Null && old.Settings.Method == "shift" &&
            Same(StudyRules.TotalStandard(oldRows).Total, Num(legacy.GetProperty("Total"))) &&
            Same(StudyRules.ConcurrentStandard(oldRows), Num(legacy.GetProperty("Concurrent"))));
    }

    /// <summary>
    /// v2.5.3 (tarayıcı v1.13.4): yöntem uygunluğu denetimi, 17 Aralık 2026. Tarayıcı: Web/tests/v27.test.mjs, aynı sayılar.
    /// H5-2 en düşük tekrar eden süre, H1-1 makine süresi operatör işi değildir, H5-3 eşzamanlı adım payda bir kez, H2-3 tempo ölçeği.
    /// </summary>
    private static void YontemShared(JsonElement y, string? demoPath)
    {
        Study Read(JsonElement e) => StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(e.GetProperty("Package").GetString()!));
        var rep = y.GetProperty("Repeated");
        string repText = rep.GetProperty("Package").GetString()!;
        var lowest = StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(repText));
        var mode = StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(repText.Replace(",\"RepeatedRule\":\"lowest\"", "")));
        bool Row(Study s, JsonElement e) { var r = Analysis.Steps(s)[0]; return Same(r.Base, Num(e.GetProperty("Base"))) && r.Method == e.GetProperty("Method").GetString() && r.Sufficiency == e.GetProperty("Sufficiency").GetString(); }
        Check("v2.5.3 H5-2: 10, 10, 12, 12, 12, 13 → en düşük tekrar eden 10 sn; alanı olmayan etüt eski kuralla 12 sn", () =>
            Row(lowest, rep.GetProperty("Lowest")) && Row(mode, rep.GetProperty("Mode")) && lowest.Settings.RepeatedRule == "lowest" && mode.Settings.RepeatedRule is null &&
            Analysis.Steps(lowest)[0].Base == 10 && Analysis.Steps(mode)[0].Base == 12);
        Check("v2.5.3 H5-2: C# aynı paketi aynı metinle yazar (RepeatedRule)", () => System.Text.Encoding.UTF8.GetString(StudyTransfer.ExportBytes(lowest)) == repText);
        Check("v2.5.3 H5-2: bozuk kural yok sayılır (eski kural)", () =>
            new[] { "\"RepeatedRule\":\"mode\"", "\"RepeatedRule\":5", "\"RepeatedRule\":null" }.All(bad =>
                Analysis.Steps(StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(repText.Replace("\"RepeatedRule\":\"lowest\"", bad))))[0].Base == 12));

        var mc = y.GetProperty("Machine");
        var press = Read(mc);
        var b = Advanced.LineBalance(press);
        var eb = mc.GetProperty("Balance");
        Check("v2.5.3 H1-1: Yükle 10 + Pres 40 (makine) + Boşalt 10, takt 30 → operatör 23 sn, 1 operatör; Pres taktı aşar", () =>
            Same(b.Total, Num(eb.GetProperty("Total"))) && Same(b.MachineTotal, Num(eb.GetProperty("MachineTotal"))) &&
            b.MinOperators == eb.GetProperty("MinOperators").GetInt32() && b.MinOperators == 1 && b.OverTakt.Count == 0 &&
            b.MachineOverTakt!.SequenceEqual(eb.GetProperty("MachineOverTakt").EnumerateArray().Select(x => x.GetString()!)) &&
            b.Stations.Zip(eb.GetProperty("Stations").EnumerateArray()).All(p => Same(p.First.Load, p.Second.GetProperty("Load").GetDouble()) &&
                Same(p.First.MachineLoad, p.Second.GetProperty("MachineLoad").GetDouble()) &&
                p.First.Steps.Where(x => x.Machine).Select(x => x.Step).SequenceEqual(p.Second.GetProperty("Machine").EnumerateArray().Select(x => x.GetString()!))));
        var tc = Advanced.TaktCheck(Analysis.Steps(press), press.Takt);
        var et = mc.GetProperty("Takt");
        Check("v2.5.3 H1-1: takt uyumu operatör işiyle (gereken operatör 23 ÷ 30)", () =>
            Same(tc.Operator, Num(et.GetProperty("Operator"))) && Same(tc.Load, Num(et.GetProperty("Load"))) && Same(tc.Operators, Num(et.GetProperty("Operators"))) &&
            tc.MachineOver.SequenceEqual(et.GetProperty("MachineOver").EnumerateArray().Select(x => x.GetString()!)));
        Check("v2.5.3 H1-1: otomatik dengeleme makine süresiyle istasyon doldurmaz; standart iş operatör süresi aynı", () =>
            Advanced.AutoBalance(press, 15).SequenceEqual(mc.GetProperty("AutoBalance").EnumerateObject().Select(p => (p.Name, p.Value.GetString()!))) &&
            Same(Advanced.StandardWork(press).Operator, mc.GetProperty("StandardWorkOperator").GetDouble()));

        var pc = y.GetProperty("Pace");
        var pw = StudyRules.PaceWarnings(Read(pc));
        Check("v2.5.3 H2-3: tempo 50–150 dışı uyarı (genel, adım, kayıt); değer engellenmez", () =>
            Same(pw.General, Num(pc.GetProperty("General"))) && pw.OverMax == pc.GetProperty("OverMax").GetBoolean() && pw.Records == pc.GetProperty("Records").GetInt32() &&
            pw.Steps.Select(x => (x.Step, x.Pace)).SequenceEqual(pc.GetProperty("Steps").EnumerateArray().Select(x => (x.GetProperty("Step").GetString()!, x.GetProperty("Pace").GetDouble()))));
        Check("Karar 19 Aralık 2026: tempo %10–%300 dışı reddedilir (1000, 300,01, 9,99), 300 ve 10 kabul; 20 uyarılır", () =>
        {
            var s = new Study { Settings = new Settings { Pace = 1000 } };
            bool high = StudyRules.PaceWarnings(s) is { General: 1000, OverMax: true };
            foreach (var bad in new[] { 1000, 300.01, 9.99, 5 }) { s.Settings.Pace = bad; try { s.Settings.Validate(); return false; } catch (ArgumentException) { } }
            s.Settings.Pace = 300; s.Settings.Validate(); s.Settings.Pace = 10; s.Settings.Validate();
            if (StudyRules.CleanRating(5) is not null || StudyRules.CleanRating(10) != 10 || StudyRules.CleanRating(301) is not null) return false;
            if (StudyRules.CleanStepPace(new Dictionary<string, double> { ["A"] = 5, ["B"] = 10 }) is not { Count: 1 } sp || !sp.ContainsKey("B")) return false;
            s.Settings.Pace = 20; s.Settings.Validate();
            bool low = StudyRules.PaceWarnings(s) is { General: 20, OverMax: false };
            s.Settings.Pace = 150;
            return high && low && StudyRules.PaceWarnings(s).General is null;
        });

        if (demoPath == null) return;
        var demo = StudyTransfer.Import(demoPath);
        var (by, all, inner) = StudyRules.ClassShares(demo);
        var es = y.GetProperty("Shares");
        Check("v2.5.3 H5-3: demo sınıf payları eşzamanlı Taramayı bir kez sayar (VA 71 · SVA 23 · NVA 6)", () =>
            all == es.GetProperty("AllMs").GetInt64() && inner == es.GetProperty("ConcurrentMs").GetInt64() &&
            es.GetProperty("ByClass").EnumerateObject().All(p => by[p.Name] == p.Value.GetInt64()) &&
            StudyRules.RoundShares(new[] { by["VA"], by["SVA"], by["NVA"] }.Select(v => v * 100d / all).ToList()).SequenceEqual(new double[] { 71, 23, 6 }));
        Check("v2.5.3 H3-1: demo × (1 + p) ile gelir (11 × 1,10 × 1,15 = 13,915 sn)", () =>
            demo.Settings.Method == "normal" && Same(StudyRules.TotalStandard(Analysis.Steps(demo)).Total, 13.915));
    }

    /// <summary>v2.6 (tarayıcı v1.14): ILO pay önerisi; kişisel ihtiyaç sütunu, kalem dökümü; v2.6.1 zihinsel yük ve usandırıcılık yok (Web/tests/v28.test.mjs).</summary>
    private static void PayOnerisiShared(JsonElement y)
    {
        static Dictionary<string, double> Numbers(JsonElement e) => e.EnumerateObject().Where(p => p.Value.ValueKind == JsonValueKind.Number).ToDictionary(p => p.Name, p => p.Value.GetDouble());
        static bool Lines(IReadOnlyList<AllowanceLine> lines, JsonElement e) => lines.Count == e.GetArrayLength() && lines.Zip(e.EnumerateArray()).All(p =>
            p.First.Key == p.Second.GetProperty("Key").GetString() && p.First.Value == p.Second.GetProperty("Value").GetInt32() &&
            p.First.Index == (p.Second.TryGetProperty("Index", out var i) ? i.GetInt32() : null) &&
            (p.Second.TryGetProperty("Kg", out var kg) ? p.First.Kg is double k && Same(k, kg.GetDouble()) : p.First.Kg is null));
        var cases = y.GetProperty("Cases").EnumerateArray().ToList();
        Check($"v2.6: ILO önerisi {cases.Count} örnekte tarayıcıyla aynı (kişisel 5/7, ikinci sütun duruş, yük; zihinsel yük ve usandırıcılık yok sayılır)", () => cases.All(c =>
        {
            var s = StudyRules.SuggestAllowance(Numbers(c.GetProperty("Answers")));
            var e = c.GetProperty("Expected");
            return s.Personal == e.GetProperty("Personal").GetInt32() && s.Fatigue == e.GetProperty("Fatigue").GetInt32() && s.Total == e.GetProperty("Total").GetInt32() &&
                s.OverWeight == e.GetProperty("OverWeight").GetBoolean() && s.WeightFirstColumn == e.GetProperty("WeightFirstColumn").GetBoolean() && Lines(s.Lines, e.GetProperty("Lines"));
        }));
        Check("v2.6.1: ayakta iş ikinci sütunda %15 (7 + 4 + 4); tekrarlı depo işi %14, zihinsel yük ve usandırıcılık cevabı sayılmaz", () =>
            StudyRules.SuggestAllowance(new Dictionary<string, int> { ["Posture"] = 1 }, 0, 7).Total == 15 &&
            StudyRules.SuggestAllowance(new Dictionary<string, int> { ["Posture"] = 1, ["MentalStrain"] = 2, ["Tediousness"] = 2 }, 8).Total == 14 &&
            !StudyRules.AllowanceFactors.ContainsKey("MentalStrain") && !StudyRules.AllowanceFactors.ContainsKey("Tediousness"));
        var applied = y.GetProperty("Applied");
        string text = applied.GetProperty("Package").GetString()!;
        var study = StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(text));
        Check("v2.6: yazılan öneri paketten okunur, kalem dökümü ve standart süre aynı; C# aynı metinle yazar (AllowanceAnswers)", () =>
            study.AllowanceAnswers.Count == 4 && Lines(StudyRules.AllowanceBreakdown(study), applied.GetProperty("Breakdown")) &&
            Same(StudyRules.TotalStandard(Analysis.Steps(study)).Total, Num(applied.GetProperty("Total"))) &&
            System.Text.Encoding.UTF8.GetString(StudyTransfer.ExportBytes(study)) == text);
        Check("v2.6: kalemler elle değişirse döküm düşer ve pakete yazılmaz; alanı olmayan etüt değişmez", () =>
        {
            var changed = StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(text));
            changed.AllowanceParts["Fatigue"] = 15; changed.Settings.Allowance = 22;
            var old = StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(System.Text.RegularExpressions.Regex.Replace(text, ",\"AllowanceAnswers\":\\{[^}]*\\}", "")));
            return StudyRules.AllowanceBreakdown(changed).Count == 0 && !System.Text.Encoding.UTF8.GetString(StudyTransfer.ExportBytes(changed)).Contains("AllowanceAnswers") &&
                old.AllowanceAnswers.Count == 0 && StudyRules.AllowanceBreakdown(old).Count == 0 && Same(StudyRules.TotalStandard(Analysis.Steps(old)).Total, Num(applied.GetProperty("Total")));
        });
        if (y.TryGetProperty("Legacy", out var legacy))
            Check("v2.6.1: v1.14.0 paketi (cevaplarda zihinsel yük ve usandırıcılık) hata vermeden açılır; iki alan atılır, tolerans ve sonuç aynı", () =>
            {
                var old = StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(legacy.GetProperty("Package").GetString()!));
                return old.AllowanceAnswers.Count == 4 && !old.AllowanceAnswers.ContainsKey("MentalStrain") && !old.AllowanceAnswers.ContainsKey("Tediousness") &&
                    old.Settings.Allowance == study.Settings.Allowance && Same(StudyRules.TotalStandard(Analysis.Steps(old)).Total, Num(applied.GetProperty("Total")));
            });
        var dirty = y.GetProperty("Dirty");
        Check("v2.6: bozuk öneri cevapları atılır (tarayıcıyla aynı)", () =>
        {
            var clean = StudyRules.CleanAllowanceAnswers(Numbers(dirty.GetProperty("Input")));
            var e = dirty.GetProperty("Clean").EnumerateObject().ToList();
            return clean.Count == e.Count && clean.Zip(e).All(p => p.First.Key == p.Second.Name && Same(p.First.Value, p.Second.Value.GetDouble())) &&
                StudyRules.CleanAllowanceAnswers(new Dictionary<string, double> { ["Personal"] = 100, ["Posture"] = 1 }).Count == 0;
        });
    }

    /// <summary>v2.1 (tarayıcı v1.8): kayıt temposu, aykırı değer, histogram, hat dengeleme, standart iş, iyileştirme, kare, iş örneklemesi.</summary>
    private static void V21Shared(JsonElement root, Study study)
    {
        var e = root.GetProperty("Expected");
        Check("v2.1 ortak: kayıt temposu puanları", () =>
            study.Observations.Where(o => o.Rating != null).Select(o => (o.StartMs, o.Rating!.Value))
                .SequenceEqual(e.GetProperty("Ratings").EnumerateArray().Select(r => (r.GetProperty("StartMs").GetInt64(), r.GetProperty("Rating").GetDouble()))));
        var outs = Advanced.Outliers(study);
        var eo = e.GetProperty("Outliers").EnumerateArray().ToList();
        Check("v2.1 ortak: aykırı değerler (IQR)", () => outs.Count == eo.Count && outs.Zip(eo).All(p =>
            p.First.Step == p.Second.GetProperty("Step").GetString() && Same(p.First.Q1, p.Second.GetProperty("Q1").GetDouble()) &&
            Same(p.First.Q3, p.Second.GetProperty("Q3").GetDouble()) && Same(p.First.Low, p.Second.GetProperty("Low").GetDouble()) &&
            Same(p.First.High, p.Second.GetProperty("High").GetDouble()) &&
            p.First.Rows.Select(o => o.StartMs).SequenceEqual(p.Second.GetProperty("StartMs").EnumerateArray().Select(x => x.GetInt64()))));
        var hist = Advanced.Histogram(study, "Toplama");
        var eh = e.GetProperty("Histogram").EnumerateArray().ToList();
        Check("v2.1 ortak: histogram", () => hist.Count == eh.Count && hist.Zip(eh).All(p =>
            Same(p.First.From, p.Second.GetProperty("From").GetDouble()) && Same(p.First.To, p.Second.GetProperty("To").GetDouble()) &&
            p.First.Count == p.Second.GetProperty("Count").GetInt32()));
        var b = Advanced.LineBalance(study);
        var eb = e.GetProperty("Balance");
        Check("v2.1 ortak: hat dengeleme", () =>
            Same(b.Total, Num(eb.GetProperty("Total"))) && Same(b.Max, Num(eb.GetProperty("Max"))) && b.Bottleneck == eb.GetProperty("Bottleneck").GetString() &&
            Same(b.Efficiency, Num(eb.GetProperty("Efficiency"))) && Same(b.Loss, Num(eb.GetProperty("Loss"))) &&
            b.MinOperators == eb.GetProperty("MinOperators").GetInt32() &&
            b.Stations.Count == eb.GetProperty("Stations").GetArrayLength() &&
            b.Stations.Zip(eb.GetProperty("Stations").EnumerateArray()).All(p => p.First.Station == p.Second.GetProperty("Station").GetString() &&
                Same(p.First.Load, p.Second.GetProperty("Load").GetDouble()) &&
                p.First.Steps.Select(x => x.Step).SequenceEqual(p.Second.GetProperty("Steps").EnumerateArray().Select(x => x.GetString()!))) &&
            b.Unassigned.Select(x => x.Step).SequenceEqual(eb.GetProperty("Unassigned").EnumerateArray().Select(x => x.GetString()!)));
        Check("v2.1 ortak: otomatik dengeleme (takt 10)", () =>
            Advanced.AutoBalance(study, 10).SequenceEqual(e.GetProperty("AutoBalance").EnumerateObject().Select(p => (p.Name, p.Value.GetString()!))));
        var w = Advanced.StandardWork(study);
        var ew = e.GetProperty("StandardWork");
        Check("v2.1 ortak: standart iş tablosu", () =>
            Same(w.Operator, ew.GetProperty("Operator").GetDouble()) && Same(w.Total, ew.GetProperty("Total").GetDouble()) &&
            w.Rows.Count == ew.GetProperty("Rows").GetArrayLength() &&
            w.Rows.Zip(ew.GetProperty("Rows").EnumerateArray()).All(p => p.First.Step == p.Second.GetProperty("Step").GetString() &&
                p.First.Type == p.Second.GetProperty("Type").GetString() && Same(p.First.Start, p.Second.GetProperty("Start").GetDouble()) &&
                Same(p.First.End, p.Second.GetProperty("End").GetDouble())));
        var imp = Advanced.Improvements(study);
        Check("v2.1 ortak: iyileştirme listesi", () =>
            imp.Count == e.GetProperty("Improvements").GetArrayLength() &&
            imp.Zip(e.GetProperty("Improvements").EnumerateArray()).All(p => p.First.Step == p.Second.GetProperty("Step").GetString() &&
                p.First.Waste == p.Second.GetProperty("Waste").GetString() && p.First.Idea == p.Second.GetProperty("Idea").GetString() &&
                Same(p.First.Share, Num(p.Second.GetProperty("Share"))) && Same(p.First.Loss, Num(p.Second.GetProperty("Loss")))));
        Check("v2.2 ortak: modüller, durum ve onay", () =>
            study.Modules!.SequenceEqual(e.GetProperty("Modules").EnumerateArray().Select(x => x.GetString()!)) &&
            study.Status == e.GetProperty("Status").GetString() && study.ApprovedBy == e.GetProperty("ApprovedBy").GetString() &&
            study.ApprovedAt == e.GetProperty("ApprovedAt").GetString());
        Check("v2.2 ortak: adımları başka etütten alma (kare gelmez)", () =>
            JsonSerializer.Serialize(StudyRules.CopySteps(study), new JsonSerializerOptions { DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping })
                == e.GetProperty("CopiedSteps").GetRawText().Replace("\n", "").Replace(" ", "") ||
            StudyRules.CopySteps(study).Select(x => (x.Name, x.Classification, x.Type, x.Station, x.Waste, x.Idea, x.FrameMs))
                .SequenceEqual(e.GetProperty("CopiedSteps").EnumerateArray().Select(x => (x.GetProperty("Name").GetString()!, x.GetProperty("Classification").GetString()!,
                    x.TryGetProperty("Type", out var t) ? t.GetString() : null, x.TryGetProperty("Station", out var st) ? st.GetString() : null,
                    x.TryGetProperty("Waste", out var w) ? w.GetString() : null, x.TryGetProperty("Idea", out var i) ? i.GetString() : null, (long?)null))));
        Check("v2.2: eski etütte modül alanı yok (hepsi açık), boş liste korunur", () =>
            new Study().HasModule("Cards") && !new Study { Modules = new() }.HasModule("Cards") &&
            StudyRules.CleanModules(new[] { "Cards", "Bogus", "Balance" })!.SequenceEqual(new[] { "Balance", "Cards" }));
        Check("v2.1 ortak: adım kareleri", () => e.GetProperty("Frames").EnumerateObject().All(p =>
            Advanced.StepFrame(study, p.Name) == (p.Value.ValueKind == JsonValueKind.Null ? null : p.Value.GetInt64())));

        var sm = root.GetProperty("Sampling");
        string text = sm.GetProperty("Package").GetString()!;
        var sampling = StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(text));
        Check("v2.1 ortak: örnekleme paketi aynı metinle yazılır", () => System.Text.Encoding.UTF8.GetString(StudyTransfer.ExportBytes(sampling)) == text);
        Check("v2.1 ortak: örnekleme etüdü türü ve hedef hata", () => sampling.IsSampling && sampling.SampleError == 4 && sampling.Samples.Count == 57);
        var r = Advanced.AnalyzeSampling(sampling);
        var es = sm.GetProperty("Expected");
        Check("v2.1 ortak: örnekleme z, n, gereken gözlem", () =>
            Same(r.Z, es.GetProperty("Z").GetDouble()) && r.N == es.GetProperty("N").GetInt32() && r.Required == es.GetProperty("Required").GetInt32());
        Check("v2.1 ortak: örnekleme kategorileri (pay, aralık, gereken n)", () =>
            r.Rows.Count == es.GetProperty("Rows").GetArrayLength() &&
            r.Rows.Zip(es.GetProperty("Rows").EnumerateArray()).All(p => p.First.Category == p.Second.GetProperty("Category").GetString() &&
                p.First.Count == p.Second.GetProperty("Count").GetInt32() && Same(p.First.Share, Num(p.Second.GetProperty("Share"))) &&
                Same(p.First.Low, Num(p.Second.GetProperty("Low"))) && Same(p.First.High, Num(p.Second.GetProperty("High"))) &&
                p.First.Required == p.Second.GetProperty("Required").GetInt32()));
        Check("v2.1 ortak: örnekleme sınıf payları", () =>
            es.GetProperty("ByClass").EnumerateObject().All(p => Same(r.ByClass![p.Name], p.Value.GetDouble())));

        // v2.5: uzman incelemesi (tarayıcı karşılığı: Web/tests/v26.test.mjs, aynı sayılar)
        Check("v2.5: makine adımına genel tempo uygulanmaz, tolerans eklenmez, adım temposu geçerli; eski anahtar korunur", () =>
        {
            var m = new Study { Name = "E", Code = "K", Steps = new() { new StepDef { Name = "El" }, new StepDef { Name = "Mak", Type = "Machine" } },
                Observations = new() { R(0, 1000, "El"), R(1000, 3000, "Mak") }, Settings = new Settings { AllowanceMethod = "normal", Pace = 110, Allowance = 10 } };
            StepResult By(string n) => Analysis.Steps(m).First(x => x.Step == n);
            bool ok = Same(By("El").Standard, 1.21) && Same(By("Mak").Standard, 2) && By("Mak").Pace == 100; // 28 Aralık 2026: dinlenme payı makineye eklenmez
            m.Settings.MachineAllowance = false;
            ok &= Same(By("Mak").Standard, 2) && StudyTransfer.ImportBytes(StudyTransfer.ExportBytes(m)).Settings.MachineAllowance == false;
            m.StepPace["Mak"] = 90;
            return ok && Same(By("Mak").Normal, 1.8);
        });
        Check("v2.5: kayıp NVA payına girer, hata girmez; paket taşır, eski kapsam dışı hata sayılır", () =>
        {
            var m = new Study { Name = "E", Code = "K", Observations = new() { R(0, 6000, "A", cls: "VA"), Loss(R(6000, 8000, "B")), R(8000, 9000, "A", excluded: true) } };
            var (by, all, _) = StudyRules.ClassShares(m);
            return by["VA"] == 6000 && by["NVA"] == 2000 && all == 8000 && StudyRules.ErrorTime(m) is { Ms: 1000, AllMs: 9000 } &&
                StudyTransfer.ImportBytes(StudyTransfer.ExportBytes(m)).Observations.Select(o => o.Mark).SequenceEqual(new[] { "", "loss", "error" }) &&
                new Observation { Loss = true }.Loss is null;
        });
        Check("v2.5: ikinci videonun kayıtları ayrı dilimde; kapsam, yarım çevrim ve video ortalamaları", () =>
        {
            long c = StudyRules.ClipMs;
            var m = new Study { Name = "E", Code = "K", Video = "a.mp4", Info = new() { ["Operator"] = "Ali" },
                ExtraVideos = StudyRules.CleanExtraVideos(new[] { new ExtraVideo { Name = "x/b.mp4", Operator = " Veli ", Path = "C:/gizli/b.mp4" }, new ExtraVideo() }),
                Observations = new() { R(0, 1000, "A"), R(1000, 2000, "B"), R(2000, 3200, "A", 2), R(c, c + 2000, "A", 3), R(c + 2000, c + 4000, "B", 3) } };
            string json = System.Text.Encoding.UTF8.GetString(StudyTransfer.ExportBytes(m));
            var back = StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(json));
            return m.ExtraVideos is [{ Name: "b.mp4", Operator: "Veli", Path: null }, { Name: "video" }] &&
                Analysis.Cycles(m).Select(x => x.Elapsed).SequenceEqual(new[] { 2, 1.2, 4 }) && StudyRules.IncompleteCycles(m, Analysis.Cycles(m)).SequenceEqual(new[] { 2 }) &&
                StudyRules.MeasureScope(m) == (2, 2) && StudyRules.VideoSpread(m).Select(x => (x.Cycles, x.Mean)).SequenceEqual(new (int, double?)[] { (1, 2), (1, 4), (0, null) }) &&
                json.Contains("\"ExtraVideos\":[{\"Name\":\"b.mp4\",\"Operator\":\"Veli\"},{\"Name\":\"video\"}]") && back.ExtraVideos.Count == 2 && back.Observations[3].StartMs == c;
        });
        Check("v2.5: önerilen çevrim tablosu ve alt sınır", () =>
        {
            var m = new Study();
            bool ok = new[] { 0.05, 0.1, 0.2, 0.25, 0.5, 0.75, 1, 2, 4, 10, 15, 40, 41 }.Select(x => StudyRules.RecommendedCycles(m, x * 60).Table ?? 0)
                .SequenceEqual(new[] { 200, 200, 100, 100, 60, 40, 30, 20, 15, 10, 8, 5, 3 }) && StudyRules.RecommendedCycles(m) == (10, (int?)null) && StudyRules.RecommendedCycles(m, 900).Floor == 8;
            m.Settings.Stable = true;
            return ok && StudyRules.RecommendedCycles(m, 12).Floor == 5 && StudyRules.RecommendedCycles(m, 3600).Floor == 3;
        });
        Check("v2.5.1: listede iş örneklemesi gözlemle sayılır, hedefe kalan söylenir", () =>
        {
            var s = new Study { StudyType = "sampling" };
            bool none = Advanced.MeasureCount(s) == 0 && Advanced.SamplesLeft(s) is null;
            void Add(int n, string c) { for (int i = 0; i < n; i++) s.Samples.Add(new Sample { AtMs = s.Samples.Count * 1000, Category = c }); }
            Add(1, "A"); bool one = Advanced.MeasureCount(s) == 1 && Advanced.SamplesLeft(s) == 99;
            Add(25, "A"); Add(14, "B");
            return none && one && Advanced.MeasureCount(s) == 40 && Advanced.SamplesLeft(s) == 310;
        });
        Check("v2.5.2: ekrandaki paylar 100 eder (denge verimi/kaybı, sınıf payları)", () =>
            StudyRules.RoundShares(new[] { 68.75, 31.25 }, 1).SequenceEqual(new[] { 68.8, 31.2 }) &&
            StudyRules.RoundShares(new[] { 65, 22.5, 12.5 }).SequenceEqual(new double[] { 65, 23, 12 }) &&
            StudyRules.RoundShares(new[] { 100 / 3d, 100 / 3d, 100 / 3d }).SequenceEqual(new double[] { 34, 33, 33 }) &&
            StudyRules.RoundShares(new[] { 100d }).SequenceEqual(new[] { 100d }) && StudyRules.RoundShares(Array.Empty<double>()).Length == 0);
        Check("v2.5: tolerans önerisi ILO payları", () =>
        {
            var none = new Dictionary<string, int>();
            return StudyRules.SuggestAllowance(none, 0) is { Personal: 5, Fatigue: 4, Total: 9, OverWeight: false } && StudyRules.SuggestAllowance(new Dictionary<string, int> { ["Posture"] = 1 }, 0).Total == 11 &&
                new[] { 0, 2, 4.5, 8, 9.2, 27, 31, 40 }.Select(kg => StudyRules.SuggestAllowance(none, kg).Fatigue - 4).SequenceEqual(new[] { 0, 0, 1, 3, 4, 17, 22, 22 }) &&
                StudyRules.SuggestAllowance(none, 40).OverWeight;
        });

        // v2.4: tempo ve tolerans onayı (tarayıcı karşılığı: Web/tests/v25.test.mjs)
        static Study Plain() => new() { Name = "A", Code = "E-01", ExpectedVideoName = "a.mp4", Observations = new() { new Observation { Cycle = 1, Step = "Al", StartMs = 0, EndMs = 2000 } } };
        Check("v2.4: değer girilmemiş eski etüt beklemede, değer girilmiş ya da onaylı olan değil", () =>
        {
            Study paid = Plain(), paced = Plain(), approved = Plain(), stepPace = Plain();
            paid.Settings.Allowance = 10; paced.Settings.Pace = 95; approved.Status = "approved"; stepPace.StepPace["Al"] = 90;
            return StudyRules.StandardPending(Plain()) && !new[] { paid, paced, approved, stepPace, sampling }.Any(StudyRules.StandardPending);
        });
        Check("v2.4: onay alanı varsa o geçerli; değer girmek onay sayılmaz", () =>
        {
            Study waiting = Plain(), confirmed = Plain();
            waiting.Basis = "pending"; waiting.Settings.Allowance = 10; confirmed.Basis = "confirmed";
            return StudyRules.StandardPending(waiting) && !StudyRules.PlainAverage(waiting) && !StudyRules.StandardPending(confirmed);
        });
        Check("v2.4: onay pakette taşınır, yoksa yazılmaz, bozuksa yok sayılır", () =>
        {
            var s = Plain();
            bool none = !System.Text.Encoding.UTF8.GetString(StudyTransfer.ExportBytes(s)).Contains("\"Basis\"");
            s.Basis = "confirmed";
            string json = System.Text.Encoding.UTF8.GetString(StudyTransfer.ExportBytes(s));
            return none && StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(json)).Basis == "confirmed" &&
                StudyTransfer.ImportBytes(System.Text.Encoding.UTF8.GetBytes(json.Replace("\"confirmed\"", "\"x\""))).Basis == "";
        });
        Check("v2.4: adım kopyası bütün alanları taşır (eşzamanlı işareti düşmez)", () =>
        {
            var x = new StepDef { Name = "Al", Classification = "VA", Note = "n", Type = "Manual", Station = "1", Waste = "Motion", Idea = "i", FrameMs = 5, Concurrent = true };
            return JsonSerializer.Serialize(x.Copy()) == JsonSerializer.Serialize(x) && !ReferenceEquals(x.Copy(), x);
        });
    }
}
