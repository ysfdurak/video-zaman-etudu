using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace VideoZamanEtudu;

/// <summary>
/// v2.1 analiz bölümleri (tarayıcıdaki v1.8 ile aynı): dağılım ve aykırı değerler, hat dengeleme (Yamazumi),
/// standart iş kombinasyon tablosu, iyileştirme fikirleri, adım kartları ve iş örneklemesi sonuçları.
/// </summary>
public partial class MainWindow
{
    private readonly List<FrameworkElement> timeOnly = new();
    private readonly List<FrameworkElement> samplingOnly = new();
    private readonly TextBox sampleError = Ui.Input(70);
    private readonly StackPanel histBox = new();
    private readonly DataGrid outlierGrid = Ui.Table();
    private Button excludeOutliers = null!, undoOutliers = null!;
    private (Study Study, List<(Observation Row, string Mark, string Noted)> Rows)? outlierUndo;
    private readonly TextBlock balanceSummary = Ui.Text("", 13.5, true);
    private readonly TextBox balanceTakt = Ui.Input(90);
    private readonly StackPanel yamazumiBox = new();
    private readonly StackPanel balanceRows = new();
    private readonly StackPanel workBox = new();
    private readonly DataGrid ideasGrid = Ui.Table();
    private readonly WrapPanel storyPanel = new();
    private readonly StackPanel samplingBody = new();
    private readonly WrapPanel samplingSummary = new();
    private readonly StackPanel samplingChart = new();
    private readonly DataGrid samplingGrid = Ui.Table();

    private static string Sec(double? v) => L.Seconds(v);
    private static string StationLabel(string name) => System.Text.RegularExpressions.Regex.IsMatch(name, @"^\d+$") ? L.T("lb.station", ("n", name)) : name;
    private static string Pct0(double? v, int d = 1) => L.Pct(v, d);
    /// <summary>Denge verimi ve kaybı: yuvarlanmış hâliyle de toplamı 100.</summary>
    private static double[] BalanceShares(BalanceResult b) => StudyRules.RoundShares(new[] { b.Efficiency ?? 0, b.Loss ?? 0 }, 1);
    private static string AxisFormat(double v) => v.ToString(v < 10 ? "0.#" : "0", L.Culture);

    /// <summary>Dağılım ve aykırılar (Analiz alt sekmesi). v2.2: yalın araçlar İyileştirme sekmesinde ayrı ayrı.</summary>
    private UIElement BuildDistSection()
    {
        Ui.Columns(outlierGrid, (L.T("th.r.step"), "Step", false), (L.T("th.c.cycle"), "Cycle", true), (L.T("th.start"), "Start", true),
            (L.T("th.duration"), "Duration", true), (L.T("th.o.range"), "Range", true));
        outlierGrid.MaxHeight = 220;
        outlierGrid.MouseDoubleClick += (_, _) => Guard(() =>
        {
            if (outlierGrid.SelectedItem is not OutlierRow row) return;
            ShowRecords();
            SelectRow(row.Source);
            if (ready || StudyRules.ClipOf(row.Source.StartMs) != clip) Seek(row.Source.StartMs);
            RefreshObservations();
        });
        excludeOutliers = Btn("btn.excludeOutliers", ExcludeOutliers);
        undoOutliers = Btn("btn.undoOutliers", UndoOutliers);
        Ui.Columns(ideasGrid, (L.T("th.r.step"), "Step", false), (L.T("th.class"), "Class", false), (L.T("field.waste"), "Waste", false),
            (L.T("field.idea"), "Idea", false), (L.T("th.r.contribution"), "Contribution", true), (L.T("th.share"), "Share", true));
        ideasGrid.MaxHeight = 240;
        ideasGrid.ColumnWidth = new DataGridLength(1, DataGridLengthUnitType.Star);
        outlierGrid.ColumnWidth = new DataGridLength(1, DataGridLengthUnitType.Star);
        storyPanel.Margin = new Thickness(0, 6, 0, 10);
        ideasGrid.MaxHeight = 520;
        return Ui.Stack(Ui.Title(L.T("h.dist")), Ui.Hint(L.T("dist.hint")), histBox, outlierGrid, Ui.Row(excludeOutliers, undoOutliers));
    }

    private UIElement BuildBalanceSection()
    {
        balanceTakt.LostFocus += (_, _) => Guard(SaveBalanceTakt);
        return Ui.Stack(
        Ui.Title(L.T("h.balance")), Ui.Hint(L.T("balance.hint")),
        Ui.Row(Ui.Field(L.T("field.takt"), Ui.WithPlaceholder(balanceTakt, L.T("placeholder.takt"))), Btn("btn.autoBalance", AutoBalanceStations), Btn("btn.clearBalance", ClearStations)),
        balanceSummary, yamazumiBox, Ui.Box(balanceRows));
    }

    /// <summary>Takt hat dengeleme açıkken yalnız burada girilir; Analiz ayarlarıyla aynı değer.</summary>
    private void SaveBalanceTakt()
    {
        if (current == null || loadingSettings || balanceTakt.Text.Trim() == takt.Text.Trim()) return;
        string keep = takt.Text;
        takt.Text = balanceTakt.Text;
        try { ApplySettings(); }
        catch (Exception) { takt.Text = balanceTakt.Text = keep; throw; }
    }

    private UIElement BuildWorkSection() => Ui.Stack(Ui.Title(L.T("h.work")), Ui.Hint(L.T("work.hint")), workBox);

    private UIElement BuildIdeasSection() => Ui.Stack(Ui.Title(L.T("h.ideas")), Ui.Hint(L.T("ideas.hint")), ideasGrid);

    private UIElement BuildStorySection() => Ui.Stack(
        Ui.Title(L.T("h.story")), Ui.Hint(L.T("story.hint")), Ui.Row(Btn("btn.loadStory", LoadStory), Btn("btn.printStory", PrintStory)), storyPanel);

    private UIElement BuildSamplingBody()
    {
        Ui.Columns(samplingGrid, (L.T("s.thCategory"), "Category", false), (L.T("th.class"), "Class", false), (L.T("s.thCount"), "Count", true),
            (L.T("th.share"), "Share", true), (L.T("s.thRange"), "Range", true), (L.T("s.thRequired"), "Required", true));
        samplingBody.Children.Add(Ui.Title(L.T("h.results")));
        samplingBody.Children.Add(samplingSummary);
        samplingBody.Children.Add(samplingChart);
        samplingBody.Children.Add(samplingGrid);
        samplingBody.Children.Add(Ui.Help(L.T("s.help.title"), L.T("s.help.body")));
        samplingBody.Visibility = Visibility.Collapsed;
        return samplingBody;
    }

    private double ChartWidth => Math.Clamp((analysisBody.ActualWidth > 0 ? analysisBody.ActualWidth : 1100) - 40, 300, 760);

    private static Border Card(string label, string value, IEnumerable<string>? details = null)
    {
        var stack = Ui.Stack(new TextBlock { Text = label, Foreground = Ui.Soft, FontSize = 12.5 },
            new TextBlock { Text = value, FontSize = 19, FontWeight = FontWeights.SemiBold, Foreground = Ui.Ink, TextWrapping = TextWrapping.Wrap, Margin = new Thickness(0, 2, 0, 2) });
        foreach (var d in details ?? Array.Empty<string>()) stack.Children.Add(new TextBlock { Text = d, FontSize = 12, Foreground = Ui.Ink, TextWrapping = TextWrapping.Wrap });
        var card = Ui.Box(stack);
        card.Width = 250;
        card.Margin = new Thickness(0, 0, 8, 8);
        return card;
    }

    /// <summary>Bölümleri yeniden çizer (adım kartları verisiyle; kareler istekle).</summary>
    private void RenderAdvanced(Study study, IReadOnlyList<StepResult> rows, StepResult? selected)
    {
        // Dağılım
        histBox.Children.Clear();
        var bins = selected is null ? Array.Empty<HistogramBin>() : Advanced.Histogram(study, selected.Step);
        if (bins.Count > 0)
            histBox.Children.Add(Ui.Box(Ui.Stack(Ui.Text(L.T("chart.hist", ("step", selected!.Step)), 13.5, true),
                Charts.HistogramChart(bins, ChartWidth, L.T("chart.histAxis"), v => L.Num(v)))));
        else histBox.Children.Add(Ui.Hint(L.T("hist.empty")));
        var outs = Advanced.Outliers(study);
        var outRows = outs.SelectMany(g => g.Rows.Select(o => new OutlierRow(o, g.Step, o.Cycle.ToString(), L.Clock(o.StartMs), L.Num3(o.Seconds),
            $"{L.Num3(Math.Max(0, g.Low))} – {L.Num3(g.High)}"))).ToList();
        outlierGrid.ItemsSource = outRows;
        outlierGrid.Visibility = outRows.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
        excludeOutliers.IsEnabled = outRows.Count > 0;
        undoOutliers.Visibility = ReferenceEquals(outlierUndo?.Study, study) ? Visibility.Visible : Visibility.Collapsed;
        if (outRows.Count == 0) histBox.Children.Add(Ui.Hint(L.T("outliers.none")));

        // Hat dengeleme
        var b = Advanced.LineBalance(study);
        var parts = new List<string>();
        parts.Add(b.Stations.Count > 0
            ? L.T("balance.summary", ("k", b.Stations.Count), ("b", StationLabel(b.Bottleneck!)), ("max", L.Num3(b.Max)), ("eff", Pct0(BalanceShares(b)[0])), ("loss", Pct0(BalanceShares(b)[1])))
            : L.T("balance.none"));
        if (b.MinOperators is int n) parts.Add(L.T("balance.minOps", ("n", n), ("takt", L.Num(study.Takt ?? 0))));
        if (b.OverTakt.Count > 0) parts.Add(L.T("balance.over", ("list", string.Join(", ", b.OverTakt.Select(StationLabel)))));
        // v2.5.3 (H1-1): makine adımı operatör yükü değildir; taktı aşan makine ayrıca söylenir.
        var machineSteps = rows.Where(r => r.Machine && r.Contribution is not null && !r.Concurrent).Select(r => r.Step).ToList();
        if (machineSteps.Count > 0) parts.Add(L.T("balance.machine", ("steps", string.Join(", ", machineSteps))));
        if (b.MachineOverTakt is { Count: > 0 } over) parts.Add(L.T("balance.machineOver", ("list", string.Join(", ", over))));
        var innerSteps = rows.Where(r => r.Concurrent).Select(r => r.Step).ToList();
        if (innerSteps.Count > 0) parts.Add(L.T("balance.concurrent", ("steps", string.Join(", ", innerSteps))));
        balanceSummary.Text = string.Join(" ", parts);
        yamazumiBox.Children.Clear();
        if (b.Stations.Count > 0)
        {
            var bars = b.Stations.Select(s => new StackBar(StationLabel(s.Station), s.Steps.Where(p => !p.Machine).Select(p => new StackPart(p.Step, p.Contribution, p.Classification)).ToList(), s.Load, L.Num3(s.Load))).ToList();
            var unassigned = b.Unassigned.Where(p => !p.Machine).ToList();
            if (unassigned.Count > 0)
            {
                double load = unassigned.Sum(p => p.Contribution);
                bars.Add(new StackBar(L.T("balance.unassigned"), unassigned.Select(p => new StackPart(p.Step, p.Contribution, p.Classification)).ToList(), load, L.Num3(load)));
            }
            yamazumiBox.Children.Add(Ui.Box(Ui.Stack(Ui.Text(L.T("chart.yamazumi"), 13.5, true),
                Charts.YamazumiChart(bars, ChartWidth, study.Takt, L.T("chart.takt", ("v", Sec(study.Takt))), AxisFormat, c => c.Length > 0 ? c : L.T("summary.noClass")))));
        }
        balanceRows.Children.Clear();
        var head = new Grid();
        foreach (var w in new[] { 3, 1, 1.2, 1.4 }) head.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(w, GridUnitType.Star) });
        void Cell(Grid g, int col, UIElement e) { Grid.SetColumn(e, col); g.Children.Add(e); }
        Cell(head, 0, Ui.Text(L.T("th.r.step"), 12.5, true)); Cell(head, 1, Ui.Text(L.T("th.class"), 12.5, true));
        Cell(head, 2, Ui.Text(L.T("th.r.contribution"), 12.5, true)); Cell(head, 3, Ui.Text(L.T("th.station"), 12.5, true));
        balanceRows.Children.Add(head);
        var defs = study.Steps.GroupBy(x => x.Name).ToDictionary(g => g.Key, g => g.First());
        foreach (var r in rows.Where(r => r.Contribution is not null && !r.Concurrent))
        {
            var line = new Grid();
            foreach (var w in new[] { 3, 1, 1.2, 1.4 }) line.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(w, GridUnitType.Star) });
            var box = new TextBox { Text = defs.GetValueOrDefault(r.Step)?.Station ?? "", MaxLength = 40, Width = 110, HorizontalAlignment = HorizontalAlignment.Left, MinHeight = 26 };
            string step = r.Step;
            box.LostFocus += (_, _) => Guard(() => SetStation(step, box.Text));
            Cell(line, 0, Ui.Text(r.Step, 13)); Cell(line, 1, Ui.Text(defs.GetValueOrDefault(r.Step)?.Classification ?? "", 13));
            Cell(line, 2, Ui.Text(L.Num3(r.Contribution), 13)); Cell(line, 3, box);
            balanceRows.Children.Add(line);
        }

        // Standart iş
        workBox.Children.Clear();
        var work = Advanced.StandardWork(study);
        if (work.Rows.Count > 0)
            workBox.Children.Add(Ui.Box(Ui.Stack(
                Ui.Text($"{L.T("chart.work")} · {L.T("work.summary", ("op", Sec(work.Operator)), ("total", Sec(work.Total)))}", 13.5, true),
                Charts.WorkChart(work.Rows.Select(r => new GanttRow(r.Step + (r.Concurrent ? $" ({L.T("concurrent.short")})" : ""), r.Type, L.T("type." + r.Type), r.Start, r.End, L.Num3(r.Seconds))).ToList(),
                    ChartWidth, study.Takt, L.T("chart.takt", ("v", Sec(study.Takt))), work.Total, AxisFormat),
                Ui.Hint(string.Join("    ", StudyRules.WorkTypes.Select(k => (k switch { "Manual" => "━", "Machine" => "╍", "Walk" => "┅", _ => "┈" }) + " " + L.T("type." + k)))))));
        else workBox.Children.Add(Ui.Hint(L.T("work.empty")));

        // İyileştirme
        var ideas = Advanced.Improvements(study);
        // Standarda katkısı olmayan (bütün kayıtları kayıp) adım boş görünmez: ölçülen kayıp yazılır (C19).
        ideasGrid.ItemsSource = ideas.Select(x => new IdeaRow(x.Step, x.Classification, x.Waste.Length > 0 ? L.T("waste." + x.Waste) : "", x.Idea,
            x.Contribution is null && x.Loss is double lost ? L.T("ideas.loss", ("s", Sec(lost))) : L.Num3(x.Contribution), Pct0(x.Share))).ToList();

        RenderStory(null);
    }

    private void SetStation(string step, string value)
    {
        if (current == null) return;
        var st = current.Steps.FirstOrDefault(x => x.Name == step);
        if (st is null) { st = new StepDef { Name = step }; current.Steps.Add(st); }
        var v = value.Trim();
        v = v.Length > 40 ? v[..40] : v;
        if ((st.Station ?? "") == v) return;
        st.Station = v.Length > 0 ? v : null;
        current.Steps = StudyRules.CleanSteps(current.Steps);
        Save();
        RefreshAnalysis();
    }

    private void AutoBalanceStations()
    {
        if (current == null) return;
        SaveBalanceTakt();
        if (!(current.Takt > 0)) { balanceTakt.Focus(); throw Error("balance.needTaktHere"); }
        current.Steps = StudyRules.DeriveSteps(current).Select(x => x.Copy()).ToList();
        foreach (var (step, station) in Advanced.AutoBalance(current))
        {
            var st = current.Steps.FirstOrDefault(x => x.Name == step);
            if (st is null) { st = new StepDef { Name = step }; current.Steps.Add(st); }
            st.Station = station;
        }
        current.Steps = StudyRules.CleanSteps(current.Steps);
        Save();
        RefreshAnalysis();
    }

    private void ClearStations()
    {
        if (current == null) return;
        foreach (var st in current.Steps) st.Station = null;
        Save();
        RefreshAnalysis();
    }

    private void ExcludeOutliers()
    {
        if (current == null) return;
        var rows = Advanced.OutlierMarks(current);
        if (rows.Count == 0) return;
        string what = OutlierText(rows);
        if (!Ask(L.T("msg.excludeOutliersConfirm", ("what", what)), L.T("title.excludeOutliers"))) return;
        if (!AllowChange("excluded")) return;
        var changed = rows.Select(x => (x.Row, x.Mark, Noted: x.Row.Note is null ? L.T("note.outlier") : "")).ToList();
        outlierUndo = (current, changed);
        foreach (var (row, mark, noted) in changed) { row.Mark = mark; if (noted.Length > 0) row.Note = noted; }
        Save();
        RefreshObservations();
        RefreshAnalysis();
        analysisStatus.Text = L.T("status.outliersExcluded", ("what", what));
    }

    /// <summary>Düğmenin ne yapacağı tek cümlede (tarayıcı: outlierText).</summary>
    internal static string OutlierText(IReadOnlyList<OutlierMark> rows) => string.Join("; ", new[]
    {
        ("outliers.long", rows.Count(x => x.Long)), ("outliers.shortDone", rows.Count(x => !x.Long && x.Mark == "unreliable")), ("outliers.shortError", rows.Count(x => x.Mark == "error"))
    }.Where(x => x.Item2 > 0).Select(x => L.T(x.Item1, ("n", x.Item2))));

    /// <summary>Son toplu çıkarmayı geri alır; arada elle değiştirilen ya da silinen kayda dokunmaz.</summary>
    private void UndoOutliers()
    {
        if (current == null || outlierUndo is not { } last || !ReferenceEquals(last.Study, current)) return;
        var rows = last.Rows.Where(x => current.Observations.Contains(x.Row) && x.Row.Mark == x.Mark).ToList();
        if (rows.Count > 0 && !AllowChange("excluded")) return;
        foreach (var (row, _, noted) in rows) { row.Mark = ""; if (noted.Length > 0 && row.Note == noted) row.Note = null; }
        outlierUndo = null;
        Save();
        RefreshObservations();
        RefreshAnalysis();
        analysisStatus.Text = L.T("status.outliersUndone", ("n", rows.Count));
    }

    // ------------------------------------------------------------ adım kartları

    /// <summary>Adım kartları; frames verilirse kartlarda video karesi gösterilir.</summary>
    private List<Border> StoryCards(Study study, IReadOnlyDictionary<string, BitmapSource>? frames, double width = 250)
    {
        var rows = StudyRules.InProcessOrder(study, Analysis.Steps(study)).ToDictionary(r => r.Step);
        var names = StudyRules.StepOrder(study).Where(n => rows.TryGetValue(n, out var r) && r.Count > 0).ToList();
        var cards = new List<Border>();
        for (int i = 0; i < names.Count; i++)
        {
            string name = names[i];
            var def = study.Steps.FirstOrDefault(x => x.Name == name) ?? new StepDef { Name = name };
            var r = rows[name];
            var stack = new StackPanel();
            if (frames != null && frames.TryGetValue(name, out var img))
                stack.Children.Add(new Image { Source = img, Width = width - 24, Stretch = Stretch.Uniform, Margin = new Thickness(0, 0, 0, 6) });
            else
                stack.Children.Add(new Border { Background = Ui.Brush("#E3EAEE"), Height = (width - 24) * 9 / 16, Margin = new Thickness(0, 0, 0, 6),
                    Child = new TextBlock { Text = Advanced.StepFrame(study, name) is long f ? L.T("story.frame", ("t", L.Clock(f))) : "—", Foreground = Ui.Soft, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center } });
            stack.Children.Add(Ui.Text($"{i + 1}. {name}", 15, true));
            stack.Children.Add(Ui.Hint(string.Join(" · ", new[] { def.Classification, def.Type is string t ? L.T("type." + t) : "", r.Standard is double sd ? Sec(sd) : "" }.Where(x => x.Length > 0))));
            if (def.Note != null) stack.Children.Add(Ui.Text(L.T("now.note", ("note", def.Note)), 13));
            if (def.Waste != null) stack.Children.Add(Ui.Text($"{L.T("field.waste")}: {L.T("waste." + def.Waste)}", 13, false, Ui.Brush("#9A3412")));
            if (def.Idea != null) stack.Children.Add(Ui.Text($"{L.T("field.idea")}: {def.Idea}", 13));
            var card = Ui.Box(stack);
            card.Width = width;
            card.Margin = new Thickness(0, 0, 10, 10);
            cards.Add(card);
        }
        return cards;
    }

    private void RenderStory(IReadOnlyDictionary<string, BitmapSource>? frames)
    {
        storyPanel.Children.Clear();
        if (current == null) return;
        var cards = StoryCards(current, frames);
        if (cards.Count == 0) storyPanel.Children.Add(Ui.Hint(L.T("story.empty")));
        foreach (var c in cards) storyPanel.Children.Add(c);
    }

    /// <summary>
    /// Adım kareleri ayrı bir oynatıcıyla alınır (ekrandaki videonun konumu değişmez): önce tarayıcı bileşeni, olmazsa
    /// MediaPlayer + RenderTargetBitmap (bkz. VideoOynatici).
    /// </summary>
    internal Dictionary<string, BitmapSource> CaptureFrames(Study study, int width = 320)
    {
        var result = new Dictionary<string, BitmapSource>();
        var frames = StudyRules.StepOrder(study).Select(n => (Name: n, At: Advanced.StepFrame(study, n))).Where(x => x.At is not null).ToList();
        // Her video ayrı açılır; bulunamayan videonun kartları karesiz kalır.
        var clips = frames.Select(x => StudyRules.ClipOf(x.At!.Value)).Append(0).Distinct().Where(c => File.Exists(ClipPath(study, c))).ToList();
        if (clips.Count == 0) throw Error("story.noVideo");
        foreach (int c in clips)
            CaptureClip(ClipPath(study, c), frames.Where(x => StudyRules.ClipOf(x.At!.Value) == c).Select(x => (x.Name, StudyRules.LocalMs(x.At!.Value))), result, width);
        return result;
    }

    private static void CaptureClip(string path, IEnumerable<(string Name, long At)> frames, Dictionary<string, BitmapSource> result, int width)
    {
        var list = frames.ToList();
        if (WebMotoru.Kareler(path, list, result, width, WaitFor)) return;
        var player = new MediaPlayer { ScrubbingEnabled = true, IsMuted = true };
        bool opened = false, failed = false;
        player.MediaOpened += (_, _) => opened = true;
        player.MediaFailed += (_, _) => failed = true;
        player.Open(new Uri(path));
        WaitFor(() => opened || failed, 5000);
        if (!opened) { player.Close(); throw Error("status.videoError"); }
        player.Pause();
        int w = player.NaturalVideoWidth > 0 ? player.NaturalVideoWidth : 16, h = player.NaturalVideoHeight > 0 ? player.NaturalVideoHeight : 9;
        int height = Math.Max(1, (int)Math.Round(width * (double)h / w));
        foreach (var (name, at) in list)
        {
            player.Position = TimeSpan.FromMilliseconds(at);
            WaitFor(() => false, 350);
            var visual = new DrawingVisual();
            using (var dc = visual.RenderOpen()) dc.DrawVideo(player, new Rect(0, 0, width, height));
            var bitmap = new RenderTargetBitmap(width, height, 96, 96, PixelFormats.Pbgra32);
            bitmap.Render(visual);
            bitmap.Freeze();
            result[name] = bitmap;
        }
        player.Close();
    }

    /// <summary>Arayüzü kilitlemeden kısa bekleme (medya olayları işlenir).</summary>
    private static void WaitFor(Func<bool> done, int ms)
    {
        var until = DateTime.Now.AddMilliseconds(ms);
        while (!done() && DateTime.Now < until)
        {
            var frame = new System.Windows.Threading.DispatcherFrame();
            System.Windows.Threading.Dispatcher.CurrentDispatcher.BeginInvoke(System.Windows.Threading.DispatcherPriority.Background, new Action(() => frame.Continue = false));
            System.Windows.Threading.Dispatcher.PushFrame(frame);
            Thread.Sleep(15);
        }
    }

    private Dictionary<string, BitmapSource>? storyFrames;
    private void LoadStory()
    {
        if (current == null) return;
        storyFrames = CaptureFrames(current);
        RenderStory(storyFrames);
    }
    internal int TestStoryImages => storyPanel.Children.OfType<Border>().Count(b => b.Child is StackPanel s && s.Children.OfType<Image>().Any());

    private void PrintStory()
    {
        if (current == null) return;
        try { storyFrames = CaptureFrames(current); } catch (Exception) { storyFrames = null; }
        RenderStory(storyFrames);
        PrintReport.PrintStory(this, current, width => StoryCards(current, storyFrames, width));
    }

    // ------------------------------------------------------------ iş örneklemesi sonuçları

    private void RefreshSampling()
    {
        if (current == null) return;
        var r = Advanced.AnalyzeSampling(current);
        samplingSummary.Children.Clear();
        foreach (var (label, value, details) in SamplingCards(current)) samplingSummary.Children.Add(Card(label, value, details));
        analysisStatus.Text = r.N > 0 ? "" : L.T("s.empty.analysis");
        samplingChart.Children.Clear();
        if (r.N > 0)
            samplingChart.Children.Add(Ui.Box(Ui.Stack(Ui.Text(L.T("s.chart"), 13.5, true), Charts.SamplingChart(SamplingBars(r), ChartWidth))));
        samplingGrid.ItemsSource = r.Rows.Select(x => new SamplingViewRow(x.Category, x.Classification, x.Count.ToString(), Pct0(x.Share),
            x.Low is null ? "" : $"{Pct0(x.Low)} – {Pct0(x.High)}", x.Required?.ToString() ?? "")).ToList();
    }

    private static List<ShareRow> SamplingBars(SamplingResult r) =>
        r.Rows.Select(x => new ShareRow(x.Category, x.Share ?? 0, x.Low ?? 0, x.High ?? 0, x.Classification,
            $"{Pct0(x.Share)} ± {(x.Half ?? 0).ToString("0.0", L.Culture)}")).ToList();

    private static List<(string Label, string Value, IReadOnlyList<string> Details)> SamplingCards(Study study)
    {
        var r = Advanced.AnalyzeSampling(study);
        var cards = new List<(string, string, IReadOnlyList<string>)>();
        // v2.4: önce cevap: zaman nereye gidiyor ve tahmin ne kadar kesin
        var seen = r.Rows.Where(x => x.Count > 0).OrderByDescending(x => x.Count).ToList();
        if (seen.Count > 0)
            cards.Add((L.T("w.s.answer"), string.Join(" · ", seen.Select(x => $"{x.Category} {Pct0(x.Share)}" + (x.Half > 0 ? $" ± {x.Half.Value.ToString("0.0", L.Culture)}" : ""))),
                new[] { L.T(r.N < SamplingResult.Rough ? seen.Any(x => x.Half > 0) ? "w.s.few" : "w.s.fewSame" : r.N >= r.Goal ? "w.s.sure" : "w.s.rough", ("min", SamplingResult.Rough), ("goal", r.N < SamplingResult.Rough ? SamplingResult.Minimum : r.Goal), ("e", Math.Round(seen.Max(x => x.Half ?? 0), MidpointRounding.AwayFromZero))) }));
        cards.Add((L.T("s.card.n"), r.N.ToString(), r.N > 0 ? ScopeNotes(study) : Array.Empty<string>()));
        if (r.N > 0 && r.Goal is int req && r.ByClass != null)
        {
            cards.Add((L.T("s.card.required"), L.T("s.card.requiredValue", ("n", req)),
                new[] { req <= r.N ? L.T("s.card.enough", ("e", L.Num(r.Error))) : L.T("s.card.more", ("k", req - r.N)) }));
            var shown = new[] { "VA", "SVA", "NVA", "" }.Where(c => r.ByClass[c] > 0).ToList();
            var rounded = StudyRules.RoundShares(shown.Select(c => r.ByClass[c]).ToList());
            if (r.ByClass[""] < 99.99) cards.Add((L.T("s.card.classes"), string.Join(" · ", shown.Select((c, n) => (c.Length > 0 ? c : L.T("summary.noClass")) + " " + L.Pct(rounded[n]))), Array.Empty<string>()));
        }
        return cards;
    }
}
