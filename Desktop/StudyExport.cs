using ClosedXML.Excel;

namespace VideoZamanEtudu;

/// <summary>
/// Excel çıktısı. İlk sayfa "Özet" (v2, tarayıcı sürümüyle aynı satırlar); sonraki beş sayfa v1.2 ile aynı sütunlarda.
/// Türkçe arayüzde başlıklar Türkçe, İngilizcede İngilizcedir (metinler tarayıcı sözlüğünden).
/// </summary>
internal static class StudyExport
{
    public static void Write(Study study, string path, string lang)
    {
        if (study.IsSampling) { WriteSampling(study, path, lang); return; }
        string Tx(string key) => L.TIn(lang, key);
        string[] Head(string key) => Tx(key).Split('|');
        string YesNo(bool v) => Tx(v ? "yes" : "no");
        using var workbook = new XLWorkbook();

        // Özet
        var rows = StudyRules.InProcessOrder(study, Analysis.Steps(study));
        var (total, _) = StudyRules.TotalStandard(rows);
        var split = StudyRules.SplitTotal(rows); // bekleme adımı varsa toplamın iki kısmı, ekrandaki sayılarla
        var spread = StudyRules.StudyCycleSpread(study);
        var defs = StudyRules.DeriveSteps(study).GroupBy(x => x.Name).ToDictionary(g => g.Key, g => g.First());
        var (byClass, all, _) = StudyRules.ClassShares(study);
        var s = study.Settings;
        // v2.5.3 (H2-2): yeterlilik ortalamanın güven aralığıdır; baz tekrar eden süreyse "(ortalamaya göre)" yazılır.
        string Suff(StepResult r) => s.RepeatedLow && r.Sufficiency != "Hesaplanamıyor" ? L.TIn(lang, "suff.ofMean", ("s", L.Result(r.Sufficiency, lang))) : L.Result(r.Sufficiency, lang);
        var parts = StudyRules.MatchingParts(study.AllowanceParts, s.Allowance);
        var summary = new List<object?[]>
        {
            new object?[] { Tx("x.s.name"), study.Name }, new object?[] { Tx("x.s.code"), study.Code }
        };
        summary.AddRange(StatusRows(study, Tx));
        foreach (var k in StudyRules.InfoFields.Where(k => study.Info.ContainsKey(k)))
            summary.Add(new object?[] { Tx("info." + k), study.Info[k] });
        // v2.4: tempo ve tolerans onaylanmadıysa toplam "standart" diye yazılmaz; kapasite ve takt satırları da yazılmaz (tarayıcıyla aynı).
        bool pending = StudyRules.StandardPending(study);
        if (StudyRules.AllowanceMissing(study)) summary.Add(new object?[] { Tx(pending ? "w.x.state" : "x.s.note"), Tx(pending ? "al.missingPending" : "al.missing") });
        else if (pending) summary.Add(new object?[] { Tx("w.x.state"), Tx("w.x.pending") });
        summary.Add(new object?[] { Tx(!pending ? "x.o.total" : StudyRules.PlainAverage(study) ? "w.x.average" : "w.x.provisional"), total });
        // v2.3: eşzamanlı (iç iş) adımların katkısı ayrı satırda (toplama girmez)
        if (StudyRules.ConcurrentStandard(rows) is double concurrentTotal) summary.Add(new object?[] { Tx("x.o.concurrent"), concurrentTotal });
        if (split is var (workPart, waitPart))
        {
            summary.Add(new object?[] { Tx("x.o.work"), workPart });
            summary.Add(new object?[] { Tx("x.o.wait"), waitPart });
        }
        if (rows.Sum(r => r.Overrun) is > 0 and var overrun) summary.Add(new object?[] { Tx("x.o.overrun"), overrun });
        if (!pending) summary.Add(new object?[] { Tx("x.o.rate"), total > 0 ? 3600 / total : null });
        if (study.Takt is double takt && !pending)
        {
            // v2.5.3 (H1-1): takt doluluğu ve gereken operatör yalnız operatör işiyle; taktı aşan makine adımı ayrı satırda.
            var tc = Advanced.TaktCheck(rows, takt);
            summary.Add(new object?[] { Tx("x.o.takt"), takt });
            summary.Add(new object?[] { Tx("x.o.load"), total > 0 ? tc.Load : null });
            summary.Add(new object?[] { Tx("x.o.operators"), total > 0 ? tc.Operators : null });
            if (tc.MachineOver.Count > 0) summary.Add(new object?[] { Tx("x.o.machineOver"), string.Join(", ", tc.MachineOver) });
        }
        summary.Add(new object?[] { Tx("x.o.cycles"), spread.Count });
        summary.Add(new object?[] { Tx("x.o.cv"), spread.Variation });
        summary.Add(new object?[] { Tx("x.o.insufficient"), rows.Count(r => r.Sufficiency == "Yetersiz") });
        int outCount = Advanced.Outliers(study).Sum(g => g.Rows.Count);
        var balance = Advanced.LineBalance(study);
        if (outCount > 0) summary.Add(new object?[] { Tx("x.o.outliers"), outCount });
        if (balance.Stations.Count > 0 && study.HasModule("Balance"))
        {
            summary.Add(new object?[] { Tx("x.o.eff"), balance.Efficiency });
            summary.Add(new object?[] { Tx("x.o.bottleneck"), balance.Bottleneck });
        }
        if (balance.MinOperators is int minOps && study.HasModule("Balance")) summary.Add(new object?[] { Tx("x.o.minOps"), minOps });
        summary.Add(new object?[] { Tx("x.o.notComputable"), rows.Count(r => r.Sufficiency == "Hesaplanamıyor" && r.Count > 0) });
        foreach (var (k, v) in byClass.Where(x => x.Value > 0).OrderByDescending(x => x.Value))
            summary.Add(new object?[] { Tx("x.o.share") + " " + (k.Length > 0 ? k : Tx("x.o.noClass")), (double)v / all * 100 });
        // C19: kayıp NVA payındadır, hata hiç sayılmaz; ikisi de ayrı satırda (yoksa satır yok, tarayıcıyla aynı)
        var loss = StudyRules.LossTime(study);
        if (loss.Ms > 0)
        {
            summary.Add(new object?[] { Tx("x.o.loss"), loss.Ms / 1000d });
            summary.Add(new object?[] { Tx("x.o.lossShare"), (double)loss.Ms / loss.AllMs * 100 });
        }
        var unreliable = StudyRules.UnreliableTime(study);
        if (unreliable.Ms > 0) summary.Add(new object?[] { Tx("x.o.unreliable"), unreliable.Ms / 1000d });
        var error = StudyRules.ErrorTime(study);
        if (error.Ms > 0) summary.Add(new object?[] { Tx("x.o.error"), error.Ms / 1000d });
        // v2.5: sonucun kapsamı
        var (videos, operators) = StudyRules.MeasureScope(study);
        summary.Add(new object?[] { Tx("x.o.videos"), videos });
        summary.Add(new object?[] { Tx("x.o.operatorNames"), operators });
        foreach (var row in StudyRules.VideoSpread(study).Where(x => x.Cycles > 0))
            summary.Add(new object?[] { L.TIn(lang, "x.o.video", ("n", row.Clip + 1)) + (row.Operator.Length > 0 ? " · " + row.Operator : ""), row.Mean });
        summary.Add(new object?[] { Tx("x.s.pace"), s.Pace });
        summary.Add(new object?[] { Tx("x.s.allowance"), s.Allowance });
        summary.Add(new object?[] { Tx("x.s.allowanceMethod"), Tx("x.alm." + s.Method) });
        foreach (var k in StudyRules.AllowancePartNames.Where(parts.ContainsKey))
            summary.Add(new object?[] { Tx("x.o.al") + " " + Tx("al." + k), parts[k] });
        // v2.6: "Bu oranı yaz" ile gelen ILO önerisinin kalemleri, her biri ayrı satırda (kalemler değiştiyse yazılmaz; tarayıcıyla aynı)
        foreach (var line in StudyRules.AllowanceBreakdown(study))
            summary.Add(new object?[] { Tx("x.o.alIlo") + " · " + AllowanceLineLabel(line, lang), line.Value % 1 == 0 ? (object)(int)line.Value : line.Value });
        var sumSheet = Sheet(workbook, Tx("x.sheet.summary"), Head("x.summary"));
        int index = 2;
        foreach (var r in summary) Row(sumSheet, index++, r);
        index++;
        var stepHead = Head("x.o.steps");
        Row(sumSheet, index, stepHead);
        Header(sumSheet.Range(index, 1, index, stepHead.Length));
        index++;
        foreach (var r in rows)
        {
            var def = defs.GetValueOrDefault(r.Step);
            Row(sumSheet, index++, r.Step, def?.Classification ?? "", r.Count, r.Pace, r.Standard, r.Times > 1 ? r.EveryText(System.Globalization.CultureInfo.GetCultureInfo(lang == "en" ? "en-GB" : "tr-TR")) : r.Every % 1 != 0 ? (object)r.Every : (int)r.Every, r.Contribution,
                total > 0 && r.Contribution is double c && !r.Concurrent ? c / total * 100 : null, Suff(r),
                r.Sufficiency == "Yetersiz" ? StudyRules.RequiredObservations(r, s) : null,
                // v2.3: eşzamanlı adımın payı boş; açıklama sütununda "Eşzamanlı (iç iş), eklenmedi"
                string.Join(" · ", new[] { r.Concurrent ? Tx("x.o.concNote") : "", SeenText(r, lang), r.UnsureCycles is { Count: > 0 } u ? $"{Tx("x.o.timesNote")} ({Tx("times.cycle")} {string.Join(", ", u)})" : "", def?.Note ?? "" }.Where(x => x.Length > 0)));
        }

        // Ham ölçümler: not ve tempo puanı sütunları yalnız veri varsa (yoksa v1.2 ile aynı).
        bool notes = study.Observations.Any(o => o.Note != null);
        bool ratings = study.Observations.Any(o => o.Rating != null);
        var rawHead = Head("x.raw").ToList();
        if (notes) rawHead.Add(Tx("x.note"));
        if (ratings) rawHead.Add(Tx("x.rating"));
        // v2.5: birden çok videoda konumlar videoya göredir; son sütun video numarası
        bool many = study.ExtraVideos.Count > 0;
        if (many) rawHead.Add(Tx("x.rawVideo"));
        var raw = Sheet(workbook, Tx("x.sheet.raw"), rawHead.ToArray());
        var steps = Sheet(workbook, Tx("x.sheet.steps"), Head("x.steps"));
        // v2.3: eşzamanlı adım varsa Çevrimler sayfasına "Eşzamanlı iş (sn)" sütunu (yoksa sayfa v1.2 ile aynı).
        bool inner = StudyRules.ConcurrentSteps(study).Count > 0;
        var cycles = Sheet(workbook, Tx("x.sheet.cycles"), inner ? Head("x.cycles").Append(Tx("x.cycles.concurrent")).ToArray() : Head("x.cycles"));
        var groups = Sheet(workbook, Tx("x.sheet.groups"), Head("x.groups"));
        var config = Sheet(workbook, Tx("x.sheet.settings"), Head("x.settings"));

        index = 2;
        foreach (var row in study.Observations.OrderBy(x => x.StartMs).ThenBy(x => x.EndMs))
        {
            var values = new List<object?> { row.Cycle, row.Step, StudyRules.LocalMs(row.StartMs), StudyRules.LocalMs(row.EndMs), StudyRules.LocalMs(row.StartMs) / 1000d, StudyRules.LocalMs(row.EndMs) / 1000d,
                row.Seconds, row.Classification, Tx("mark.short." + (row.Mark.Length > 0 ? row.Mark : "in")) };
            if (notes) values.Add(row.Note ?? "");
            if (ratings) values.Add(row.Rating);
            if (many) values.Add(StudyRules.ClipOf(row.StartMs) + 1);
            Row(raw, index++, values.ToArray());
        }

        index = 2;
        int groupIndex = 2;
        // Süreç sırası (Özet sayfası ve ekranla aynı).
        foreach (var row in StudyRules.InProcessOrder(study, Analysis.Steps(study)))
        {
            Row(steps, index++, row.Step, row.Count, row.Excluded, row.Mean, row.Median, row.Min, row.Max,
                row.Deviation, row.CriticalT, row.ErrorPercent, Suff(row), row.Base, row.Normal, row.Standard,
                row.Times > 1 ? row.EveryText(System.Globalization.CultureInfo.GetCultureInfo(lang == "en" ? "en-GB" : "tr-TR")) : row.Every % 1 != 0 ? (object)row.Every : (int)row.Every, row.Contribution, L.Result(row.Method, lang));
            foreach (var group in row.Groups) Row(groups, groupIndex++, row.Step, group.Seconds, group.Count);
        }

        index = 2;
        foreach (var row in Analysis.Cycles(study))
            if (inner) Row(cycles, index++, row.Cycle, row.Elapsed, row.Workload, row.Concurrent);
            else Row(cycles, index++, row.Cycle, row.Elapsed, row.Workload);

        string version = typeof(StudyExport).Assembly.GetName().Version?.ToString(3) ?? "";
        var recommended = StudyRules.RecommendedCycles(study);
        var info = new (string Name, object? Value)[]
        {
            (Tx("x.s.name"), study.Name),
            (Tx("x.s.code"), study.Code),
            (Tx("x.s.video"), study.VideoLabel),
        }.Concat(study.OriginalVideoName.Length > 0 ? new (string Name, object? Value)[] { (Tx("x.s.originalVideo"), study.OriginalVideoName) } : Array.Empty<(string Name, object? Value)>())
        .Concat(ExtraVideoRows(study, lang))
        .Concat(new (string Name, object? Value)[]
        {
            (Tx("x.s.raw"), study.Observations.Count),
            (Tx("x.s.excluded"), study.Observations.Count(x => x.Excluded)),
            (Tx("x.s.pace"), s.Pace),
            (Tx("x.s.allowance"), s.Allowance),
            (Tx("x.s.allowanceMethod"), Tx("x.alm." + s.Method)),
        }).Concat(study.Steps.Any(x => x.Type == "Machine") ? new (string Name, object? Value)[] { (Tx("x.s.machineAllowance"), YesNo(false)), (Tx("x.s.machineRate"), s.MachineRate ?? 0) } : Array.Empty<(string Name, object? Value)>())
        .Concat(new (string Name, object? Value)[]
        {
            (Tx("x.s.confidence"), s.Confidence),
            (Tx("x.s.target"), s.TargetError),
            (Tx("x.s.method"), Tx(!s.RepeatedLow ? "x.s.methodMean" : s.Rule == "lowest" ? "x.s.methodLowest" : "x.s.methodRepeated")),
            (Tx("x.s.group"), s.GroupMs),
            (Tx("x.s.stable"), YesNo(s.Stable)),
            (Tx("x.s.guide"), recommended.Floor),
        }).Concat(recommended.Table is int table ? new (string Name, object? Value)[] { (Tx("x.s.table"), table) } : Array.Empty<(string Name, object? Value)>())
        .Concat(new (string Name, object? Value)[]
        {
            (Tx("x.s.exported"), lang == "tr" ? DateTime.Now.ToString("dd.MM.yyyy HH:mm") : DateTime.Now.ToString("yyyy-MM-dd HH:mm")),
            (Tx("x.s.version"), $"{version} ({Tx("x.s.edition")})")
        }).ToArray();
        for (int i = 0; i < info.Length; i++) Row(config, i + 2, info[i].Item1, info[i].Item2);
        // Hesap adımları: her satır Analysis.Steps'in kendi ara değerleri; son satır toplam (eşzamanlı iş girmez). Web: report.js
        if (rows.Count > 0)
        {
            var calc = Sheet(workbook, Tx("x.sheet.calc"), Head("x.calc"));
            int at = 2;
            foreach (var r in rows)
                Row(calc, at++, r.Step, r.Base, r.Pace, r.Normal, r.Rate, Tx(r.Waiting ? "calc.waiting" : r.Machine ? "calc.kind.machine" : "calc.kind.human"), r.Standard, r.Times, r.Every, r.Contribution, CalcNote(r, lang));
            Row(calc, at, Tx("calc.total"), null, null, null, null, "", null, null, null, total, Tx("calc.method." + s.Method));
            if (rows.Sum(r => r.Overrun) is > 0 and var over) Row(calc, ++at, Tx("calc.overrun"), null, null, null, null, "", null, null, null, over, "");
            if (split is var (workRow, waitRow))
            {
                Row(calc, ++at, Tx("calc.work"), null, null, null, null, "", null, null, null, workRow, "");
                Row(calc, ++at, Tx("calc.wait"), null, null, null, null, "", null, null, null, waitRow, "");
            }
        }
        // v2.1 sayfaları (eski sayfaların ardından).
        var work = Advanced.StandardWork(study);
        if (work.Rows.Count > 0 && study.HasModule("Work"))
        {
            var sheet = Sheet(workbook, Tx("x.sheet.work"), Head("x.work"));
            for (int i = 0; i < work.Rows.Count; i++)
            {
                var r = work.Rows[i];
                Row(sheet, i + 2, i + 1, r.Step, defs.GetValueOrDefault(r.Step)?.Type is { Length: > 0 } ? Tx("type." + r.Type) : Tx("type.ManualDefault"), r.Start, r.End, r.Seconds);
            }
        }
        if (balance.Stations.Count > 0 && study.HasModule("Balance"))
        {
            var sheet = Sheet(workbook, Tx("x.sheet.balance"), Head("x.balance"));
            int line = 2;
            // v2.5.3: makine adımı işaretli; istasyon yükü yalnız operatör işi.
            string Tag(BalanceStep p) => p.Machine ? $"{p.Step} ({Tx("x.machineTag")})" : p.Step;
            foreach (var st in balance.Stations)
                for (int i = 0; i < st.Steps.Count; i++)
                    Row(sheet, line++, st.Station, Tag(st.Steps[i]), st.Steps[i].Classification, st.Steps[i].Contribution, i == 0 ? st.Load : null);
            foreach (var p in balance.Unassigned) Row(sheet, line++, Tx("balance.unassigned"), Tag(p), p.Classification, p.Contribution, null);
        }
        var ideas = Advanced.Improvements(study);
        if (ideas.Count > 0 && study.HasModule("Ideas"))
        {
            var sheet = Sheet(workbook, Tx("x.sheet.ideas"), Head("x.ideas"));
            for (int i = 0; i < ideas.Count; i++)
            {
                var x = ideas[i];
                Row(sheet, i + 2, x.Step, x.Classification, x.Waste.Length > 0 ? Tx("waste." + x.Waste) : "", x.Idea, x.Contribution, x.Share, x.Loss);
            }
        }
        Finish(workbook, path);
    }

    /// <summary>v2.2: etüt durumu satırları (taslakta yok; eski çıktılar aynı kalır).</summary>
    /// <summary>Her çevrimde görülmeyen adımda hangi hesabın uygulandığı; yoksa boş. Web: seenText.</summary>
    public static string SeenText(StepResult r, string lang) => r.SeenAs switch
    {
        "" => "",
        // Anahtarlar tam yazılır: metin denetimi kaynakta arar
        "split" => Seen(r, lang, "seen.split"), "two" => Seen(r, lang, "seen.two"), "one" => Seen(r, lang, "seen.one"), "cut" => Seen(r, lang, "seen.cut"),
        "manual" => Seen(r, lang, "seen.manual"), _ => Seen(r, lang, "seen.assumed")
    };
    private static string Seen(StepResult r, string lang, string key) => L.TIn(lang, key, ("n", r.OutOf), ("k", r.Seen), ("m", r.OutOf - r.Seen),
        ("d", r.EveryOnly(System.Globalization.CultureInfo.GetCultureInfo(lang == "en" ? "en-GB" : "tr-TR"))));
    /// <summary>Tek çevrimde birden çok kez ölçülen adım kaç kez sayıldı; yoksa boş. Web: timesText.</summary>
    public static string TimesText(StepResult r, string lang) => !r.OneCycle ? "" : r.TimesSet ? L.TIn(lang, "times.singleSet", ("k", r.Times)) : L.TIn(lang, "times.single", ("k", r.Times));
    /// <summary>Adımın hesap adımları tablosundaki açıklaması. Web: calcNote.</summary>
    public static string CalcNote(StepResult r, string lang) => string.Join(" · ", new[] { SeenText(r, lang), r.OneCycle ? TimesText(r, lang) : r.TimesSet ? L.TIn(lang, "calc.timesSet") : "",
        r.Concurrent ? L.TIn(lang, "x.o.concNote") : "" }.Where(x => x.Length > 0));

    /// <summary>v2.6: ILO önerisinin bir kalemi için okunur ad (ekran ve Excel), ör. "Duruş: Ayakta", "Yük: 12,5 kg". Web: allowanceLineLabel.</summary>
    public static string AllowanceLineLabel(AllowanceLine line, string lang)
    {
        if (line.Key is "Personal" or "Basic") return L.TIn(lang, "w.al.line." + line.Key);
        if (line.Key == "Weight")
        {
            string kg = Math.Round(line.Kg ?? 0, 2, MidpointRounding.AwayFromZero).ToString("R", System.Globalization.CultureInfo.InvariantCulture);
            return L.TIn(lang, "w.al.line.Weight", ("kg", lang == "tr" ? kg.Replace('.', ',') : kg));
        }
        return L.TIn(lang, "w.al." + line.Key) + ": " + L.TIn(lang, $"w.al.{line.Key}.{line.Index}");
    }

    public static IEnumerable<object?[]> StatusRows(Study study, Func<string, string> tx)
    {
        if (study.Status.Length > 0) yield return new object?[] { tx("x.s.status"), tx("status." + study.Status) };
        if (study.ApprovedBy.Length > 0) yield return new object?[] { tx("x.s.approvedBy"), study.ApprovedBy };
        if (study.ApprovedAt.Length > 0) yield return new object?[] { tx("x.s.approvedAt"), study.ApprovedAt };
        // Sayısı kural değişikliğiyle değişen onay (tarayıcı: statusRows)
        if (study.PriorApproval is not { } prior) yield break;
        if (prior.By.Length > 0) yield return new object?[] { tx("x.s.priorBy"), prior.By };
        if (prior.At.Length > 0) yield return new object?[] { tx("x.s.priorAt"), prior.At };
        yield return new object?[] { tx("x.s.priorTotal"), prior.Total is double v ? v : tx("prior.unknown") };
    }

    private static void Finish(XLWorkbook workbook, string path)
    {
        // double parametreler: (int, int) aşırı yüklemesi satır aralığı olarak yorumlanırdı.
        foreach (var sheet in workbook.Worksheets) sheet.ColumnsUsed().AdjustToContents(10d, 48d);
        workbook.SaveAs(path);
    }

    /// <summary>v2.5: ek videolar (ad ve operatör); yoksa satır yok.</summary>
    private static IEnumerable<(string Name, object? Value)> ExtraVideoRows(Study study, string lang) =>
        study.ExtraVideos.Select((v, i) => (L.TIn(lang, "x.s.extraVideo", ("n", i + 2)), (object?)(v.Name + (string.IsNullOrEmpty(v.Operator) ? "" : " · " + v.Operator))));

    /// <summary>İş örneklemesi raporu: Özet, kategori sonuçları, gözlemler, ayarlar (tarayıcıyla aynı).</summary>
    private static void WriteSampling(Study study, string path, string lang)
    {
        string Tx(string key) => L.TIn(lang, key);
        string[] Head(string key) => Tx(key).Split('|');
        using var workbook = new XLWorkbook();
        var r = Advanced.AnalyzeSampling(study);
        var summary = new List<object?[]>
        {
            new object?[] { Tx("x.s.name"), study.Name }, new object?[] { Tx("x.s.code"), study.Code },
            new object?[] { Tx("x.s.studyType"), Tx("studyType.sampling") }
        };
        summary.AddRange(StatusRows(study, Tx));
        foreach (var k in StudyRules.InfoFields.Where(study.Info.ContainsKey)) summary.Add(new object?[] { Tx("info." + k), study.Info[k] });
        summary.Add(new object?[] { Tx("x.o.n"), r.N });
        summary.Add(new object?[] { Tx("x.o.required"), r.Goal });
        summary.Add(new object?[] { Tx("x.s.confidence"), study.Settings.Confidence });
        summary.Add(new object?[] { Tx("x.s.sampleError"), r.Error });
        summary.Add(new object?[] { Tx("x.o.z"), r.Z });
        if (r.ByClass != null)
            foreach (var c in new[] { "VA", "SVA", "NVA", "" }.Where(c => r.ByClass[c] > 0))
                summary.Add(new object?[] { Tx("x.o.share") + " " + (c.Length > 0 ? c : Tx("x.o.noClass")), r.ByClass[c] });
        var sumSheet = Sheet(workbook, Tx("x.sheet.summary"), Head("x.summary"));
        for (int i = 0; i < summary.Count; i++) Row(sumSheet, i + 2, summary[i]);
        var results = Sheet(workbook, Tx("x.sheet.sampling"), Head("x.sampling"));
        for (int i = 0; i < r.Rows.Count; i++)
        {
            var x = r.Rows[i];
            Row(results, i + 2, x.Category, x.Classification, x.Count, x.Share, x.Low, x.High, x.Required);
        }
        bool many = study.ExtraVideos.Count > 0;
        var samples = Sheet(workbook, Tx("x.sheet.samples"), many ? Head("x.samples").Append(Tx("x.rawVideo")).ToArray() : Head("x.samples"));
        var cls = study.Categories.GroupBy(c => c.Name).ToDictionary(g => g.Key, g => g.First().Classification);
        int line = 2;
        foreach (var x in study.Samples.OrderBy(x => x.AtMs))
        {
            long at = x.AtMs ?? 0, local = StudyRules.LocalMs(at);
            var values = new List<object?> { local, local / 1000d, x.Category, cls.GetValueOrDefault(x.Category) ?? "", x.Note ?? "" };
            if (many) values.Add(StudyRules.ClipOf(at) + 1);
            Row(samples, line++, values.ToArray());
        }
        string version = typeof(StudyExport).Assembly.GetName().Version?.ToString(3) ?? "";
        var config = Sheet(workbook, Tx("x.sheet.settings"), Head("x.settings"));
        var info = new (string, object?)[]
        {
            (Tx("x.s.name"), study.Name), (Tx("x.s.code"), study.Code), (Tx("x.s.video"), study.VideoLabel),
        }.Concat(study.OriginalVideoName.Length > 0 ? new (string, object?)[] { (Tx("x.s.originalVideo"), study.OriginalVideoName) } : Array.Empty<(string, object?)>())
        .Concat(ExtraVideoRows(study, lang))
        .Concat(new (string, object?)[]
        {
            (Tx("x.s.confidence"), study.Settings.Confidence), (Tx("x.s.sampleError"), r.Error),
            (Tx("x.s.exported"), lang == "tr" ? DateTime.Now.ToString("dd.MM.yyyy HH:mm") : DateTime.Now.ToString("yyyy-MM-dd HH:mm")),
            (Tx("x.s.version"), $"{version} ({Tx("x.s.edition")})")
        }).ToArray();
        for (int i = 0; i < info.Length; i++) Row(config, i + 2, info[i].Item1, info[i].Item2);
        Finish(workbook, path);
    }

    private static void Header(IXLRange header)
    {
        header.Style.Font.Bold = true;
        header.Style.Font.FontColor = XLColor.White;
        header.Style.Fill.BackgroundColor = XLColor.FromHtml("#17364A");
    }

    private static IXLWorksheet Sheet(XLWorkbook workbook, string name, params string[] headers)
    {
        var sheet = workbook.AddWorksheet(name);
        Row(sheet, 1, headers);
        Header(sheet.Range(1, 1, 1, headers.Length));
        sheet.SheetView.FreezeRows(1);
        return sheet;
    }

    private static void Row(IXLWorksheet sheet, int row, params object?[] values)
    {
        for (int i = 0; i < values.Length; i++)
        {
            var cell = sheet.Cell(row, i + 1);
            switch (values[i])
            {
                case string text: cell.Value = text; break;
                case int integer: cell.Value = integer; break;
                case long integer: cell.Value = (double)integer; break;
                case double number:
                    cell.Value = number;
                    cell.Style.NumberFormat.Format = "0.000";
                    break;
            }
        }
    }
}
