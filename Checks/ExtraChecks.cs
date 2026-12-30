using System.Text.Json;
using System.Text.RegularExpressions;
using MathNet.Numerics.Distributions;

namespace VideoZamanEtudu;

/// <summary>
/// Kabul kriterlerinin kenar durumları, bozuk paket senaryoları ve yerel kayıt biçimi.
/// Herhangi bir kontrol başarısız olursa sonda istisna fırlatılır; GitHub Actions adımı kırmızıya döner.
/// </summary>
internal static class ExtraChecks
{
    private static int pass, fail;

    public static void Run(string? demoPath)
    {
        Calculations();
        Transfer();
        LocalRecord();
        if (demoPath != null) Demo(demoPath);
        Console.WriteLine($"Ek kontroller: {pass} geçti, {fail} kaldı.");
        if (fail > 0) throw new Exception($"{fail} ek kontrol başarısız.");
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

    private static bool Near(double? actual, double expected, double tolerance = 1e-6) =>
        actual is double value && Math.Abs(value - expected) <= tolerance;

    private static bool Rejects<T>(Action action) where T : Exception
    {
        try { action(); return false; }
        catch (T) { return true; }
    }

    private static Observation R(long start, long end, string step = "İş", int cycle = 1, bool excluded = false) =>
        new() { StartMs = start, EndMs = end, Step = step, Cycle = cycle, Excluded = excluded };

    private static Study S(params Observation[] rows) => new() { Name = "Etüt", Code = "K-1", Observations = rows.ToList() };

    private static void Calculations()
    {
        // PDF kart tablosu sayfaya sığar (A4 dikey ~ 793 px, 40 px kenar boşluğu; 3 kart, 4 px aralık / 2 kart, 8 px aralık)
        Check("Yazdırma kart tablosu sayfa genişliğini aşmaz", () =>
        {
            double content = 793.7 - 80;
            foreach (var (n, sp) in new[] { (3, 4.0), (2, 8.0), (1, 0.0) })
                if (PrintLayout.TotalWidth(PrintLayout.EqualColumn(content, n, sp), n, sp) > content) return false;
            return PrintLayout.TotalWidth(content / 3, 3, 4) > content; // eski hesap gerçekten taşıyordu
        });
        // A06 — iki baz süre yöntemi
        var a6 = S(R(0, 5000), R(0, 6000), R(0, 5000));
        Check("A06 ortalama 5,333", () => Near(Analysis.Steps(a6).Single().Base, 16d / 3));
        a6.Settings.RepeatedLow = true;
        Check("A06 tekrar yöntemi 5", () => Near(Analysis.Steps(a6).Single().Base, 5));
        var once = S(R(0, 5000), R(0, 6000), R(0, 7000));
        once.Settings.RepeatedLow = true;
        Check("A06 tekrarsız veri → boş baz ve ortalama önerisi", () =>
            Analysis.Steps(once).Single() is { Base: null, Standard: null } r && r.Method.Contains("Tekrar yok"));

        var rounding = S(R(0, 5049), R(0, 5050), R(0, 5149));
        rounding.Settings.RepeatedLow = true;
        Check("K06 en yakın gruba yuvarlama, baz = grubun ham ortalaması",
            () => Near(Analysis.Steps(rounding).Single().Base, (5.050 + 5.149) / 2));
        var tie = S(R(0, 8000), R(0, 8020), R(0, 6000), R(0, 6040));
        tie.Settings.RepeatedLow = true;
        Check("K06 eşitlikte düşük ortalamalı grup", () => Near(Analysis.Steps(tie).Single().Base, 6.02));

        // A07 — tempo ve tolerans
        var a7 = S(R(0, 100000));
        a7.Settings.Pace = 110;
        a7.Settings.Allowance = 15;
        Check("A07 normal 110, standart 129,4118", () =>
            Analysis.Steps(a7).Single() is var r && Near(r.Normal, 110) && Near(r.Standard, 110 / .85));
        foreach (var (name, settings) in new (string, Settings)[]
                 {
                     ("tolerans 100", new() { Allowance = 100 }), ("tolerans -1", new() { Allowance = -1 }),
                     ("güven 0", new() { Confidence = 0 }), ("güven 100", new() { Confidence = 100 }),
                     ("tempo 0", new() { Pace = 0 }), ("hedef hata 0", new() { TargetError = 0 }),
                     ("grup 0 ms", new() { GroupMs = 0 }), ("tempo NaN", new() { Pace = double.NaN }),
                     ("tempo 9,99", new() { Pace = 9.99 }), ("tempo 300,01", new() { Pace = 300.01 })
                 })
            Check("K07 ayar reddi: " + name, () => Rejects<ArgumentException>(settings.Validate));
        Check("K07 tolerans 99,9 kabul", () => { new Settings { Allowance = 99.9 }.Validate(); return true; });
        Check("Karar 19 Aralık 2026: pay %40 üstü uyarılır (40 değil, 41 ve 99 evet), hesap değişmez", () =>
            !StudyRules.AllowanceHigh(new Settings { Allowance = 40 }) && StudyRules.AllowanceHigh(new Settings { Allowance = 41 }) &&
            StudyRules.AllowanceHigh(new Settings { Allowance = 99 }) && Near(new Settings { Allowance = 51, AllowanceMethod = "normal" }.WithAllowance(10), 15.1));

        // A08 — yeterlilik
        Check("A08 tek gözlem hesaplanamaz", () =>
            Analysis.Steps(S(R(0, 5000))).Single() is { Sufficiency: "Hesaplanamıyor", CriticalT: null, ErrorPercent: null });
        var a8 = S(R(0, 10000), R(0, 10500), R(0, 9800), R(0, 10200), R(0, 9900));
        double[] v = { 10, 10.5, 9.8, 10.2, 9.9 };
        double mean = v.Average(), sd = Math.Sqrt(v.Sum(x => (x - mean) * (x - mean)) / 4);
        var a8r = Analysis.Steps(a8).Single();
        Check("A08 bağıl hata = t·s/(√n·ort)·100", () =>
            Near(a8r.ErrorPercent, StudentT.InvCDF(0, 1, 4, .975) * sd / (Math.Sqrt(5) * mean) * 100, 1e-9));
        Check("A08 hata hedefe eşitse yeterli", () =>
        {
            a8.Settings.TargetError = a8r.ErrorPercent!.Value;
            return Analysis.Steps(a8).Single().Sufficiency == "Yeterli";
        });
        a8.Settings.Confidence = 90;
        a8.Settings.TargetError = 5;
        Check("A08 t değeri güven ayarını kullanır", () =>
            Near(Analysis.Steps(a8).Single().CriticalT, StudentT.InvCDF(0, 1, 4, .95), 1e-9));
        Check("K05 çift n medyanı", () =>
            Near(Analysis.Steps(S(R(0, 1000), R(0, 2000), R(0, 3000), R(0, 4000))).Single().Median, 2.5));

        // A03 — sınıf ve kapsam dışı
        var a3 = S(R(0, 4000), R(4000, 9000, excluded: true));
        var before = Analysis.Steps(a3).Single();
        a3.Observations[0].Classification = "NVA";
        var after = Analysis.Steps(a3).Single();
        Check("A03 sınıf değişikliği analizi değiştirmez", () => before.Mean == after.Mean && before.Count == after.Count);
        Check("A03 kapsam dışı istatistiğe ve çevrime girmez", () =>
            after is { Count: 1, Excluded: 1 } && Near(Analysis.Cycles(a3).Single().Elapsed, 4));

        // A09 / K08 — paralel ve seyrek iş
        var gap = Analysis.Cycles(S(R(0, 10000), R(5000, 15000), R(20000, 22000))).Single();
        Check("K08 ölçülmemiş boşluk geçen süreye eklenmez", () => Near(gap.Elapsed, 17) && Near(gap.Workload, 22));
        var nested = Analysis.Cycles(S(R(0, 10000), R(2000, 3000))).Single();
        Check("K08 iç içe aralık bir kez sayılır", () => Near(nested.Elapsed, 10) && Near(nested.Workload, 11));
        var rare = S(R(0, 6000));
        rare.Frequency["İş"] = 3;
        // 23 Aralık 2026: çevrimde üç kez yapılan adım standart süreye bir kez giriyordu (7 sn yerine 3 sn)
        var tekrarli = new Study();
        for (int c = 1, at = 0; c <= 3; c++)
        {
            tekrarli.Observations.Add(new Observation { Step = "Koli al", Cycle = c, StartMs = at, EndMs = at += 1000 });
            for (int k = 0; k < 3; k++) tekrarli.Observations.Add(new Observation { Step = "Etiketle", Cycle = c, StartMs = at, EndMs = at += 2000 });
        }
        Check("çevrimde 3 kez yapılan adım üç kez girer (1 + 3×2 = 7 sn)", () => Near(Analysis.Steps(tekrarli).Sum(r => r.Contribution!.Value), 7));
        // 27 Aralık 2026 (saha-olcum-01): süresi güvenilmez kayıt ortalamadan çıkar, çevrimde kaç kez sayısını düşürmez.
        // Aynı sayılar tarayıcıda: Web/tests/v30.test.mjs.
        var disarida = new Study();
        for (int c = 1, at = 0; c <= 3; c++)
        {
            for (int k = 0; k < 3; k++) disarida.Observations.Add(new Observation { Step = "Etiketle", Cycle = c, StartMs = at, EndMs = at += 2000, Excluded = k == 1, Unreliable = true });
            disarida.Observations.Add(new Observation { Step = "Kapat", Cycle = c, StartMs = at, EndMs = at += 4000 });
        }
        Check("süresi güvenilmez kayıt çevrimde kaç kez sayısını düşürmez (3×2 + 4 = 10 sn)", () =>
        {
            var etiketle = Analysis.Steps(disarida).Single(r => r.Step == "Etiketle");
            return etiketle.Count == 6 && Near(etiketle.Mean, 2) && Near(etiketle.Times, 3) && Near(etiketle.Contribution, 6) &&
                Near(Analysis.Steps(disarida).Sum(r => r.Contribution!.Value), 10);
        });
        var aykiri = new Study();
        for (int c = 1, at = 0; c <= 10; c++)
        {
            aykiri.Observations.Add(new Observation { Step = "Vida", Cycle = c, StartMs = at, EndMs = at += c == 4 ? 30000 : 3000, Excluded = c == 4, Unreliable = true });
            aykiri.Observations.Add(new Observation { Step = "Vida", Cycle = c, StartMs = at, EndMs = at += 3000 });
            aykiri.Observations.Add(new Observation { Step = "Kapak", Cycle = c, StartMs = at, EndMs = at += 5000 });
        }
        Check("aykırı tek kayıt dışarıda: ortalama 3 sn, çevrimde 2 kez (2×3 + 5 = 11 sn)", () =>
        {
            var vida = Analysis.Steps(aykiri).Single(r => r.Step == "Vida");
            return vida.Count == 19 && Near(vida.Mean, 3) && Near(vida.Times, 2) && Near(Analysis.Steps(aykiri).Sum(r => r.Contribution!.Value), 11);
        });
        // İkinci tur: kayıp (araya giren bekleme) ne sayıya ne ortalamaya girer. Beklenenler elle hesaplandı; Web/tests/v30.test.mjs'teki ELLE ile aynı.
        void Elle(string ad, double beklenen, int cevrim, Func<int, (string Adim, int Ms, string Isaret)[]> adimlar, Action<Study>? ayar = null, string belirsiz = "")
        {
            var e = new Study();
            for (int c = 1, at = 0; c <= cevrim; c++)
                foreach (var (adim, ms, isaret) in adimlar(c))
                    e.Observations.Add(new Observation { Step = adim, Cycle = c, StartMs = at, EndMs = at += ms, Mark = isaret });
            ayar?.Invoke(e);
            Check("elle hesap · " + ad, () => Near(Analysis.Steps(e).Sum(r => r.Contribution!.Value), beklenen) &&
                string.Join(",", Analysis.Steps(e).Where(r => r.UnsureCycles is { Count: > 0 }).Select(r => r.Step)) == belirsiz);
        }
        Elle("bekleme: 1×5 + 1×3 = 8", 8, 4, c => c == 4 ? new[] { ("Diz", 5000, ""), ("Diz", 20000, "loss"), ("Koy", 3000, "") } : new[] { ("Diz", 5000, ""), ("Koy", 3000, "") });
        Elle("aynı çevrimde iki bekleme: 1×4 + 1×1 = 5", 5, 5, c => c == 2 ? new[] { ("Al", 4000, ""), ("Al", 9000, "loss"), ("Al", 7000, "loss"), ("Bırak", 1000, "") } : new[] { ("Al", 4000, ""), ("Bırak", 1000, "") });
        Elle("süresi güvenilmez: 2×5 + 1×3 = 13", 13, 8, c => new[] { ("Vidala", c == 6 ? 500 : 5000, c == 6 ? "unreliable" : ""), ("Vidala", 5000, ""), ("Kapat", 3000, "") });
        Elle("hata ve bekleme birlikte: 3×2 + 1×4 = 10", 10, 5, c =>
        {
            var l = new List<(string, int, string)> { ("Etiket", 2000, ""), ("Etiket", c == 2 ? 9000 : 2000, c == 2 ? "unreliable" : ""), ("Etiket", 2000, "") };
            if (c == 3) l.Add(("Etiket", 30000, "loss"));
            l.Add(("Kapat", 4000, "")); return l.ToArray();
        });
        Elle("bir çevrimde yalnız bekleme: 2×1 + 1×4 = 6", 6, 3, c => c == 3 ? new[] { ("Tara", 8000, "loss"), ("Koy", 4000, "") } : new[] { ("Tara", 1000, ""), ("Tara", 1000, ""), ("Koy", 4000, "") });
        Elle("her 2 çevrimde bir: 1×3 + 1×4÷2 = 5", 5, 4, c => c % 2 == 1 ? new[] { ("Al", 3000, "") } : c == 2 ? new[] { ("Al", 3000, ""), ("Kontrol", 4000, ""), ("Kontrol", 10000, "loss") } : new[] { ("Al", 3000, ""), ("Kontrol", 4000, "") }, e => e.Frequency["Kontrol"] = 2);
        Elle("tempo %120, pay %10: (2×2 + 1×5) × 1,2 × 1,1 = 11,88", 11.88, 5, c =>
        {
            var l = new List<(string, int, string)> { ("Etiket", c == 1 ? 6000 : 2000, c == 1 ? "unreliable" : ""), ("Etiket", 2000, "") };
            if (c == 4) l.Add(("Etiket", 15000, "loss"));
            l.Add(("Kapat", 5000, "")); return l.ToArray();
        }, e => { e.Settings.Pace = 120; e.Settings.Allowance = 10; e.Settings.AllowanceMethod = "normal"; });
        // Tekrar yalnız adımın en az bir geçerli kaydı olan çevrimlerden sayılır; sonuncusu bilinen sınır, eski sürümle aynı (docs/PROJE.md, C19).
        Elle("yarım çevrimde tek kayıt hata: 2×1 + 1×4 = 6", 6, 5, c => c == 5 ? new[] { ("Tara", 1000, "unreliable") } : new[] { ("Tara", 1000, ""), ("Tara", 1000, ""), ("Koy", 4000, "") });
        Elle("değişken tekrar 2, 2, 5, sonuncuda bir hata: 3×1 + 1×4 = 7", 7, 3, c => Enumerable.Range(0, c == 3 ? 5 : 2).Select(k => ("Tara", 1000, c == 3 && k == 0 ? "unreliable" : "")).Append(("Koy", 4000, "")).ToArray());
        Elle("bilinen sınır, uzamış adım kayıp işaretli: 1,9×3 + 1×5 = 10,7", 10.7, 10, c => new[] { ("Vida", c == 4 ? 30000 : 3000, c == 4 ? "loss" : ""), ("Vida", 3000, ""), ("Kapak", 5000, "") });
        // Bütün kayıtları hatalı çevrim: iş bittiyse sayılır; bilinmiyorsa eski değer ve not (UnsureCycles).
        (string, int, string)[] Tekrar(int n, int ms, Func<int, bool> hata) => Enumerable.Range(0, n).Select(k => ("T", ms, hata(k) ? "unreliable" : "")).Append(("K", 4000, "")).ToArray();
        Elle("iki çevrimden biri tümüyle hatalı, tekrar aynı: 3×2 + 1×4 = 10", 10, 2, c => { var m = c == 2 ? "unreliable" : ""; return new[] { ("Etiket", 2000, m), ("Etiket", 2000, m), ("Etiket", 2000, m), ("Kapat", 4000, m) }; });
        Elle("ilk çevrim tümüyle hatalı, tekrar 1 ve 3: 2×1 + 1×4 = 6", 6, 3, c => Tekrar(c == 1 ? 1 : c == 2 ? 3 : 0, 1000, k => c == 1 || k == 2));
        Elle("ortada tümüyle hatalı çevrim, tekrar 2, 1, 3, 2: 2×1 + 1×4 = 6", 6, 4, c => Tekrar(new[] { 2, 1, 3, 2 }[c - 1], 1000, k => c == 2));
        Elle("ortadaki çevrimde K yok, çoğunda var: 2×1 + 1×4 = 6", 6, 4, c => c == 2 ? new[] { ("T", 1000, "unreliable") } : Tekrar(2, 1000, k => false));
        Elle("belirsiz, tekrar 3, 2, 1 (son çevrim hatalı): eski değer 2×1 + 1×4 = 6", 6, 3, c => Tekrar(4 - c, 1000, k => c == 3 || (c == 1 && k == 0)), null, "T");
        Elle("belirsiz, tekrar 3, 4, 1 (son çevrim hatalı): 8÷3×3 + 1×4 = 12", 12, 3, c => Tekrar(new[] { 3, 4, 1 }[c - 1], 3000, k => k == 0), null, "T");
        Elle("belirsiz, 2. çevrimde hata ve kayıp birlikte, tekrar 3, 1, 2, 1: 1,75×4 + 1×4 = 11", 11, 4, c => c == 2 ? new[] { ("T", 4000, "unreliable"), ("T", 9000, "loss"), ("K", 4000, "") } : Tekrar(c == 1 ? 3 : c == 3 ? 2 : 1, 4000, k => c == 1 && k == 0), null, "T");
        Elle("belirsiz, tek geçerli çevrimde 5 kayıt, ikincide 1 hata: 5×2 = 10", 10, 2, c => c == 1 ? Enumerable.Repeat(("İş", 2000, ""), 5).ToArray() : new[] { ("İş", 2000, "unreliable") }, null, "İş");
        // Yarış (27 Aralık 2026): "ölçüm hatası" yayımlanmış anlamını korur, yanlış basılan kayıt hiç sayılmaz (Web/tests/v30.test.mjs ile aynı).
        Elle("yanlış basılan kayıt sayılmaz: 2×2 + 1×4 = 8", 8, 3, c => c == 2 ? new[] { ("Etiket", 2000, ""), ("Etiket", 2000, ""), ("Etiket", 300, "error"), ("Kapat", 4000, "") } : new[] { ("Etiket", 2000, ""), ("Etiket", 2000, ""), ("Kapat", 4000, "") });
        var kesinDegil = new Study();
        for (int c = 1, at = 0; c <= 3; c++)
        {
            for (int k = 0; k < 4 - c; k++) kesinDegil.Observations.Add(new Observation { Step = "Etiket", Cycle = c, StartMs = at, EndMs = at += 1000, Mark = c == 3 ? "unreliable" : "" });
            kesinDegil.Observations.Add(new Observation { Step = "Kapat", Cycle = c, StartMs = at, EndMs = at += 4000 });
        }
        Check("tekrar notu hangi çevrim olduğunu söyler", () => string.Concat(Analysis.Steps(kesinDegil).Select(r => r.UnsureText("çevrim"))) == "Etiket (çevrim 3)");
        Check("güvenilmez işareti pakette gidip gelir; işaretsiz Excluded ölçüm hatası kalır", () =>
        {
            var m = new Study { Name = "E", Code = "K", Observations = new() { R(0, 1000), R(1000, 2000), R(2000, 3000), R(3000, 4000) } };
            m.Observations[0].Mark = "unreliable"; m.Observations[1].Excluded = true; m.Observations[2].Mark = "loss";
            return StudyTransfer.ImportBytes(StudyTransfer.ExportBytes(m)).Observations.Select(o => o.Mark).SequenceEqual(new[] { "unreliable", "error", "loss", "" }) &&
                new Observation { Unreliable = true }.Unreliable is null;
        });
        // Toplu çıkarma (rövanş, 27 Aralık 2026): beklenen işaret ve tekrar işin kurgusundan; aynı etütler Web/tests/v30.test.mjs'te.
        void Dugme(string ad, int cevrim, Func<int, (string Adim, int Ms)[]> adimlar, string isaretler, double? tekrar)
        {
            var e = new Study();
            for (int c = 1, at = 0; c <= cevrim; c++) foreach (var (adim, ms) in adimlar(c)) e.Observations.Add(new Observation { Step = adim, Cycle = c, StartMs = at, EndMs = at += ms });
            var marks = Advanced.OutlierMarks(e);
            foreach (var x in marks) x.Row.Mark = x.Mark;
            Check("toplu çıkarma · " + ad, () => string.Join(", ", marks.Select(x => $"{(x.Long ? "uzun" : "kısa")} {x.Row.Cycle}: {x.Mark}")) == isaretler &&
                (tekrar is null || Near(Analysis.Steps(e).First().Times, tekrar.Value)));
        }
        int Et(int c, int k) => 2000 + (c * 3 + k) % 5 * 20;
        Dugme("uzun güvenilmez, yanlış basılan kısa sayılmaz", 10, c => c == 5 ? new[] { ("Etiket", Et(c, 0)), ("Etiket", Et(c, 1)), ("Etiket", 300), ("Kapat", 4000) } : new[] { ("Etiket", c == 3 ? 9000 : Et(c, 0)), ("Etiket", Et(c, 1)), ("Kapat", 4000) }, "uzun 3: unreliable, kısa 5: error", 2);
        Dugme("çevrimi tamamlayan kısa kayıtta iş yapılmıştır", 10, c => new[] { ("Etiket", c == 4 ? 500 : Et(c, 0)), ("Etiket", Et(c, 1)), ("Kapat", 4000) }, "kısa 4: unreliable", 2);
        Dugme("bir fazla varsa en kısası yanlış basma", 10, c => c == 4 ? new[] { ("Etiket", 1200), ("Etiket", Et(c, 1)), ("Etiket", 250), ("Kapat", 4000) } : new[] { ("Etiket", Et(c, 0)), ("Etiket", Et(c, 1)), ("Kapat", 4000) }, "kısa 4: unreliable, kısa 4: error", 2);
        Dugme("yarıda kesilen son çevrim tekrara girmez", 10, c => c == 10 ? new[] { ("Etiket", Et(c, 0)), ("Etiket", 300) } : new[] { ("Etiket", Et(c, 0)), ("Etiket", Et(c, 1)), ("Etiket", Et(c, 2)), ("Kapat", 4000) }, "kısa 10: error", 3);
        Dugme("düzensiz tekrar: 1,8 sn iş, 0,4 sn yanlış basma", 9, c => Enumerable.Range(0, 1 + c % 3).Select(k => ("Taşı", 6000 + (c * 3 + k) % 5 * 60)).Concat(c == 2 ? new[] { ("Taşı", 1800) } : c == 7 ? new[] { ("Taşı", 400) } : Array.Empty<(string, int)>()).Append(("Kapat", 4000)).ToArray(), "kısa 2: unreliable, kısa 7: error", null);
        // Sürekli kontrolün bulduğu üç hata (27 Aralık 2026); beklenenler elle, aynıları Web/tests/v32.test.mjs'te.
        Study Cekim(params (string Adim, int Sn)[][] cevrimler)
        {
            var e = new Study { Name = "E", Code = "E-1" };
            long at = 0;
            for (int c = 0; c < cevrimler.Length; c++) foreach (var (adim, sn) in cevrimler[c]) e.Observations.Add(new Observation { Step = adim, Cycle = c + 1, StartMs = at, EndMs = at += sn * 1000L });
            return e;
        }
        var tam = new[] { ("Al", 1), ("Etiketle", 2), ("Etiketle", 2), ("Etiketle", 2), ("Kapat", 3) }; // 1 + 3×2 + 3 = 10 sn
        var kesik = new[] { ("Al", 1), ("Etiketle", 2) };
        double? Toplam(Study e) => StudyRules.TotalStandard(Analysis.Steps(e)).Total;
        Check("yarıda kesilen son çevrim standart süreyi kısaltmaz", () => Near(Toplam(Cekim(tam, tam, kesik)), 10) && Near(Toplam(Cekim(tam, kesik)), 10));
        Check("tam olan son çevrim sayılmaya devam eder", () => Near(Toplam(Cekim(tam, tam, new[] { ("Al", 1), ("Etiketle", 2), ("Kapat", 3) })), 1 + 2 * 7 / 3d + 3));
        StepResult Oran(int n, double yuzde) => new("A", n, 0, 100, 100, 100, 100, yuzde, null, null, "Yetersiz", 100, 100, 100, 1, 100, "Ortalama", Array.Empty<DurationGroup>());
        Check("gereken gözlem hedefi tutan en küçük sayı: 6, 64, 6", () => StudyRules.RequiredObservations(Oran(2, 4.172), new Settings()) == 6 &&
            StudyRules.RequiredObservations(Oran(10, 20), new Settings()) == 64 && StudyRules.RequiredObservations(Oran(5, 0.1), new Settings()) == 6);
        Check("eski etüdün sonucu değiştiyse önceki ve şimdiki toplam; fark yoksa yok", () =>
        {
            var e = Cekim(tam, tam, kesik);
            e.Updated = new DateTime(2026, 12, 26, 10, 0, 0);
            if (StudyRules.ResultChange(e) is not var (before, after, rule, why, parts) || !Near(before, 1 + 14 / 3d + 3) || !Near(after, 10) || rule != 1 || !why.SequenceEqual(new[] { 1 }) || !Near(parts.Sum(), 1.333)) return false;
            e.Updated = new DateTime(2026, 12, 20, 10, 0, 0);
            if (StudyRules.ResultChange(e) is not var (once, _, _, _, _) || !Near(once, 6)) return false;
            var eski = StudyTransfer.ImportBytes(StudyTransfer.ExportBytes(e));
            e.Rule = StudyRules.CurrentRule;
            var yeni = StudyTransfer.ImportBytes(StudyTransfer.ExportBytes(e));
            return StudyRules.ResultChange(e) is null && StudyRules.ResultChange(eski) is var (bilinmeyen, simdi, _, _, _) && bilinmeyen is null && Near(simdi, 10) && StudyRules.ResultChange(yeni) is null && StudyRules.ResultChange(Cekim(tam, tam)) is null &&
                StudyTransfer.ExportBytes(e, withRule: false).SequenceEqual(StudyTransfer.ExportBytes(eski));
        });
        Check("tek çevrimde de kayıt sayısı kadar yapılmıştır: 3 × 2 = 6", () => Near(Analysis.Steps(S(R(0, 2000), R(2000, 4000), R(4000, 6000))).Single().Contribution, 6));
        // Saha kararları (28 Aralık 2026): sayılar elle, aynıları Web/tests/v33.test.mjs'te.
        Study Saha(int cevrim, (string Adim, int Sn)[] isler, string adim, string? tur, double tempo = 110, double pay = 10)
        {
            var e = Cekim(Enumerable.Repeat(isler, cevrim).ToArray());
            e.Steps = isler.Select(x => x.Adim).Distinct().Select(x => new StepDef { Name = x, Type = x == adim ? tur : null }).ToList();
            e.Settings = new Settings { Pace = tempo, Allowance = pay, AllowanceMethod = "normal" };
            e.Basis = "confirmed"; e.Updated = new DateTime(2026, 12, 26, 10, 0, 0);
            return e;
        }
        Study Paket(Study e) => StudyTransfer.ImportBytes(StudyTransfer.ExportBytes(e));
        bool Degisti(Study e, double once, double simdi, params int[] neden) => new[] { e, Paket(e) }.All(x =>
            StudyRules.ResultChange(x) is var (b, a, _, w, p) && Math.Abs(p.Sum() - (simdi - once)) < 0.0005 && p.Count == w.Count && Near(b, once) && Near(a, simdi) && w.SequenceEqual(neden));
        Study Koli() => Saha(1, new[] { ("Koli al", 4), ("Etiketle", 2), ("Etiketle", 2), ("Etiketle", 2) }, "", null, 100, 0);
        Study Bekle() => Saha(2, new[] { ("Topla", 30), ("Bekle", 10) }, "Bekle", "Wait");
        Study Pres() => Saha(2, new[] { ("Yükle", 10), ("Pres", 40), ("Boşalt", 10) }, "Pres", "Machine");
        Study Seyrek()
        {
            var e = Cekim(new[] { ("Topla", 10) }, new[] { ("Topla", 10), ("Bekle", 18) }, new[] { ("Topla", 10) }, new[] { ("Topla", 10) });
            e.Basis = "confirmed"; e.Updated = new DateTime(2026, 12, 26, 10, 0, 0);
            return e;
        }
        Check("saha: 4 çevrimin 1'inde görülen 18 sn: 10 + 18 ÷ 4 = 14,5; sıklık elle 1 yazılınca 28", () =>
        {
            var e = Seyrek();
            var r = Analysis.Steps(e).Single(x => x.Step == "Bekle");
            if (!Near(Toplam(e), 14.5) || r.Seen != 1 || r.OutOf != 4 || r.SeenAs != "split" || !Near(r.Every, 4)) return false;
            e.Frequency["Bekle"] = 1;
            return Near(Toplam(e), 28) && Near(Toplam(Paket(e)), 28);
        });
        Check("saha: güvenilmez kayıt görülmüş sayılır (5 çevrimin 2'si), ölçüm hatası ve kayıp oranı bozmaz (4 çevrimin 1'i)", () => new[] { ("unreliable", 10 + 18 * 2 / 5d), ("error", 14.5), ("loss", 14.5) }.All(x =>
        {
            var e = Seyrek();
            e.Observations.Add(new Observation { Step = "Topla", Cycle = 5, StartMs = 1000000, EndMs = 1010000 });
            e.Observations.Add(new Observation { Step = "Bekle", Cycle = 3, StartMs = 900000, EndMs = 905000, Mark = x.Item1 });
            return Near(Toplam(e), x.Item2);
        }));
        Check("onaylı eski etüt: sayısı değiştiyse yeniden onay, önceki sayı kalır; değişmediyse aynen", () =>
        {
            Study Onayli(Study e) { e.Status = "approved"; e.ApprovedBy = "M. Yıldız"; e.ApprovedAt = "2026-12-24"; return e; }
            foreach (var e in new[] { StudyRules.ReviewApproval(Onayli(Pres())), Paket(Onayli(Pres())) })
            {
                if (e is not { Status: "reapprove", ApprovedBy: "", PriorApproval: { By: "M. Yıldız", At: "2026-12-24", Total: 68.2 } }) return false;
                e.Rule = StudyRules.CurrentRule; e.Settings.Pace = 100; // etüt değişince de kalır
                if (Paket(e) is not { Status: "reapprove", PriorApproval.Total: 68.2 }) return false;
            }
            var ayni = Saha(2, new[] { ("Topla", 10) }, "", null);
            return StudyRules.ReviewApproval(Onayli(ayni)) is { Status: "approved", ApprovedBy: "M. Yıldız", PriorApproval: null } && Paket(ayni).Status == "approved";
        });
        Check("denetim: unutulan kayıt ve yarım son çevrim ya da ayrı: hep 26; 4 çevrimde de", () =>
        {
            var t = new[] { ("Al", 10), ("Etiketle", 2), ("Etiketle", 2), ("Etiketle", 2), ("Paketle", 10) };
            var u = t[..4]; var y = t[..2];
            return Near(Toplam(Cekim(t, t, t, u, t, t, t, y)), 26) && Near(Toplam(Cekim(t, t, t, t, t, t, t, y)), 26) && Near(Toplam(Cekim(t, t, t, u, t, t, t, t)), 26) && Near(Toplam(Cekim(t, u, t, y)), 26);
        });
        Check("denetim: iki çevrimden sıklık anlaşılamaz, ara iş hangi çevrimde olursa olsun 33", () =>
        {
            var tam = new[] { ("Al", 10), ("Kontrol", 18), ("Kapat", 5) }; var ara = new[] { ("Al", 10), ("Kapat", 5) };
            return Near(Toplam(Cekim(tam, ara)), 33) && Near(Toplam(Cekim(ara, tam)), 33) && Analysis.Steps(Cekim(ara, tam)).Single(x => x.Step == "Kontrol").SeenAs == "two";
        });
        Check("saha: çoğunluk sınırı ve elle yazılan sıklık: assumed, split, one, manual", () =>
        {
            var var_ = new[] { ("Al", 10), ("Paketle", 10), ("Koy", 5) }; var yok = new[] { ("Al", 10), ("Koy", 5) };
            Study On(int eksik) => Cekim(Enumerable.Range(0, 10).Select(i => i < eksik ? yok : var_).ToArray());
            StepResult P(Study e) => Analysis.Steps(e).Single(x => x.Step == "Paketle");
            var bir = On(6); bir.Frequency["Paketle"] = 1; var elle = On(6); elle.Frequency["Paketle"] = 50; var bilerek = On(1); bilerek.Frequency["Paketle"] = 1;
            return Near(Toplam(On(1)), 25) && P(On(1)).SeenAs == "assumed" && Near(Toplam(On(4)), 25) && Near(Toplam(On(5)), 20) && P(On(5)).SeenAs == "split" &&
                Near(Toplam(bir), 25) && P(bir).SeenAs == "one" && Near(Toplam(elle), 15.2) && P(elle).SeenAs == "manual" && P(bilerek).SeenAs == "";
        });
        Check("pay girilmedi: boş ile bilerek 0 ayrılır; eski etütte onay belirler; paket taşır", () =>
        {
            Study E(string basis, bool? entered, double pay = 0) => new() { Name = "E", Code = "K", Basis = basis, Settings = new Settings { Allowance = pay, AllowanceEntered = entered } };
            return StudyRules.AllowanceMissing(E("pending", null)) && StudyRules.AllowanceMissing(E("", null)) && !StudyRules.AllowanceMissing(E("confirmed", null)) &&
                StudyRules.AllowanceMissing(E("confirmed", false)) && !StudyRules.AllowanceMissing(E("pending", true)) && !StudyRules.AllowanceMissing(E("pending", false, 12)) &&
                StudyRules.AllowanceMissing(Paket(E("confirmed", false))) && !StudyRules.AllowanceMissing(Paket(E("pending", true))) && Paket(E("", true, 12)).Settings.AllowanceEntered is null;
        });
        Check("kişisel ihtiyaç oranını kullanıcı yazar: %7 tek sütun; eski etüdün ikinci sütunu okunur", () =>
        {
            Study E(double fatigue) => new() { Name = "E", Code = "K", Settings = new Settings { Allowance = 7 + fatigue }, AllowanceParts = new() { ["Personal"] = 7, ["Fatigue"] = fatigue }, AllowanceAnswers = new() { ["Personal"] = 7, ["Posture"] = 1 } };
            return StudyRules.AllowanceBreakdown(E(8)).Sum(x => x.Value) == 15 && StudyRules.AllowanceBreakdown(E(6)).Sum(x => x.Value) == 13 && StudyRules.AllowanceBreakdown(E(7)).Count == 0 &&
                StudyRules.SuggestAllowance(new Dictionary<string, double> { ["Personal"] = 5.5 }, false).Total == 9.5;
        });
        Check("iki çevrimde ve yalnız yarım çevrimde görülen işte satır hep çıkar; hesap değişmez", () =>
        {
            var i = ("İş", 10); var k = ("Kontrol", 20); var kapat = ("Kapat", 5);
            StepResult R(Study e) => Analysis.Steps(e).Single(x => x.Step == "Kontrol");
            foreach (var kur in new Func<Study>[] { () => Cekim(new[] { i, k }, new[] { i }), () => Cekim(new[] { i }, new[] { i, k }), () => Cekim(new[] { k, i }, new[] { i }), () => Cekim(new[] { i }, new[] { k, i }) })
            {
                var e = kur();
                if (!Near(Toplam(e), 30) || R(e) is not { SeenAs: "two", Seen: 1, OutOf: 2 }) return false;
                e.Frequency["Kontrol"] = 1; if (!Near(Toplam(e), 30) || R(e).SeenAs != "one") return false;
                e.Frequency["Kontrol"] = 5; if (!Near(Toplam(e), 14) || R(e).SeenAs != "manual") return false;
            }
            var son = Cekim(new[] { i, kapat }, new[] { i, kapat }, new[] { i, kapat }, new[] { i, k });
            if (!Near(Toplam(son), 35) || R(son).SeenAs != "cut") return false;
            son.Frequency["Kontrol"] = 4;
            return Near(Toplam(son), 20) && R(son).SeenAs == "manual";
        });
        Check("iki çevrimde bir yapılan iş: 4-30 çevrim, iki başlangıç, çevrimin sonunda ya da başında; son çevrim yarım sayılmaz", () =>
            new[] { true, false }.All(sonda => Enumerable.Range(4, 27).All(n => new[] { 0, 1 }.All(faz =>
            {
                var e = Cekim(Enumerable.Range(0, n).Select(i => i % 2 != faz ? new[] { ("İş", 10) } : sonda ? new[] { ("İş", 10), ("Kontrol", 20) } : new[] { ("Kontrol", 20), ("İş", 10) }).ToArray());
                int kac = (n + 1 - faz) / 2;
                return Near(Toplam(e), 10 + 20d * kac / n) && Analysis.Steps(e).Single(x => x.Step == "Kontrol") is { SeenAs: "split" } r && r.Seen == kac && r.OutOf == n && StudyRules.CutCycles(e).Count == 0;
            }))));
        Check("iki çevrimde bir yapılan iş: sıra her videoda ayrı; düzensiz eksik kayıt, tek kanıt ve yarım kalan çekimler sayılmaz (web ile aynı liste)", () =>
        {
            foreach (var (diziler, toplam, nasil, kac) in new[] { ("+-+-|+-+-", 20, "split", "4/8"), ("+-+-|-+-+", 20, "split", "4/8"), ("+-+|+-+", 23.333, "split", "4/6"), ("+-+|+-+|+-+", 23.333, "split", "6/9"), ("+-+-|+-+", 21.429, "split", "4/7"), ("+-|+-+-", 20, "split", "3/6"), ("+-|-+|+-", 20, "split", "3/6"),
                ("+-|+-", 30, "two", "2/4"), ("+-|+-|+-", 30, "two", "3/6"), ("+-+", 30, "assumed", "2/3"), ("+-+|+|+|+", 30, "assumed", "5/6"), ("+-+|+++", 30, "assumed", "5/6"), ("++++|+++-", 30.0, "", "0/0"), ("+++-|+++-", 30, "", "0/0"),
                ("+--++", 30, "assumed", "3/5"), ("--+++", 30, "assumed", "3/5"), ("+-+-++-+", 30, "assumed", "5/8") })
            {
                var e = new Study { Name = "E", Code = "E-1" };
                int cevrim = 0, video = 0;
                foreach (var dizi in diziler.Split('|'))
                {
                    long at = video++ * StudyRules.ClipMs;
                    foreach (char x in dizi)
                    {
                        cevrim++;
                        foreach (var (adim, sn) in x == '-' ? new[] { ("İş", 10) } : new[] { ("İş", 10), ("Kontrol", 20) }) e.Observations.Add(new Observation { Step = adim, Cycle = cevrim, StartMs = at, EndMs = at += sn * 1000L });
                    }
                }
                var r = Analysis.Steps(e).Single(x => x.Step == "Kontrol");
                if (Math.Abs(Toplam(e)!.Value - toplam) > 0.0005 || r.SeenAs != nasil || $"{r.Seen}/{r.OutOf}" != kac) { Console.WriteLine($"  {diziler}: {Toplam(e)} {r.SeenAs} {r.Seen}/{r.OutOf}"); return false; }
            }
            return true;
        });
        Check("sonucu değiştiren her nedenin payı: −1,1 ve −1; üç basamak yuvarlaması web ile aynı", () =>
            StudyRules.ResultChange(Bekle()) is var (_, _, _, _, p) && p.SequenceEqual(new[] { -1.1, -1 }) && StudyRules.Shown(13.839499999999999) == 13.84);
        Check("eski sürümde kaydedilmiş dosya: elle tekrar ya da makine payı düşmüşse söylenir", () =>
        {
            var e = Koli(); e.StepTimes["Etiketle"] = 1; var gelen = Paket(Koli());
            return StudyRules.LosesNewFields(e, gelen) && !StudyRules.LosesNewFields(Koli(), gelen) && !StudyRules.LosesNewFields(e, Paket(e));
        });
        Check("saha: hesap satırı kendi ara değerlerini taşır (10 × 1,1 × 1,1 = 12,1)", () =>
        {
            var r = Analysis.Steps(Pres()).Single(x => x.Step == "Yükle");
            var m = Analysis.Steps(Pres()).Single(x => x.Step == "Pres");
            return Near(r.Rate, 10) && Near(m.Rate, 0) && Near(r.Normal!.Value * (1 + r.Rate / 100), 12.1) && Near(r.Contribution, r.Standard!.Value * r.Times / r.Every);
        });
        Check("saha: tek çevrim 4 + 3 × 2 = 10 sn, elle 1 yazılınca 6 sn; paket taşır", () =>
        {
            var e = Koli();
            if (!Near(Toplam(e), 10)) return false;
            e.StepTimes["Etiketle"] = 1;
            return Near(Toplam(e), 6) && Near(Toplam(Paket(e)), 6) && Paket(e).StepTimes["Etiketle"] == 1 &&
                StudyRules.CleanStepTimes(new Dictionary<string, int> { ["A"] = 0, [" E "] = 999, ["D"] = 1000 }) is { Count: 1 } t && t["E"] == 999;
        });
        Check("saha: bekleme tempoyla çarpılmaz, 30 × 1,1 × 1,1 + 10 = 46,3 sn, pay da eklenmez; adım temposu ve puan da uygulanmaz", () =>
        {
            var e = Bekle();
            if (!Near(Toplam(e), 46.3)) return false;
            e.Settings.AllowanceMethod = "shift";
            if (!Near(Toplam(e), 33 / 0.9 + 10) || Analysis.Steps(e).Single(x => x.Step == "Bekle").Rate != 0) return false;
            e.Settings.AllowanceMethod = "normal";
            e.StepPace["Bekle"] = 130;
            foreach (var o in e.Observations.Where(o => o.Step == "Bekle")) o.Rating = 80;
            return Near(Toplam(e), 46.3) && Paket(e).StepPace["Bekle"] == 130;
        });
        Check("saha: makineye dinlenme payı eklenmez (64,2 sn), takt 42 aşılmaz; makine payı %5 → 42, %6 → 42,4 sn aşar", () =>
        {
            var e = Pres();
            e.Takt = 42;
            int Asan(double? oran) { e.Settings.MachineRate = oran; return Advanced.TaktCheck(Analysis.Steps(e), e.Takt).MachineOver.Count; }
            return Asan(null) == 0 && Near(Toplam(e), 64.2) && Asan(5) == 0 && Near(Toplam(e), 66.2) && Asan(6) == 1 && Near(Toplam(e), 66.6) &&
                Paket(e).Settings.MachineRate == 6 && new Settings { MachineRate = 100 }.MachineRate is null && new Settings { MachineRate = -1 }.MachineRate is null;
        });
        Check("saha: eski etütte önceki sayı, şimdiki sayı ve yalnız sonucu değiştiren kural", () =>
        {
            var eskiAnahtar = Pres();
            eskiAnahtar.Settings.MachineAllowance = false;
            return Degisti(Koli(), 6, 10, 3) && Degisti(Bekle(), 48.4, 46.3, 4, 8) && Degisti(Pres(), 68.2, 64.2, 5) && Degisti(Seyrek(), 28, 14.5, 6) && StudyRules.ResultChange(eskiAnahtar) is null;
        });
        // Makine adımının içindeki iş (28 Aralık 2026): Groover (2007) soru 13.8, 13.12, 13.16; aynıları Web/tests/v34.test.mjs'te. Süreler dakika.
        Study Makine(double pay, bool makinePayi, params (string Ad, double Dk, double Tempo, bool M, string? Ic, int Her)[] el)
        {
            var e = new Study { Name = "G", Code = "G", Settings = new() { Allowance = pay, AllowanceMethod = "normal", MachineAllowance = makinePayi ? null : false } };
            long at = 0;
            var bas = new Dictionary<string, long>();
            foreach (var x in el)
            {
                long ms = (long)Math.Round(x.Dk * 60000), b = x.Ic is null ? at : bas[x.Ic];
                if (x.Ic is null) at += ms;
                bas[x.Ad] = b;
                e.Observations.Add(new Observation { Step = x.Ad, Cycle = 1, StartMs = b, EndMs = b + ms });
                e.Steps.Add(new StepDef { Name = x.Ad, Type = x.M ? "Machine" : "Manual", Concurrent = x.Ic is null ? null : true });
                e.StepPace[x.Ad] = x.Tempo;
                if (x.Her > 0) e.Frequency[x.Ad] = x.Her;
            }
            return e;
        }
        bool Dk(Study e, double dk) => Toplam(e) is double t && Math.Abs(t / 60 - dk) < 6e-4;
        var s12 = Makine(12, true, ("a", 1.25, 100, false, null, 0), ("c", .8, 100, true, null, 0), ("b", .9, 100, false, "c", 0));
        Check("makineden kısa süren iç iş eklenmez: Groover 13.8", () => Dk(Makine(14, false, ("a", .24, 80, false, null, 0), ("b", .3, 80, false, null, 0), ("c", .17, 80, false, null, 0), ("d", .76, 100, true, null, 0), ("e", .26, 80, false, "d", 0), ("f", .14, 80, false, "d", 0)), 1.4075));
        Check("makineden uzun süren iç iş çevrimi belirler: Groover 13.12 ve 13.16", () => Dk(s12, 2.408) &&
            Dk(Makine(15, false, ("a", .65, 90, false, null, 0), ("b", .5, 100, false, null, 0), ("d", .55, 100, true, null, 0), ("c", .5, 120, false, "d", 0), ("e", 1.14, 80, false, null, 6)), 2.1126));
        Check("el işi adımının içindeki iş eklenmez", () => Dk(Makine(0, false, ("d", 1, 100, false, null, 0), ("e", 1.2, 100, false, "d", 0)), 1));
        Check("yayımlanmış 3. kural korunur: v2.10.0'da onaylanan 6 sn'lik etüt 10 sn açılır, önceki sayı ve yeniden onay çıkar; preste 30 sn kalır", () =>
        {
            Study Uc(Study e) { e.Rule = 3; e.Status = "approved"; e.ApprovedBy = "M. Yıldız"; e.ApprovedAt = "2026-12-30"; return e; }
            var pres = Makine(0, false, ("p", 20, 100, true, null, 0), ("i", 30, 100, false, "p", 0));
            return new[] { StudyRules.ReviewApproval(Uc(Koli())), Paket(Uc(Koli())) }.All(e => Near(Toplam(e), 10) && e is { Status: "reapprove", PriorApproval.Total: 6 } &&
                    StudyRules.ResultChange(e) is var (once, _, _, neden, _) && Near(once, 6) && neden.SequenceEqual(new[] { 3 })) &&
                Dk(pres, 30) && StudyRules.ReviewApproval(Uc(pres)) is { Status: "approved" } && StudyRules.ResultChange(pres) is null;
        });
        Check("tek çevrimde birden çok ölçülen iş işaretlenir; elle yazılınca sayı değişir; iki çevrimde ve tek ölçümde işaret yok", () =>
        {
            StepResult E(Study e) => Analysis.Steps(e).Single(x => x.Step == "Etiketle");
            var e = Koli(); var bir = Koli(); bir.StepTimes["Etiketle"] = 1;
            var iki = Cekim(new[] { ("Etiketle", 2), ("Etiketle", 2) }, new[] { ("Etiketle", 2), ("Etiketle", 2) });
            return E(e) is { OneCycle: true, Times: 3, TimesSet: false } && E(bir) is { OneCycle: true, Times: 1, TimesSet: true } && !E(iki).OneCycle && !Analysis.Steps(e).Single(x => x.Step == "Koli al").OneCycle;
        });
        Check("2. kuralla kaydedilmiş etütte önceki ve şimdiki sonuç", () => { s12.Rule = 2; return StudyRules.ResultChange(s12) is var (once, simdi, kural, neden, _) && neden.SequenceEqual(new[] { 2 }) && Math.Abs(once!.Value / 60 - 2.296) < 6e-4 && Math.Abs(simdi / 60 - 2.408) < 6e-4 && kural == 2; });
        Check("A09 seyrek katkı 2 sn/çevrim", () => Near(Analysis.Steps(rare).Single().Contribution, 2));
    }

    private static void Transfer()
    {
        string path = Path.Combine(Path.GetTempPath(), "vz-" + Guid.NewGuid().ToString("N") + StudyTransfer.Extension);
        var extra = new List<string> { path };
        try
        {
            var source = S(R(0, 1000, "Toplama"), R(1000, 2500, "Paketleme", 2));
            source.Name = "Örnek ğüşıöç";
            source.Video = @"C:\Users\ali\GizliKlasor\v.mp4";
            StudyTransfer.Export(source, path);
            string json = File.ReadAllText(path);
            Check("A05 pakette yerel yol ve yerel kimlik yok", () =>
                !json.Contains("GizliKlasor") && !json.Contains("ali") && !json.Contains(source.Id.ToString()));
            Check("Paket Türkçe harfleri okunur yazar", () => json.Contains("Örnek ğüşıöç"));
            var imported = StudyTransfer.Import(path);
            Check("A05 içe alınan etüt videosuz, beklenen ad korunur", () => imported is { Video: "", VideoLabel: "v.mp4", Name: "Örnek ğüşıöç" });
            string again = path + "2" + StudyTransfer.Extension;
            extra.Add(again);
            StudyTransfer.Export(imported, again);
            Check("Yeniden dışa aktarımda beklenen video adı korunur", () => StudyTransfer.Import(again).ExpectedVideoName == "v.mp4");

            var invalid = new (string Name, string Content)[]
            {
                ("boş dosya", ""), ("JSON değil", "merhaba"), ("dizi", "[]"),
                ("farklı tür", json.Replace("video-zaman-etudu", "baska")),
                ("sürüm metin", json.Replace("\"Version\":1", "\"Version\":\"1\"")),
                ("sürüm 2", json.Replace("\"Version\":1", "\"Version\":2")),
                ("ad eksik", json.Replace("\"Name\":", "\"Nm\":")),
                ("ad boş", Regex.Replace(json, "\"Name\":\"[^\"]*\"", "\"Name\":\" \"")),
                ("ölçümler null", Regex.Replace(json, "\"Observations\":\\[.*?\\]", "\"Observations\":null")),
                ("ayarlar null", Regex.Replace(json, "\"Settings\":\\{.*?\\}", "\"Settings\":null")),
                ("ölçüm null", json.Replace("\"Observations\":[", "\"Observations\":[null,")),
                ("bitiş ≤ başlangıç", json.Replace("\"EndMs\":1000", "\"EndMs\":0")),
                ("negatif başlangıç", json.Replace("\"StartMs\":1000", "\"StartMs\":-5")),
                ("ondalık çevrim", json.Replace("\"Cycle\":2", "\"Cycle\":2.5")),
                ("aşırı büyük bitiş", json.Replace("\"EndMs\":2500", "\"EndMs\":99999999999999999999")),
                ("adım boş", json.Replace("\"Step\":\"Toplama\"", "\"Step\":\"\"")),
                ("geçersiz sınıf", json.Replace("\"Classification\":\"\"", "\"Classification\":\"XYZ\"")),
                ("tolerans %100", json.Replace("\"Allowance\":0", "\"Allowance\":100")),
                ("sıklık 0", json.Replace("\"Frequency\":{}", "\"Frequency\":{\"Toplama\":0}"))
            };
            foreach (var (name, content) in invalid)
            {
                string file = Path.Combine(Path.GetTempPath(), "vz-" + Guid.NewGuid().ToString("N"));
                extra.Add(file);
                File.WriteAllText(file, content);
                Check("A05 bozuk paket reddi: " + name, () => Rejects<InvalidDataException>(() => StudyTransfer.Import(file)));
            }
            // Metin değiştirmeleri sessizce boşa düşerse yukarıdaki reddetme testleri anlamsızlaşır.
            Check("Bozuk paket senaryoları gerçekten değiştirilmiş", () =>
                invalid.Where(x => x.Name is not ("boş dosya" or "JSON değil" or "dizi")).All(x => x.Content != json));
            Check("Kod boş etüt dışa aktarılamaz", () =>
            {
                var empty = S(R(0, 1));
                empty.Code = "";
                return Rejects<InvalidDataException>(() => StudyTransfer.Export(empty, path + ".x"));
            });

            // Dosya adı önerisi
            Check("Dosya adı: kod kullanılır", () => StudyTransfer.SuggestedFileName(S(), ".vzetud") == "K-1.vzetud");
            Check("Dosya adı: geçersiz karakterler değişir", () =>
                StudyTransfer.SuggestedFileName(new Study { Code = "A/B:C*?" }, ".xlsx", "_analiz") == "A_B_C___analiz.xlsx");
            Check("Dosya adı: boş kod ve ayrılmış ad", () =>
                StudyTransfer.SuggestedFileName(new Study { Code = " " }, ".vzetud") == "VideoZamanEtudu.vzetud" &&
                StudyTransfer.SuggestedFileName(new Study { Code = "con" }, ".xlsx") == "con_.xlsx");
        }
        finally
        {
            foreach (var file in extra) if (File.Exists(file)) File.Delete(file);
        }
    }

    private static void LocalRecord()
    {
        // StudyStore SQLite'a aynı JsonSerializer ile Study nesnesini yazar.
        var study = S(R(0, 1000, "A"), R(500, 1500, "B", 2, true));
        study.Video = @"C:\v\a.mp4";
        study.Frequency["A"] = 4;
        study.Settings = new() { Confidence = 90, TargetError = 3, Pace = 105, Allowance = 12, RepeatedLow = true, GroupMs = 250, Stable = true };
        study.Observations[0].Classification = "SVA";
        var back = JsonSerializer.Deserialize<Study>(JsonSerializer.Serialize(study))!;
        Check("A04 yerel kayıt ölçüm, sınıf, dışlama, çevrim, sıklık ve ayarları geri getirir", () =>
            back.Id == study.Id && back.Video == study.Video && back.Updated == study.Updated && back.Frequency["A"] == 4 &&
            back.Settings is { Confidence: 90, TargetError: 3, Pace: 105, Allowance: 12, RepeatedLow: true, GroupMs: 250, Stable: true } &&
            back.Observations[0].Classification == "SVA" &&
            back.Observations[1] is { Excluded: true, Cycle: 2, Step: "B", StartMs: 500, EndMs: 1500 });
    }

    private static void Demo(string path)
    {
        var steps = Analysis.Steps(StudyTransfer.Import(path)).ToDictionary(x => x.Step);
        // v2.5.3: demo × (1 + p): 5,867 × 1,15 = 6,747
        Check("A10 toplama 5,333 / 5,867 / 6,747 sn", () =>
            steps["Toplama"] is var r && Math.Round(r.Base!.Value, 3) == 5.333 &&
            Math.Round(r.Normal!.Value, 3) == 5.867 && Math.Round(r.Standard!.Value, 3) == 6.747);
        Check("A10 seyrek katkı 0,843 sn/çevrim", () => Math.Round(steps["Seyrek kontrol"].Contribution!.Value, 3) == 0.843);

        // İngilizce demo (tarayıcı sürümünün İngilizce arayüzü için): masaüstü de açar, sonuçlar aynıdır.
        string english = Path.Combine(Path.GetDirectoryName(Path.GetFullPath(path))!, "synthetic-warehouse-study.vzetud");
        if (!File.Exists(english)) return;
        var en = StudyTransfer.Import(english);
        var enSteps = Analysis.Steps(en).ToDictionary(x => x.Step);
        Check("İngilizce demo: Picking 6,747 sn, Periodic check 0,843 sn/çevrim, video adı", () =>
            Math.Round(enSteps["Picking"].Standard!.Value, 3) == 6.747 &&
            Math.Round(enSteps["Periodic check"].Contribution!.Value, 3) == 0.843 &&
            en.ExpectedVideoName == "synthetic-warehouse-study.mp4" && enSteps.Count == steps.Count);
        Check("İngilizce demo: çevrimler Türkçe demoyla aynı", () =>
            Analysis.Cycles(en).SequenceEqual(Analysis.Cycles(StudyTransfer.Import(path))));
    }
}
