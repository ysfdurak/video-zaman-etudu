using System.IO;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using ClosedXML.Excel;

namespace VideoZamanEtudu;

/// <summary>
/// Öz-deneme (GitHub Actions'ta Windows'ta çalışır): pencereyi iki dilde kurar, demo etüdünü açar,
/// adım, ayar, tolerans kalemi, takt, adım temposu, süzgeç, Excel, yedek ve karşılaştırma yollarını çalıştırır
/// ve her bölümün ekran görüntüsünü PNG olarak kaydeder. Yerel kayıt geçici bir klasördedir; kullanıcı verisine dokunmaz.
/// </summary>
internal static class SelfTest
{
    private static readonly List<string> Log = new();
    private static int fail;

    public static int Run(string demoDirectory, string outDirectory)
    {
        Directory.CreateDirectory(outDirectory);
        string store = Path.Combine(Path.GetTempPath(), "vz-oz-deneme-" + Guid.NewGuid().ToString("N"));
        MainWindow.TestStoreDirectory = store;
        MainWindow.TestDemoDirectory = Path.GetFullPath(demoDirectory);
        MainWindow.TestLog = text => Log.Add("  " + text);
        try
        {
            foreach (var lang in new[] { "tr", "en" }) Language(lang, outDirectory);
        }
        catch (Exception error)
        {
            Fail("beklenmeyen hata: " + error);
        }
        finally
        {
            File.WriteAllLines(Path.Combine(outDirectory, "oz-deneme.txt"), Log);
            try { Directory.Delete(store, true); } catch (IOException) { }
        }
        Console.WriteLine(string.Join(Environment.NewLine, Log));
        return fail == 0 ? 0 : 1;
    }

    private static void Check(string name, bool ok, string detail = "")
    {
        Log.Add((ok ? "GEÇTİ " : "KALDI ") + name + (detail.Length > 0 ? $"  [{detail}]" : ""));
        if (!ok) fail++;
    }
    private static void Fail(string text) { Log.Add("KALDI " + text); fail++; }

    private static void Pump(int ms = 300)
    {
        var until = DateTime.Now.AddMilliseconds(ms);
        do
        {
            var frame = new DispatcherFrame();
            Dispatcher.CurrentDispatcher.BeginInvoke(DispatcherPriority.Background, new Action(() => frame.Continue = false));
            Dispatcher.PushFrame(frame);
            Thread.Sleep(15);
        } while (DateTime.Now < until);
    }

    private static void Shot(FrameworkElement element, string path)
    {
        element.UpdateLayout();
        int w = (int)Math.Ceiling(element.ActualWidth), h = (int)Math.Ceiling(element.ActualHeight);
        if (w <= 0 || h <= 0) { Fail("ekran görüntüsü boş: " + Path.GetFileName(path)); return; }
        var visual = new DrawingVisual();
        using (var dc = visual.RenderOpen())
        {
            dc.DrawRectangle(new SolidColorBrush(Color.FromRgb(0xF0, 0xF4, 0xF8)), null, new Rect(0, 0, w, h));
            dc.DrawRectangle(new VisualBrush(element) { Stretch = Stretch.None, AlignmentX = AlignmentX.Left, AlignmentY = AlignmentY.Top }, null, new Rect(0, 0, w, h));
        }
        var bitmap = new RenderTargetBitmap(w, h, 96, 96, PixelFormats.Pbgra32);
        bitmap.Render(visual);
        var encoder = new PngBitmapEncoder();
        encoder.Frames.Add(BitmapFrame.Create(bitmap));
        using var file = File.Create(path);
        encoder.Save(file);
    }

    /// <summary>Kaydırılan sayfanın tamamı: ScrollViewer içeriği tam boyutuyla çizilir.</summary>
    private static FrameworkElement Full(FrameworkElement tab) =>
        tab is System.Windows.Controls.ScrollViewer { Content: FrameworkElement content } ? content : tab;

    /// <summary>Yeni sürüm şeridi: izinsiz ağa çıkmaz, haftada bir bakar, atlananı sormaz, kurum kapatabilir.</summary>
    private static void UpdateBar(MainWindow window, string lang, string outDirectory)
    {
        int asked = 0;
        string? tag = "v99.1.0";
        MainWindow.ReadLatestTag = () => { asked++; return tag == "hata" ? throw new System.Net.Http.HttpRequestException() : Task.FromResult(tag); };
        MainWindow.TestUpdates = new();
        window.TestUpdateStart(); Pump(50);
        Check("güncelleme: önce sorar, izinsiz ağa çıkmaz", asked == 0 && window.TestUpdateBar == L.T("up.ask"), window.TestUpdateBar);
        Shot((FrameworkElement)window.Content, Path.Combine(outDirectory, $"{lang}-0-guncelleme-soru.png"));
        window.TestUpdateButton("up.no"); Pump(50);
        window.TestUpdateStart(); Pump(50);
        Check("güncelleme: Hayır denince bir daha sormaz ve bakmaz", asked == 0 && window.TestUpdateBar == "" && MainWindow.TestUpdates.Allowed == false);
        MainWindow.TestUpdates = new();
        window.TestUpdateStart(); Pump(50);
        window.TestUpdateButton("up.yes"); Pump(100);
        Check("güncelleme: Evet denince bakar, yeni sürümü yazar", asked == 1 && window.TestUpdateBar.Contains("99.1.0"), window.TestUpdateBar);
        Shot((FrameworkElement)window.Content, Path.Combine(outDirectory, $"{lang}-0-guncelleme-yeni.png"));
        window.TestUpdateButton("up.skip"); Pump(50);
        window.TestUpdateStart(); Pump(50);
        Check("güncelleme: aynı hafta yeniden bakmaz", asked == 1 && window.TestUpdateBar == "");
        MainWindow.TestUpdates = MainWindow.TestUpdates with { Last = DateTime.Now.AddDays(-UpdateRules.IntervalDays).ToString("O") };
        window.TestUpdateStart(); Pump(50);
        Check("güncelleme: süre dolunca bakar, atlanan sürümü söylemez", asked == 2 && window.TestUpdateBar == "");
        window.TestUpdateManual(); Pump(50);
        Check("güncelleme: elle bakınca atlanan sürüm de yazar", window.TestUpdateBar.Contains("99.1.0"));
        tag = "v0.0.1"; window.TestUpdateManual(); Pump(50);
        Check("güncelleme: güncelse söyler", window.TestUpdateBar.StartsWith(L.T("up.current").Split('(')[0]), window.TestUpdateBar);
        window.TestUpdateButton("up.weeklyOff"); Pump(50);
        Check("güncelleme: haftalık denetim kapatılır", MainWindow.TestUpdates.Allowed == false);
        tag = "hata"; window.TestUpdateManual(); Pump(50);
        Check("güncelleme: internet yoksa anlaşılır ileti", window.TestUpdateBar == L.T("up.failed"), window.TestUpdateBar);
        window.TestUpdateButton("up.close"); Pump(50);
        var org = Path.Combine(MainWindow.TestStoreDirectory!, "guncelleme.json");
        File.WriteAllText(org, "{ \"kapali\": true }");
        Check("güncelleme: kurum ayarı kapatır", MainWindow.TestUpdatesOff);
        File.Delete(org);
    }

    private static void Language(string lang, string outDirectory)
    {
        Log.Add($"== {lang} ==");
        L.Use(lang);
        var window = new MainWindow { Width = 1440, Height = 900, WindowStartupLocation = WindowStartupLocation.Manual, Left = 0, Top = 0 };
        window.Show();
        Pump(600);
        Check("pencere açılır, başlık dilde", window.Title == L.T("app.title"), window.Title);
        Shot((FrameworkElement)window.Content, Path.Combine(outDirectory, $"{lang}-0-calismalar.png"));
        var before = Log.Count;
        window.TestShowFeedback();
        var fb = Log.Skip(before).FirstOrDefault(x => x.Contains("feedback")) ?? "";
        Check("Geri bildirim ver: veri göndermeden e-posta bağlantısı, dile göre adres",
            fb.Contains("mailto:" + (lang == "en" ? "contact" : "iletisim") + "@ysfdurak.com"), fb.Trim());

        UpdateBar(window, lang, outDirectory);

        window.TestOpenDemo();
        for (int i = 0; i < 40 && !window.TestReady; i++) Pump(150);
        Pump(400);
        var study = window.TestCurrent;
        Check("demo etüdü açılır", study is { Code: "DEMO-01" }, study?.Name ?? "yok");
        var real = StudyTransfer.Import(Path.Combine(MainWindow.TestDemoDirectory!, lang == "tr" ? "gercek-etiketleme-etudu.vzetud" : "real-labelling-study.vzetud"));
        Check("gerçek videolu demo paketi içe alınır, videosu demo klasöründe", real.Code == "DEMO-02" && real.Observations.Count == 9
            && File.Exists(Path.Combine(MainWindow.TestDemoDirectory!, "gercek-etiketleme.mp4")), real.Name);
        Check("kaldığın yer videonun sonuysa biraz önceye konur", MainWindow.ResumeTarget(35000, 35000) == 34750 && MainWindow.ResumeTarget(12000, 35000) == 12000 && MainWindow.ResumeTarget(100, 50) == 0,
            $"{MainWindow.ResumeTarget(35000, 35000)}");
        if (study is null) { window.Close(); return; }
        Check("adım listesi ölçümlerden çıkar (6 adım)", window.TestStepChips == 6, window.TestStepChips.ToString());
        Check("kaldığı yerden: sıradaki kayıt ilk adım, çevrim 4", window.TestNow == L.T("now.value", ("step", study.Steps[0].Name), ("cycle", 4)), window.TestNow);
        Log.Add("  video hazır: " + window.TestReady + " · durum: " + window.TestStatus);
        if (window.TestReady)
            Check("devam iletisi", window.TestStatus.Contains(L.Clock(35000)), window.TestStatus);
        Check("kayıt tablosu 14 satır", window.TestObservationRows == 14, window.TestObservationRows.ToString());
        Check("v2.2.1 adım düğmesinde yeterlilik göstergesi (3/21)", window.TestChip(1).Contains("3/21"), window.TestChip(1));
        window.TestKey(System.Windows.Input.Key.X);
        Check("v2.2.1 X kısayolu kaybı işaretler", window.TestExcludedNext);
        window.TestKey(System.Windows.Input.Key.X);
        Check("v2.4 açılışta eşzamanlı işareti korunur", study.Steps.Count(x => x.Concurrent == true) == 1);
        window.TestShowRecords();
        Pump(200);
        window.TestFilterStep(study.Steps[1].Name);
        Pump();
        Check("süzgeç: yalnız seçili adım", window.TestObservationRows == 3, window.TestObservationRows.ToString());
        window.TestFilterStep(L.T("filter.all"));
        window.TestSelectFirstRow();
        Pump();
        Check("kayıt seçilince düzenleyici açılır", window.TestRowEditorVisible);
        window.TestSelectStep(2);
        Check("adım seçimi", window.TestNow.StartsWith(study.Steps[2].Name), window.TestNow);
        window.TestAddStep(lang == "tr" ? "Forklift bekleme" : "Forklift wait");
        Check("yeni adım eklenir ve seçilir", window.TestStepChips == 7 && window.TestNow.StartsWith(lang == "tr" ? "Forklift" : "Forklift"), window.TestNow);
        Shot((FrameworkElement)window.Content, Path.Combine(outDirectory, $"{lang}-1-olcum.png"));

        // v2.2: Hazırlık sekmesi ve kapsam
        Check("v2.2 demo ölçüm sekmesinde açılır", window.TestSelectedTab == 2, window.TestSelectedTab.ToString());
        window.TestSelectTab(1);
        Pump(300);
        Check("v2.2 Hazırlık adım tablosu (7 adım)", window.TestStepTableRows == 7, window.TestStepTableRows.ToString());
        Check("v2.4 demo yalnız temel alanlarla açılır", !window.TestImproveVisible && study.Modules is { Count: 0 });
        window.TestSetupMore();
        window.TestModules("Balance");
        window.TestModules();
        Check("v2.2 araç seçilmezse İyileştirme gizli", !window.TestImproveVisible && study.Modules is { Count: 0 });
        window.TestModules("Balance", "Work", "Ideas", "Cards");
        Check("v2.2 araçlar yeniden açılır", window.TestImproveVisible && study.Modules is { Count: 4 });
        Shot(Full(window.TestTab(1)), Path.Combine(outDirectory, $"{lang}-7-hazirlik.png"));

        window.TestSelectTab(3);
        Pump(500);
        window.TestSettings(5, 4, 20);
        Pump(300);
        Check("tolerans kalemleri toplanır", study.Settings.Allowance == 9 && study.AllowanceParts.Count == 2, window.TestAllowance + " " + window.TestSettingsError);
        Check("takt kaydedilir", study.Takt == 20);
        Check("v2.4 ilk kart standart süre ve ön sonuç uyarısı", window.TestCards()[0].Label == L.T("summary.total") && window.TestCards()[0].Details.Contains(L.T("w.summary.few")), string.Join(" | ", window.TestCards()[0].Details));
        window.TestStepPace(study.Steps[1].Name, 95);
        Check("adım temposu kaydedilir", study.StepPace.TryGetValue(study.Steps[1].Name, out var sp) && sp == 95);
        Pump(300);
        Check("adım tablosu 6 satır", window.TestResultRows == 6, window.TestResultRows.ToString());
        window.TestOpenResult(study.Steps[3].Name);
        Pump(200);
        Check("v2.2.1 adım tablosundan kayda gitme", window.TestSelectedTab == 2 && window.TestFilterStepValue == study.Steps[3].Name, window.TestFilterStepValue);
        window.TestFilterStep(L.T("filter.all"));
        window.TestSelectTab(3);
        Pump(300);
        Check("özet kartları (standart, kapasite, takt, yeterlilik, çevrim, dağılım)", window.TestSummaryCards == 6, window.TestSummaryCards.ToString());
        Check("iki grafik", window.TestCharts == 2, window.TestCharts.ToString());
        var cards = window.TestCards();
        // C19: kayıp Bekleme sınıf kartının altında ayrıca yazılır (demoda 2 sn)
        var classCard = cards.FirstOrDefault(c => c.Label == L.T("summary.classes"));
        Check("C19 sınıf kartında kayıp süre", classCard.Details?.Any(d => d.Contains(L.Seconds(2)) && d.Contains(study.Steps[4].Name)) == true,
            string.Join(" | ", classCard.Details ?? Array.Empty<string>()));
        // C47/C48: demo etüdünde bitiş anları ve etüt bilgileri dolu
        Check("C47/C48 demo bitiş anları ve etüt bilgileri dolu", study.Steps.Take(6).All(x => !string.IsNullOrWhiteSpace(x.Note)) && StudyRules.InfoFields.All(k => study.Info.ContainsKey(k)),
            string.Join(",", study.Info.Keys));
        Check("standart süre kartında tolerans dökümü", cards.Count > 0 && cards[0].Details.Any(d => d.Contains(PrintReport.PartName("Personal") + " 5")), string.Join(" | ", cards.FirstOrDefault().Details ?? Array.Empty<string>()));
        // v2.2: durum ve onay; C11: Onaylayan adı olmadan onaylanmaz, alanın altında ileti çıkar
        window.TestStepField(2, "Type", "Wait"); // bekleme türü sonucu değiştirir (tempo uygulanmaz): onaydan önce
        window.TestStatus_(2, "");
        Pump(200);
        Check("C11 adsız onay reddedilir, alan iletisi", study.Status != "approved" && window.TestApprovalError == L.T("approval.needName"),
            $"{study.Status}/{window.TestApprovalError}");
        var issues = StudyRules.ApprovalIssues(study);
        window.TestStatus_(2, "M. Yıldız");
        Pump(200);
        Check("v2.2 onay: durum, onaylayan, bugünün tarihi", study is { Status: "approved", ApprovedBy: "M. Yıldız" } && study.ApprovedAt == DateTime.Today.ToString("yyyy-MM-dd"),
            $"{study.Status}/{study.ApprovedBy}/{study.ApprovedAt}");
        Check("C11 yetersiz adımlar onaydan önce adıyla sorulur", issues.Count == 0 || Log.Any(l => l.Contains("SORU (evet)") && l.Contains(L.T("approval.confirm")) && issues.All(x => l.Contains(x.Step))),
            string.Join(", ", issues.Select(x => x.Step)));
        Check("v2.2 listede durum etiketi", window.TestStudyStatusLabel(study).StartsWith(L.T("status.approved") + " · M. Yıldız"), window.TestStudyStatusLabel(study));
        Shot(Full(window.TestTab(3)), Path.Combine(outDirectory, $"{lang}-2-analiz.png"));
        // Kural değişikliğiyle sayısı değişen onaylı etüt: listede ve Excel'de önceki onay
        var oldApproved = StudyRules.ReviewApproval(new Study { Name = "E", Code = "K", Status = "approved", ApprovedBy = "M. Yıldız", ApprovedAt = "2026-12-24", Updated = new DateTime(2026, 12, 26),
            Steps = new() { new StepDef { Name = "Pres", Type = "Machine" } }, Settings = new Settings { Allowance = 10, AllowanceMethod = "normal" },
            Observations = new() { new Observation { Step = "Pres", StartMs = 0, EndMs = 40000 } } });
        string priorText = window.TestStudyStatusLabel(oldApproved);
        Check("onaylı eski etüt: yeniden onay gerekir, önceki onay ve süre listede", priorText.StartsWith(L.T("status.reapprove")) && priorText.Contains("M. Yıldız") && priorText.Contains(L.Num3(44)), priorText);
        Check("onaylı eski etüt: Excel'de önceki onay", string.Join("|", StudyExport.StatusRows(oldApproved, k => L.TIn(lang, k)).Select(r => r[1])) == $"{L.TIn(lang, "status.reapprove")}|M. Yıldız|2026-12-24|44");

        // v2.1: kayıt temposu, tür/israf/fikir, otomatik dengeleme, standart iş, adım kartları
        window.TestRateRow(1, 105);
        window.TestStepField(1, "Type", "Walk");
        window.TestStepField(1, "Waste", "Motion");
        window.TestStepField(1, "Idea", lang == "tr" ? "rafı yaklaştır" : "move the shelf closer");
        Check("v2.1 tür, israf, fikir kaydedilir", study.Steps[1] is { Type: "Walk", Waste: "Motion", Idea: not null } && study.Steps[2].Type == "Wait");
        window.TestSelectTab(4);
        Pump(300);
        window.TestAutoBalance();
        Pump(300);
        Check("v2.4 otomatik dağıtımda eşzamanlı işareti korunur", study.Steps.Count(x => x.Concurrent == true) == 1);
        Check("v2.5.2 denge verimi + kaybı ekranda 100", MainWindow.TestSharesSum(window.TestBalanceSummary, 100), window.TestBalanceSummary);
        Check("v2.1 otomatik dengeleme: istasyonlar ve Yamazumi", study.Steps.Count(x => x.Station != null) >= 4 && window.TestYamazumi == 1, window.TestBalanceSummary);
        Check("v2.1 standart iş tablosu çizilir", window.TestWork == 1);
        Check("v2.1 iyileştirme listesi (fikir + NVA)", window.TestIdeas == 2, window.TestIdeas.ToString());
        Check("C19 kayıp NVA satırında ölçülen süre", window.TestIdeaContributions.Contains(L.T("ideas.loss", ("s", L.Seconds(2)))),
            string.Join(" | ", window.TestIdeaContributions));
        Check("v2.1 kayıt temposu tabloya yansır", Analysis.Steps(study).First(r => r.Step == study.Steps[1].Name).Rated == 1);
        window.TestLoadStory();
        Pump(500);
        Check("v2.1 adım kartlarında video kareleri", window.TestStoryImages >= 5, window.TestStoryImages.ToString());
        Pump(300);
        Shot(Full(window.TestTab(4)), Path.Combine(outDirectory, $"{lang}-4-ileri.png"));

        string xlsx = Path.Combine(outDirectory, $"{lang}-analiz.xlsx");
        StudyExport.Write(study, xlsx, lang);
        using (var book = new XLWorkbook(xlsx))
        {
            var names = book.Worksheets.Select(s => s.Name).ToList();
            Check("Excel: ilk sayfa Özet, v2.1 sayfaları sonda", names.Count == 10 && names.Contains(L.TIn(lang, "x.sheet.calc")) && names[0] == L.TIn(lang, "x.sheet.summary") && names.Contains(L.TIn(lang, "x.sheet.balance")), string.Join(", ", names));
            Check("Excel ham sayfada tempo sütunu", book.Worksheet(2).Row(1).CellsUsed().Any(c => c.GetString() == L.TIn(lang, "x.rating")));
            var sheet = book.Worksheet(1);
            var labels = sheet.Column(1).CellsUsed().Select(c => c.GetString()).ToList();
            Check("Excel özetinde tolerans kalemi ve takt", labels.Any(l => l.StartsWith(L.TIn(lang, "x.o.al"))) && labels.Contains(L.TIn(lang, "x.o.takt")), labels.Count.ToString());
            Check("v2.2 Excel özetinde etüt durumu", labels.Contains(L.TIn(lang, "x.s.status")) && labels.Contains(L.TIn(lang, "x.s.approvedBy")));
            Check("Excel ham sayfa başlığı dilde", book.Worksheet(2).Cell(1, 2).GetString() == L.TIn(lang, "x.raw").Split('|')[1]);
        }

        string zip = Path.Combine(outDirectory, $"{lang}-yedek.zip");
        var backup = StudyBackup.Write(window.TestStudies, zip);
        var plan = StudyBackup.Read(zip, window.TestStudies);
        Check("yedek: kayıtlı etütler ikinci kez eklenmez", backup.Count == window.TestStudies.Count && plan.Add.Count == 0 && plan.Same == backup.Count,
            $"{backup.Count}/{plan.Same}/{plan.Add.Count}");
        var plain = StudyTransfer.Import(Path.Combine(MainWindow.TestDemoDirectory!, lang == "tr" ? "sentetik-depo-etudu.vzetud" : "synthetic-warehouse-study.vzetud"));
        var cmp = StudyRules.Compare(plain, study);
        Check("önce/sonra: tolerans ve takt değişince fark hesaplanır", cmp.Diff is double d && d != 0, L.Num3(cmp.Diff));

        // C12 (kullanıcı kararı B): onaylı etütte standart süreyi etkileyen ilk değişiklikten önce bir kez sorulur.
        // Vazgeçilirse hiçbir şey değişmez; devam edilirse durum Taslak'a döner ve etüt notuna kayıt düşer.
        window.TestSelectTab(2);
        Pump(300);
        var row0 = study.Observations.OrderBy(o => o.StartMs).ThenBy(o => o.EndMs).First();
        bool ex0 = row0.Excluded;
        string note0 = study.Info.GetValueOrDefault("Note", "");
        string why = L.T("unapprove.reason.excluded");
        window.TestDecline.Add("unapprove");
        window.TestToggleExcluded(0);
        Pump(200);
        Check("C12 onaylı etütte değişiklikten önce sorulur; Vazgeç hiçbir şeyi değiştirmez",
            Log.Any(l => l.Contains("SORU (hayır)") && l.Contains(why)) && study.Status == "approved" && study.ApprovedBy == "M. Yıldız"
            && row0.Excluded == ex0 && study.Info.GetValueOrDefault("Note", "") == note0, $"{study.Status}/{row0.Excluded}");
        window.TestDecline.Clear();
        window.TestToggleExcluded(0);
        Pump(200);
        string entry = L.T("unapprove.entry", ("date", DateTime.Today.ToString(lang == "tr" ? "dd.MM.yyyy" : "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture)), ("by", "M. Yıldız"), ("reason", why));
        Check("C12 devam edilince onay kalkar: Taslak, onaylayan ve tarih boş, not etüt notunda",
            study is { Status: "", ApprovedBy: "", ApprovedAt: "" } && row0.Excluded != ex0 && study.Info.GetValueOrDefault("Note", "") == (note0.Length > 0 ? note0 + " | " : "") + entry
            && window.TestInfoNote == study.Info["Note"] && !window.TestApprovedNoteVisible, study.Info.GetValueOrDefault("Note", ""));
        int asked = Log.Count(l => l.Contains("SORU"));
        window.TestToggleExcluded(0);
        Pump(200);
        Check("C12 Taslak etütte ikinci değişiklikte yeniden sorulmaz", Log.Count(l => l.Contains("SORU")) == asked && row0.Excluded == ex0);
        string cx = Path.Combine(outDirectory, $"{lang}-onay-kaldirildi.xlsx");
        StudyExport.Write(study, cx, lang);
        using (var book = new XLWorkbook(cx))
        {
            var rows = book.Worksheet(1).RowsUsed().Select(r => (r.Cell(1).GetString(), r.Cell(2).GetString())).ToList();
            Check("C12 Excel özetinde onay kaldırma kaydı, onaylayan satırı yok",
                rows.Any(r => r.Item1 == L.TIn(lang, "info.Note") && r.Item2.EndsWith(entry)) && !rows.Any(r => r.Item1 == L.TIn(lang, "x.s.approvedBy")));
        }

        // v2.2: toplu kayıt düzenleme (Ctrl/Shift ile çoklu seçim)
        window.TestSelectTab(2);
        Pump(300);
        int editMax = StudyRules.EditableCycleMax(study.Observations), refused = Log.Count(l => l.Contains("UYARI"));
        window.TestBulk(2, "NVA", (editMax + 1).ToString());
        Check("v2.8.0 toplu düzeltmede uzak çevrim numarası alınmaz", Log.Count(l => l.Contains("UYARI")) == refused + 1 && study.Observations.All(o => o.Cycle < editMax), editMax.ToString());
        window.TestRowCycle(0, "9999");
        Check("v2.8.0 tek kaydı düzeltirken de alınmaz", Log.Count(l => l.Contains("UYARI")) == refused + 2 && study.Observations.All(o => o.Cycle < editMax));
        window.TestBulk(2, "NVA", editMax.ToString());
        Pump(200);
        var firstTwo = study.Observations.OrderBy(o => o.StartMs).ThenBy(o => o.EndMs).Take(2).ToList();
        Check("v2.2 toplu düzenleme: sınıf ve çevrim", firstTwo.All(o => o.Classification == "NVA" && o.Cycle == editMax) && window.TestBulkVisible,
            string.Join(",", firstTwo.Select(o => o.Classification + o.Cycle)));
        Shot((FrameworkElement)window.Content, Path.Combine(outDirectory, $"{lang}-8-toplu.png"));

        // v2.2: adımsız yeni etüt Hazırlık'ta açılır; adımlar başka etütten alınır
        var fresh = new Study
        {
            Name = lang == "tr" ? "Yeni hat" : "New line", Code = "YH-01", Modules = new(),
            Video = Path.Combine(MainWindow.TestDemoDirectory!, lang == "tr" ? "sentetik-depo-etudu.mp4" : "synthetic-warehouse-study.mp4")
        };
        window.TestOpenStudy(fresh);
        Pump(400);
        Check("v2.2 adımsız etüt Hazırlık sekmesinde, İyileştirme gizli", window.TestSelectedTab == 1 && !window.TestImproveVisible, window.TestSelectedTab.ToString());
        window.TestAddSetupStep("A1");
        window.TestAddSetupStep("A2");
        Check("v2.2.1 ölçümsüz etütte adım eklerken seçim ilk adımda kalır", window.TestNow.StartsWith("A1"), window.TestNow);
        Check("v2.2.1 ölçüm yokken yeterlilik kartı yok, tek ölçümde karar verilmez", window.TestCards().Count == 0);
        window.TestCurrent!.Steps.Clear();
        window.TestCopySteps(study, replace: false);
        Pump(200);
        Check("v2.2 adımlar başka etütten alınır (kare gelmez)", window.TestCurrent!.Steps.Count == study.Steps.Count && window.TestStepChips == study.Steps.Count
            && window.TestCurrent.Steps.All(x => x.FrameMs is null) && window.TestCurrent.Steps[1].Idea == study.Steps[1].Idea,
            window.TestCurrent.Steps.Count.ToString());

        // v2.1 iş örneklemesi
        var sampling = new Study
        {
            Name = lang == "tr" ? "Forklift kullanımı" : "Forklift use", Code = "IO-01", StudyType = "sampling",
            Video = Path.Combine(MainWindow.TestDemoDirectory!, lang == "tr" ? "sentetik-depo-etudu.mp4" : "synthetic-warehouse-study.mp4"),
            Categories = StudyRules.CleanCategories(new[] { new SampleCategory { Name = lang == "tr" ? "Yük taşıyor" : "Carrying", Classification = "VA" },
                new SampleCategory { Name = lang == "tr" ? "Boş gidiyor" : "Empty travel", Classification = "NVA" }, new SampleCategory { Name = lang == "tr" ? "Bekliyor" : "Waiting", Classification = "NVA" } })
        };
        Check("v2.5.1 listede gözlemsiz örnekleme", window.TestStudyState(sampling) == L.T("state.sampleEmpty"), window.TestStudyState(sampling));
        window.TestOpenStudy(sampling);
        for (int i = 0; i < 40 && !window.TestReady; i++) Pump(150);
        Check("örnekleme paneli açılır", window.TestSamplingVisible && window.TestStatus == L.T("s.ready"), window.TestStatus);
        long p0 = window.TestPosition;
        window.TestRecordSample(1);
        Check("v2.5.1 listede örnekleme gözlemle sayılır", Advanced.MeasureCount(window.TestCurrent!) == 1 && window.TestStudyState(window.TestCurrent!) == L.T("state.sampleNeed", ("k", 99)), window.TestStudyState(window.TestCurrent!));
        Check("v2.4 kategori seçilince sonraki ana geçer", window.TestPosition != p0, $"{p0} → {window.TestPosition}");
        window.TestUndoSample();
        Check("v2.4 geri alınca o ana döner", Math.Abs(window.TestPosition - p0) <= 1 && window.TestCurrent!.Samples.Count == 0, window.TestPosition.ToString());
        window.TestSampleAuto(2);
        window.TestSeek(0);
        window.TestNextMoment(2); window.TestRecordSample(0);
        window.TestNextMoment(5); window.TestRecordSample(2);
        window.TestNextMoment(5); window.TestRecordSample(0);
        window.TestNextMoment(5); window.TestRecordSample(1);
        window.TestUndoSample();
        window.TestRandomMoment();
        Check("örnekleme: 3 gözlem (biri geri alındı)", window.TestCurrent?.Samples.Count == 3, window.TestCurrent?.Samples.Count.ToString() ?? "");
        Pump(300);
        Shot((FrameworkElement)window.Content, Path.Combine(outDirectory, $"{lang}-5-ornekleme.png"));
        window.TestSelectTab(3);
        Pump(400);
        Check("örnekleme: İyileştirme sekmesi yok", !window.TestImproveVisible);
        Check("örnekleme analizi: 3 kategori, kartlar", window.TestSamplingRows == 3 && window.TestSamplingCards == 4, $"{window.TestSamplingRows}/{window.TestSamplingCards}");
        Shot(Full(window.TestTab(3)), Path.Combine(outDirectory, $"{lang}-6-ornekleme-analiz.png"));
        string sx = Path.Combine(outDirectory, $"{lang}-ornekleme.xlsx");
        StudyExport.Write(window.TestCurrent!, sx, lang);
        using (var book = new XLWorkbook(sx))
            Check("örnekleme Excel’i: 4 sayfa", book.Worksheets.Count == 4 && book.Worksheet(2).Name == L.TIn(lang, "x.sheet.sampling"));

        // v2.2.1: tek ölçümlü etütte "Tüm adımlar yeterli" denmez
        var single = new Study { Name = "Tek", Code = "T-1", Video = sampling.Video, Observations = { new Observation { StartMs = 0, EndMs = 2000, Step = "A", Cycle = 1 } } };
        window.TestOpenStudy(single);
        Pump(200);
        window.TestSelectTab(3);
        Pump(300);
        Check("v2.2.1 tek ölçümde yeterlilik kartı: karar verilemiyor", window.TestSufficiencyCard() == L.T("summary.undecided"), window.TestSufficiencyCard());

        // Eski kuralla kaydedilmiş etüt: yarım kalan son çevrim tekrarı düşürüyordu; açılınca eski ve yeni sonuç yazar, yalnız fark varsa
        var cut = new Study { Name = "Eski", Code = "E-1", Video = sampling.Video };
        long at = 0;
        void Do(string step, int cycle, int seconds) => cut.Observations.Add(new Observation { Step = step, Cycle = cycle, StartMs = at, EndMs = at += seconds * 1000L });
        for (int c = 1; c <= 2; c++) { Do("Koli al", c, 1); Do("Etiketle", c, 2); Do("Etiketle", c, 2); Do("Etiketle", c, 2); Do("Kapat", c, 3); }
        Do("Koli al", 3, 1); Do("Etiketle", 3, 2);
        window.TestOpenStudy(cut);
        Pump(200);
        Check("eski etüdün sonucu değiştiyse tek satır bilgi", window.TestResultNote.Contains(L.Num3(1 + 14 / 3d + 3)) && window.TestResultNote.Contains(L.Num3(10)), window.TestResultNote);
        Shot(Full(window.TestTab(2)), Path.Combine(outDirectory, $"{lang}-sonuc-degisti.png"));
        // Kaydı eksik adımda (5 çevrimin 2'si, sıra düzensiz) sonuç bölünmez, satırın yanındaki kutuya yazılan sıklık geçer
        var missing = new Study { Name = "Eksik kayıt", Code = "E-3", Video = sampling.Video };
        for (int c = 1, an = 0; c <= 5; c++)
            foreach (var (adim, sn) in c is 2 or 3 ? new[] { ("İş", 10) } : new[] { ("İş", 10), ("Kontrol", 20) }) missing.Observations.Add(new Observation { StartMs = an, EndMs = an += sn * 1000, Step = adim, Cycle = c });
        window.TestOpenStudy(missing);
        window.TestSelectTab(3);
        Pump(200);
        double? Total() => StudyRules.TotalStandard(Analysis.Steps(window.TestCurrent!)).Total;
        bool whole = window.TestSeen.Contains(L.T("seen.assumed", ("n", 5), ("m", 2))) && Math.Abs(Total()!.Value - 30) < 1e-9;
        window.TestSeenEvery(0, "2");
        Check("kaydı eksik iş bölünmez, kutusuna 2 yazılınca 20 sn", whole && Math.Abs(Total()!.Value - 20) < 1e-9 && window.TestSeen.Contains(L.T("seen.manual", ("d", "2"))), window.TestSeen);
        // Tek çevrimde üç kez ölçülen iş: satır çıkar, kutusuna 1 yazılınca 10 yerine 6 sn
        window.TestOpenStudy(new Study { Name = "Tek çevrim", Code = "E-4", Video = sampling.Video, Observations = { new Observation { StartMs = 0, EndMs = 4000, Step = "Koli al", Cycle = 1 },
            new Observation { StartMs = 4000, EndMs = 6000, Step = "Etiketle", Cycle = 1 }, new Observation { StartMs = 6000, EndMs = 8000, Step = "Etiketle", Cycle = 1 }, new Observation { StartMs = 8000, EndMs = 10000, Step = "Etiketle", Cycle = 1 } } });
        window.TestSelectTab(3);
        Pump(200);
        bool uc = window.TestSeen.Contains(L.T("times.single", ("k", 3))) && Math.Abs(Total()!.Value - 10) < 1e-9;
        window.TestSeenEvery(0, "1");
        Check("tek çevrimde üç kez ölçülen iş söylenir, kutusuna 1 yazılınca 6 sn", uc && Math.Abs(Total()!.Value - 6) < 1e-9 && window.TestSeen.Contains(L.T("times.singleSet", ("k", 1))), window.TestSeen);
        window.TestOpenStudy(new Study { Name = "Farksız", Code = "E-2", Video = sampling.Video, Observations = { new Observation { StartMs = 0, EndMs = 2000, Step = "A", Cycle = 1 } } });
        Pump(200);
        Check("sonucu değişmeyen etütte bilgi yok", window.TestResultNote == "", window.TestResultNote);

        FirstUse(window, lang, outDirectory);

        window.TestSelectTab(0);
        Pump(300);
        Shot((FrameworkElement)window.Content, Path.Combine(outDirectory, $"{lang}-3-liste.png"));
        window.Close();
        Pump(200);
    }

    /// <summary>
    /// Oynatıcı (VideoOynatici): tarayıcı bileşeniyle açılır, konum doğru, oynatma ilerler, bozuk dosya sonsuza dek
    /// "açılıyor" yazısında kalmaz, ardından sağlam dosya yeniden açılır, adım kareleri siyah değildir.
    /// </summary>
    private static void TestPlayer(MainWindow window, string lang, string video)
    {
        Check("oynatıcı: tarayıcı bileşeni kullanılıyor", window.TestVideoEngine == "web", window.TestVideoEngine);
        window.TestSeek(5000);
        Pump(600);
        Check("oynatıcı: gidilen konum korunur", Math.Abs(window.TestVideoClock - 5000) < 1, window.TestVideoClock.ToString("0.0"));
        window.TestPlay();
        double from = window.TestVideoClock;
        var watch = System.Diagnostics.Stopwatch.StartNew();
        Pump(1500);
        double moved = window.TestVideoClock - from, real = watch.Elapsed.TotalMilliseconds;
        window.TestPause();
        Check("oynatıcı: oynatınca gerçek hızla ilerler", moved > real * 0.6 && moved < real * 1.1, $"{moved:0} / {real:0} ms");
        Pump(300);
        double stopped = window.TestVideoClock;
        Pump(400);
        Check("oynatıcı: duraklatınca durur", Math.Abs(window.TestVideoClock - stopped) < 1, $"{stopped:0} · {window.TestVideoClock:0}");
        string broken = Path.Combine(Path.GetTempPath(), $"bozuk-{lang}.mp4");
        File.WriteAllBytes(broken, new byte[4096]);
        window.TestRelink(broken);
        string opening = L.T("status.opening");
        for (int i = 0; i < 200 && window.TestStatus == opening; i++) Pump(150);
        Check("oynatıcı: bozuk dosyada açılamadı iletisi çıkar", !window.TestReady && window.TestStatus.StartsWith(L.T("status.videoError")), window.TestStatus);
        window.TestRelink(video);
        for (int i = 0; i < 80 && !window.TestReady; i++) Pump(150);
        Check("oynatıcı: bozuk dosyadan sonra sağlam video açılır", window.TestReady && window.TestVideoWidth > 0, window.TestStatus);

        var probe = new Study { Name = "K", Code = "K-1", Video = video, Observations = { new Observation { StartMs = 0, EndMs = 2000, Step = "A", Cycle = 1 }, new Observation { StartMs = 7000, EndMs = 9000, Step = "B", Cycle = 1 } } };
        var frames = window.CaptureFrames(probe);
        var a = Bytes(frames["A"]);
        var b = Bytes(frames["B"]);
        Check("oynatıcı: adım kareleri siyah değil ve birbirinden farklı", a.Average(x => (double)x) > 5 && b.Average(x => (double)x) > 5 && a.Length == b.Length && a.Zip(b, (x, y) => Math.Abs(x - y)).Average() > 0.2,
            $"{a.Average(x => (double)x):0} · {b.Average(x => (double)x):0}");

        static byte[] Bytes(BitmapSource source)
        {
            var gray = new FormatConvertedBitmap(source, PixelFormats.Gray8, null, 0);
            var data = new byte[gray.PixelWidth * gray.PixelHeight];
            gray.CopyPixels(data, gray.PixelWidth, 0);
            return data;
        }
    }

    /// <summary>v2.4: hiç bilmeyen kullanıcının yolu: video seç, başlat, adım yaz, Başla, bitti, sonucu gör, tempo ve tolerans.</summary>
    private static void FirstUse(MainWindow window, string lang, string outDirectory)
    {
        string video = Path.Combine(MainWindow.TestDemoDirectory!, lang == "tr" ? "sentetik-depo-etudu.mp4" : "synthetic-warehouse-study.mp4");
        window.TestSelectTab(0);
        window.TestNew("standard", video);
        Pump(400);
        var s = window.TestCurrent;
        Check("v2.4 ad videodan, kod kendiliğinden", s is { Basis: "pending", Modules.Count: 0 } && s.Name == Path.GetFileNameWithoutExtension(video) && s.Code.StartsWith("E-"), $"{s?.Code} · {s?.Name}");
        if (s is null) return;
        window.TestGoMeasure();
        Check("v2.4 adımsız Ölçüme geç: ne yapılacağı yazar", window.TestSelectedTab == 1 && window.TestSetupError == L.T("w.setup.needStep"), window.TestSetupError);
        string a = lang == "tr" ? "Koliyi al" : "Pick up", b = lang == "tr" ? "Etiketle" : "Label";
        window.TestAddSetupStep(a);
        window.TestAddSetupStep(b);
        Pump(200);
        Shot((FrameworkElement)window.Content, Path.Combine(outDirectory, $"{lang}-9-tanim-sade.png"));
        window.TestGoMeasure();
        for (int i = 0; i < 40 && !window.TestReady; i++) Pump(150);
        Check("v2.4 adımlar yazılınca ölçüme geçer", window.TestSelectedTab == 2 && window.TestSetupError == "" && !window.TestStopVisible);
        // Video açılmazsa denemeler sessizce atlanmaz: Windows'ta video hiç açılmıyorken de yeşil kalırdı (22 Aralık 2026).
        Check("v2.4 demo videosu açılır ve görüntüsü var", window.TestReady && window.TestVideoWidth > 0, window.TestStatus);
        if (!window.TestReady) return;
        TestPlayer(window, lang, video);
        if (!window.TestReady) return;
        window.TestPlay();
        Pump(500);
        Check("v2.4 yalnız Oynat: ölçüm başlamadı uyarısı", window.TestStatus == L.T("w.status.watching"), window.TestStatus);
        window.TestPause();
        window.TestSeek(0);
        window.TestMeasure();
        Check("v2.4 Başla videoyu da oynatır, düğme biten adımı söyler", window.TestPlaying && window.TestMeasureLabel == L.T("w.measureStep", ("step", a)) && window.TestStopVisible, window.TestMeasureLabel);
        Pump(800);
        Shot((FrameworkElement)window.Content, Path.Combine(outDirectory, $"{lang}-10-olcum-sade.png"));
        long[] ends = { 2000, 5000, 7000, 10000 };
        foreach (var at in ends)
        {
            window.TestSeek(at);
            if (at == ends[0]) Check("v2.4 ölçerken çizgide gezinmek videoyu durdurur", !window.TestPlaying && window.TestPosition == at, window.TestPosition.ToString());
            window.TestMeasure();
        }
        Check("v2.4 dört kayıt, sıradaki çevrim 3", s.Observations.Count == 4 && window.TestNow == L.T("now.value", ("step", a), ("cycle", 3)), $"{s.Observations.Count} · {window.TestNow}");
        Check("v2.4 ilerleme satırı", window.TestProgress.StartsWith(L.T("w.progress.more", ("n", 2), ("min", 10))), window.TestProgress);
        window.TestSelectTab(3);
        Pump(400);
        var cards = window.TestCards();
        Check("v2.4 onaydan önce ortalama süre; kapasite yok; tolerans boş", cards[0].Label == L.T("w.summary.average") && cards.All(c => c.Label != L.T("summary.rate")) && window.TestAllowanceText == "" && window.TestBasisOpen, cards[0].Label);
        Shot(Full(window.TestTab(3)), Path.Combine(outDirectory, $"{lang}-11-tempo-tolerans.png"));
        Check("pay girilmedi hatırlatması: onay beklerken tek satır", window.TestMissing == L.T("al.missingPending"), window.TestMissing);
        window.TestSkip();
        Check("v2.4 Bilmiyorum: kutu kapanır, sonuç ortalama kalır", !window.TestBasisOpen && s.Basis == "pending" && window.TestCards()[0].Label == L.T("w.summary.average"));
        string px = Path.Combine(outDirectory, $"{lang}-onaysiz.xlsx");
        StudyExport.Write(s, px, lang);
        using (var book = new XLWorkbook(px))
        {
            var labels = book.Worksheet(1).Column(1).CellsUsed().Select(c => c.GetString()).ToList();
            Check("v2.4 Excel: onaysız sonuç standart süre diye yazılmaz", labels.Contains(L.TIn(lang, "w.x.average")) && !labels.Contains(L.TIn(lang, "x.o.total")) && !labels.Contains(L.TIn(lang, "x.o.rate")));
        }
        window.TestConfirm("");
        Check("pay boşken iş engellenmez: standart süre ve hatırlatma", s.Basis == "confirmed" && s.Settings.AllowanceEntered == false && window.TestMissing == L.T("al.missing") && window.TestCards()[0].Label == L.T("summary.total"), window.TestMissing);
        window.TestConfirm("0");
        Check("pay bilerek 0: hatırlatma yok", s.Settings.AllowanceEntered == true && window.TestMissing == "" && window.TestAllowanceText == "0", window.TestMissing);
        window.TestConfirm("12");
        Pump(200);
        cards = window.TestCards();
        Check("v2.4 onaydan sonra standart süre ve kapasite, ön sonuç uyarısı", s.Basis == "confirmed" && s.Settings.Allowance == 12 && cards[0].Label == L.T("summary.total")
            && cards[0].Details.Contains(L.T("w.summary.few")) && cards.Any(c => c.Label == L.T("summary.rate")) && !window.TestBasisOpen, $"{s.Basis}/{cards[0].Label}");
        Shot(Full(window.TestTab(3)), Path.Combine(outDirectory, $"{lang}-12-sonuc.png"));

        Overlap(window, lang, s, outDirectory);
        Parity(window, lang, outDirectory);
        ExpertUse(window, lang, outDirectory);

        window.TestSelectTab(0);
        window.TestNew("sampling", video);
        Pump(400);
        Check("v2.4 iş örneklemesinde üç hazır kategori", window.TestCurrent is { IsSampling: true, Basis: "" } q && string.Join("|", q.Categories.Select(c => c.Name)) == L.T("w.s.defaults"),
            string.Join(",", window.TestCurrent?.Categories.Select(c => c.Name) ?? Array.Empty<string>()));
        for (int i = 0; i < 40 && !window.TestReady; i++) Pump(150);
        window.TestSampleAuto(0);
        foreach (var k in new[] { 0, 2, 0, 1 }) window.TestRecordSample(k);
        Check("v2.4 dört seçim dört ayrı anda kaydedilir", window.TestCurrent!.Samples.Select(x => x.AtMs).Distinct().Count() == 4, window.TestStatus);
        Pump(200);
        Shot((FrameworkElement)window.Content, Path.Combine(outDirectory, $"{lang}-13-ornekleme-sade.png"));
        window.TestSelectTab(3);
        Pump(300);
        Check("v2.4 az gözlemde kesinlik iddiası yok", (window.TestSamplingText.Contains(L.T("w.s.few", ("min", 30), ("goal", 100)).Split('±')[0]) || window.TestSamplingText.Contains(L.T("w.s.fewSame", ("min", 30), ("goal", 100)))) && !window.TestSamplingText.Contains(L.T("w.s.sure").Split('(')[0]), window.TestSamplingText);
        Shot(Full(window.TestTab(3)), Path.Combine(outDirectory, $"{lang}-14-ornekleme-sonuc.png"));
        window.TestSelectTab(0);
        window.TestNew("balance", video);
        Pump(200);
        Check("v2.4 Hat dengeleme yalnız Yamazumi'yi açar, kod artar", window.TestCurrent is { Modules: ["Balance"] } w && w.Code != s.Code && window.TestImproveVisible, window.TestCurrent?.Code ?? "");
    }

    /// <summary>v2.8.0: tarayıcıda olup Windows'ta olmayanlar — iki gözlemci, gözlem ayrıntısı, içe almada seçim.</summary>
    private static void Parity(MainWindow window, string lang, string outDirectory)
    {
        var (summary, rows, definitions, root) = window.TestObservers(demo: true);
        Check("v2.8.0 iki gözlemci: demo ölçümünde ilk adım bitişte ayrışır", rows.Count >= 5 && rows[0].Status == "⚠ " + string.Join(", ", new[] { "end", "duration" }.Select(x => L.T("obs.reason." + x)))
            && rows[0].End == L.Num3(0.7) && summary.Contains(L.Num3(0.5)), summary + " | " + string.Join("; ", rows.Select(r => $"{r.Step} {r.End} {r.Status}")));
        Check("v2.8.0 iki gözlemci: tanımlar farklı olduğu yazılır", definitions.Contains(L.T("obs.diffDef")) && definitions.Contains(L.T("obs.demoNote")), definitions);
        root.Width = 940;
        root.Measure(new Size(940, double.PositiveInfinity));
        root.Arrange(new Rect(0, 0, 940, root.DesiredSize.Height));
        Shot(root, Path.Combine(outDirectory, $"{lang}-19-iki-gozlemci.png"));
        int count = window.TestStudies.Count;
        window.TestObservers(demo: true);
        Check("v2.8.0 demo ikinci kez eklenmez", window.TestStudies.Count == count);
        Check("v2.8.0 sınır genişleyince bitiş farkı sayılmaz", !window.TestObservers(demo: true, limit: L.Num(0.8)).Rows[0].Status.Contains(L.T("obs.reason.end")));

        // Yetersiz adımın gözlemleri
        window.TestOpenStudy(window.TestStudies.First(x => x.Code == "DEMO-01-B"));
        for (int i = 0; i < 40 && !window.TestReady; i++) Pump(150);
        window.TestSelectTab(3);
        Pump(300);
        var study = window.TestCurrent!;
        int bad = Analysis.Steps(study).Count(r => r.Sufficiency == "Yetersiz");
        Check("v2.8.0 yetersiz adımlar kartta düğme: ilk üçü ve gerisi", bad > 0 && window.TestNeedStepButtons == Math.Min(bad, 4), $"{window.TestNeedStepButtons}/{bad}");
        Shot(Full(window.TestTab(3)), Path.Combine(outDirectory, $"{lang}-20-yetersiz-adim.png"));
        string step = Analysis.Steps(study).First(r => r.Sufficiency == "Yetersiz").Step;
        var detail = window.TestStepDetail(step);
        Check("v2.8.0 gözlem ayrıntısı adımın bütün kayıtlarını listeler", detail?.Rows == study.Observations.Count(o => o.Step == step), detail?.Rows.ToString() ?? "yok");
        if (detail is { } shown)
        {
            shown.Root.Measure(new Size(600, double.PositiveInfinity));
            shown.Root.Arrange(new Rect(0, 0, 600, shown.Root.DesiredSize.Height));
            Shot(shown.Root, Path.Combine(outDirectory, $"{lang}-21-gozlem-ayrinti.png"));
        }
        window.TestOpenObservation(2);
        Pump(300);
        long expected = study.Observations.OrderBy(o => o.StartMs).ThenBy(o => o.EndMs).ElementAt(2).StartMs;
        Check("v2.8.0 gözlem videoda açılır", window.TestSelectedTab == 2 && Math.Abs(window.TestPosition - expected) <= 1, $"{window.TestSelectedTab} · {window.TestPosition}/{expected}");

        // Aynı kodlu paket: ikisini de tut / değiştir / vazgeç
        string package = Path.Combine(outDirectory, $"{lang}-ayni-kod.vzetud");
        study.Name += " *";
        StudyTransfer.Export(study, package);
        count = window.TestStudies.Count;
        window.TestDecline.Add("importDuplicate");
        window.TestImport(package);
        Check("v2.8.0 aynı kod: vazgeçince eklenmez", window.TestStudies.Count == count);
        window.TestDecline.Remove("importDuplicate");
        window.TestAlternate.Add("importDuplicate");
        var id = study.Id;
        window.TestImport(package);
        Check("v2.8.0 aynı kod: değiştirince sayı artmaz, kayıt yenilenir", window.TestStudies.Count == count && window.TestStudies.Single(x => x.Id == id).Name.EndsWith(" *") && window.TestCurrent?.Id == id, window.TestCurrent?.Name ?? "");
        window.TestAlternate.Remove("importDuplicate");
        string free = StudyRules.FreeCode("DEMO-01-B", window.TestStudies); // iki dilin turu aynı depoyu kullanır: ikincide (2) doludur
        window.TestImport(package);
        Check("v2.8.0 aynı kod: ikisi de tutulur, yeni kod boş sıradan", window.TestStudies.Count == count + 1 && window.TestCurrent?.Code == free && window.TestStudies.Count(x => x.Code == free) == 1, window.TestCurrent?.Code ?? "");
    }

    /// <summary>v2.7.5 (VZE-02): üst üste kayıt sorulur, kaydın başlangıç ve bitişi düzeltilir (tarayıcı: e2e C7 ve C8).</summary>
    private static void Overlap(MainWindow window, string lang, Study s, string outDirectory)
    {
        int Asked() => Log.Count(l => l.Contains("SORU"));
        window.TestSelectTab(2);
        window.TestKey(System.Windows.Input.Key.Escape);
        window.TestPause();
        Pump(200);
        int count = s.Observations.Count, asked = Asked();
        long last = s.Observations.Max(o => o.EndMs);
        window.TestDecline.Add("overlapStart");
        window.TestSeek(1000);
        window.TestMeasure();
        Check("v2.7.5 ölçülmüş kaydın içinden başlayınca sorulur; vazgeçince ölçüm başlamaz", Asked() == asked + 1 && !window.TestStopVisible && s.Observations.Count == count, window.TestStatus);
        window.TestDecline.Remove("overlapStart");
        window.TestAlternate.Add("overlapStart");
        window.TestMeasure();
        Check("v2.7.5 son kaydın sonuna gider, ölçüm başlamaz", window.TestPosition == last && !window.TestStopVisible, window.TestPosition.ToString());
        window.TestAlternate.Remove("overlapStart");

        // Kaydın başlangıcı düzeltilir: 2–5 sn olan kayıt 3 sn'den başlar, arada boşluk kalır
        window.TestRowTimes(1, lang == "tr" ? "3,000" : "3.000", "0:05");
        var second = s.Observations.OrderBy(o => o.StartMs).ElementAt(1);
        Check("v2.7.5 kaydın başlangıcı düzeltilir", second.StartMs == 3000 && second.EndMs == 5000 && s.Observations.Count == count, $"{second.StartMs}–{second.EndMs}");
        window.TestShowRecords();
        window.TestSelectRecord(1);
        Pump(300);
        Check("v2.7.5 seçilen kaydın başlangıcı alanda yazar", window.TestRowEditorVisible && window.TestRowStart == L.LocalClock(3000), window.TestRowStart);
        Check("v2.7.5 düzenleyici açıkken kayıt tablosu görünür", window.TestRecordsHeight >= 75, window.TestRecordsHeight.ToString("0"));
        Shot((FrameworkElement)window.Content, Path.Combine(outDirectory, $"{lang}-12b-kayit-duzelt.png"));
        int warned = Log.Count(l => l.Contains("UYARI"));
        window.TestRowTimes(1, "6", "5");
        window.TestRowTimes(1, "abc", "5");
        window.TestRowTimes(1, "3", "99:00");
        Check("v2.7.5 geçersiz konum alınmaz: bitiş önce, metin, videodan sonra", second.StartMs == 3000 && second.EndMs == 5000 && Log.Count(l => l.Contains("UYARI")) == warned + 3, $"{second.StartMs}–{second.EndMs}");

        // Boşlukta başlayan ölçüm sonraki kaydın içine uzarsa sorulur
        asked = Asked();
        window.TestSeek(2000);
        window.TestMeasure();
        window.TestDecline.Add("overlapEnd");
        window.TestSeek(4000);
        window.TestMeasure();
        Check("v2.7.5 kayıt ölçülmüş kaydın içine uzayınca sorulur; vazgeçince eklenmez, ölçüm sürer", Asked() == asked + 1 && s.Observations.Count == count && window.TestStopVisible, $"{Asked() - asked} · {s.Observations.Count}");
        window.TestDecline.Remove("overlapEnd");
        window.TestMeasure();
        Check("v2.7.5 yine de ekle: kayıt eklenir", s.Observations.Count == count + 1 && s.Observations.Any(o => o.StartMs == 2000 && o.EndMs == 4000), s.Observations.Count.ToString());
        window.TestKey(System.Windows.Input.Key.Escape);
    }

    /// <summary>v2.5: makine adımı, çevrim tablosu, kapsam, kayıp/hata, tolerans önerisi ve ikinci video (tarayıcı: e2e "v1.13" adımları).</summary>
    private static void ExpertUse(MainWindow window, string lang, string outDirectory)
    {
        string a = Path.Combine(MainWindow.TestDemoDirectory!, "sentetik-depo-etudu.mp4"), b = Path.Combine(MainWindow.TestDemoDirectory!, "synthetic-warehouse-study.mp4");
        void Ready() { for (int i = 0; i < 40 && !window.TestReady; i++) Pump(150); Pump(200); }
        window.TestSelectTab(0);
        window.TestNew("standard", a);
        Pump(300);
        if (window.TestCurrent is not Study s) { Fail("v2.5 etüt açılmadı"); return; }
        string load = lang == "tr" ? "Yükle" : "Load", press = lang == "tr" ? "Presle" : "Press";
        window.TestAddSetupStep(load);
        window.TestAddSetupStep(press);
        window.TestStepAdv(true);
        window.TestStepType(1, "Machine");
        Pump(200);
        Shot((FrameworkElement)window.Content, Path.Combine(outDirectory, $"{lang}-15-tanim-tur.png"));
        s.Info["Operator"] = "Ali";
        window.TestGoMeasure();
        Ready();
        Check("v2.5 demo videosu açılır", window.TestReady, window.TestStatus);
        if (!window.TestReady) return;
        void Take(params long[] at)
        {
            window.TestSeek(at[0]);
            window.TestMeasure();
            window.TestPause();
            foreach (var x in at.Skip(1)) { window.TestSeek(x); window.TestMeasure(); }
            window.TestKey(System.Windows.Input.Key.Escape);
        }
        Take(0, 2000, 5000, 7200, 10000);
        Check("v2.5 ilerlemede çevrim tablosu (5 sn → 200)", window.TestProgress.Contains(L.T("w.progress.table", ("n", 200))) && s.Observations.Count == 4, window.TestProgress);
        Check("v2.5 tek videoda video satırı gizli", !window.TestClipRowVisible);
        window.TestSelectTab(3);
        window.TestPace("110");
        // v2.6.1: ikinci sütun (tarayıcı: Web/tests/v28.test.mjs): 7 + 4 + ayakta 2 + 8 kg 3 = 16; zihinsel yük ve usandırıcılık sorusu yok
        window.TestAllowanceHelp(1, "8", personal: "");
        Check("kişisel ihtiyaç boşken oran yazılmaz, hatırlatılır", window.TestAllowanceNote == L.T("w.al.needPersonal") && s.AllowanceAnswers.Count == 0, window.TestAllowanceNote);
        window.TestAllowanceHelp(1, "8", personal: "7");
        Check("tolerans önerisi kalem kalem: yazılan %7 + kitaptaki tek sütun (%16), zihinsel yük ve usandırıcılık sorusu yok", window.TestAllowanceText == "16" && s.AllowanceAnswers.Count == 3 &&
            StudyRules.AllowanceBreakdown(s).Count == 4 && window.TestAllowanceLines.Split('\n').Length == 4 && !window.TestAllowanceHasMental, window.TestAllowanceLines + " | " + window.TestAllowanceResult);
        Pump(200);
        Shot(Full(window.TestTab(3)), Path.Combine(outDirectory, $"{lang}-16b-tolerans-uc-baslik.png"));
        window.TestAllowanceHelp(1, "8");
        Check("v2.5 tolerans önerisi doldurur ama onaylamaz (5 + 4 + 2 + 3)", window.TestAllowanceText == "14" && s.Basis == "pending" && s.Settings.Allowance == 14, window.TestAllowanceResult);
        Pump(200);
        Shot(Full(window.TestTab(3)), Path.Combine(outDirectory, $"{lang}-16-tolerans-oneri.png"));
        window.TestConfirm("14");
        var first = window.TestCards()[0];
        Check("v2.5 makine adımına tempo ve tolerans uygulanmaz (5,533 sn)", first.Value == L.Seconds(2.1 * 1.1 * 1.14 + 2.9) && window.TestCalcNote.Contains(L.T("w.machine.note", ("steps", press))), $"{first.Value} {string.Join(" | ", first.Details)}");
        string All() => string.Join(" | ", window.TestCards().SelectMany(c => c.Details));
        Check("v2.5 yeterlilik kapsamını söyler", All().Contains(L.T("w.scope", ("v", 1), ("o", 1))) && All().Contains(L.T("w.scope.more")), All());
        Check("tempo kutusunun altında sabit açıklama", window.TestPaceNote);
        window.TestMachineRate("5");
        Check("makine payı %5 yalnız makineye eklenir (5,678 sn)", window.TestCards()[0].Value == L.Seconds(2.1 * 1.1 * 1.14 + 2.9 * 1.05) && s.Settings.MachineRate == 5 && window.TestCalcNote.Contains(L.T("w.machine.withRate", ("m", "5"))), window.TestCards()[0].Value + " | " + All());
        Pump(200);
        Shot(Full(window.TestTab(3)), Path.Combine(outDirectory, $"{lang}-16c-makine-payi.png"));
        window.TestMachineRate("");
        Check("makine payı boşaltılınca 0 (5,533 sn)", window.TestCards()[0].Value == L.Seconds(2.1 * 1.1 * 1.14 + 2.9) && s.Settings.MachineRate is null, window.TestCards()[0].Value);
        Check("hesap adımları: iki adım ve toplam, kendi ara değerleriyle", window.TestCalc.Count == 3 && window.TestCalc[0].Base == L.Num3(2.1) && window.TestCalc[0].Standard == L.Num3(2.1 * 1.1 * 1.14) && window.TestCalc[2].Contribution == L.Num3(2.1 * 1.1 * 1.14 + 2.9), string.Join(" | ", window.TestCalc));
        window.TestStepTimes(load, "3");
        Check("çevrimde kaç kez elle yazılır (10,8 sn)", window.TestCards()[0].Value == L.Seconds(3 * 2.1 * 1.1 * 1.14 + 2.9) && s.StepTimes[load] == 3, window.TestCards()[0].Value);
        window.TestStepTimes(load, "");
        Check("boşaltılınca kayıtlardan sayılır", window.TestCards()[0].Value == L.Seconds(2.1 * 1.1 * 1.14 + 2.9) && s.StepTimes.Count == 0, window.TestCards()[0].Value);

        window.TestSelectTab(2);
        window.TestAddClip(b);
        Pump(200);
        Ready();
        Check("v2.5 ikinci video: ilk adımdan, yeni çevrimden", window.TestClip == 1 && window.TestClipRowVisible && window.TestNow == L.T("now.value", ("step", load), ("cycle", 3)), window.TestNow);
        window.TestClipOperator("Veli");
        Take(1000, 4000, 7000);
        Check("v2.5 ikinci videonun kayıtları kendi diliminde", s.Observations.Count == 6 && s.Observations.Skip(4).All(o => StudyRules.ClipOf(o.StartMs) == 1) && StudyRules.LocalMs(s.Observations[4].StartMs) == 1000, string.Join(",", s.Observations.Select(o => o.StartMs)));
        window.TestShowRecords();
        Pump(200);
        Shot((FrameworkElement)window.Content, Path.Combine(outDirectory, $"{lang}-17-iki-video.png"));
        window.TestSelectTab(3);
        Pump(200);
        Check("v2.5 videolara göre çevrim, 2 operatör", All().Contains(L.T("w.scope", ("v", 2), ("o", 2))) && window.TestCards().Any(c => c.Label == L.T("summary.videos") && c.Details.Count == 2), All());
        window.TestSelectTab(2);
        window.TestSelectRecord(1);
        Pump(200);
        Ready();
        Check("v2.5 ilk videonun kaydına tıklayınca o videoya geçer", window.TestClip == 0 && Math.Abs(window.TestPosition - 2000) <= 1, $"{window.TestClip} · {window.TestPosition}");
        window.TestMark(1, "unreliable");
        Check("süresi güvenilmez kayıt işaretlenir, ayrıca yazılır", s.Observations[1].Mark == "unreliable" && window.TestCards().Any(c => c.Details.Any(d => d == L.T("summary.unreliable", ("s", L.Seconds(3)), ("steps", press)))), All());
        window.TestMark(1, "error");
        Check("v2.5 hata hesaba girmez, ayrıca yazılır", s.Observations[1].Mark == "error" && window.TestCards().Any(c => c.Details.Any(d => d == L.T("summary.error", ("s", L.Seconds(3)), ("steps", press)))), All());
        Pump(200);
        Shot(Full(window.TestTab(3)), Path.Combine(outDirectory, $"{lang}-18-kapsam.png"));
        string px = Path.Combine(outDirectory, $"{lang}-iki-video.xlsx");
        StudyExport.Write(s, px, lang);
        using (var book = new XLWorkbook(px))
        {
            var raw = book.Worksheet(2);
            int col = raw.Row(1).LastCellUsed()!.Address.ColumnNumber;
            Check("v2.5 Excel: video sütunu, videoya göre konum", raw.Cell(1, col).GetString() == L.TIn(lang, "x.rawVideo") && raw.Cell(6, col).GetValue<int>() == 2 && raw.Cell(6, 3).GetValue<long>() == 1000);
        }
        Check("v2.5 pakette ek video var, bilgisayar yolu yok", System.Text.Encoding.UTF8.GetString(StudyTransfer.ExportBytes(s)) is var json && json.Contains("\"ExtraVideos\":[{\"Name\":\"synthetic-warehouse-study.mp4\",\"Operator\":\"Veli\"}]") && !json.Contains("\"Path\""));
    }
}
