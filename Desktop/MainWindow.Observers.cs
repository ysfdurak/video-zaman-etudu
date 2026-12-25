using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace VideoZamanEtudu;

public sealed record ObserverViewRow(string Step, string MeanA, string MeanB, string Percent, string Start, string End, string Pairs, string Status);
public sealed record StepObservationRow(Observation Source, string Cycle, string Time, string Status);

/// <summary>
/// İki gözlemci karşılaştırması ve yetersiz adımın gözlem ayrıntısı (tarayıcı: observer-dialog ve step-dialog).
/// Hesap Core/Observers.cs'tedir ve tarayıcıyla aynı örneklerle sınanır; metinler ortak sözlükten gelir.
/// </summary>
public partial class MainWindow
{
    /// <summary>Pencerenin içeriği; öz-deneme aynı içeriği pencere açmadan dener.</summary>
    internal sealed class ObserverPanel
    {
        public readonly ComboBox A = new() { MinWidth = 260, MinHeight = 28 };
        public readonly ComboBox B = new() { MinWidth = 260, MinHeight = 28 };
        public readonly TextBox Limit = Ui.Input(70);
        public readonly TextBlock Summary = Ui.Text("", 14, true);
        public readonly DataGrid Table = Ui.Table();
        public readonly StackPanel Definitions = new();
        public FrameworkElement Root = null!;
        public List<Study> List = new();
        public bool Filling;
    }

    private ObserverPanel BuildObserverPanel()
    {
        var p = new ObserverPanel();
        p.Limit.Text = L.Num(0.5);
        Ui.Columns(p.Table, (L.T("th.r.step"), "Step", false), (L.T("obs.thA"), "MeanA", true), (L.T("obs.thB"), "MeanB", true), (L.T("obs.thPct"), "Percent", true),
            (L.T("obs.thStart"), "Start", true), (L.T("obs.thEnd"), "End", true), (L.T("obs.thPairs"), "Pairs", true), (L.T("th.status"), "Status", false));
        p.Table.MinHeight = 120;
        p.Table.MaxHeight = 320;
        p.A.SelectionChanged += (_, _) => { if (!p.Filling) Guard(() => RenderObservers(p)); };
        p.B.SelectionChanged += (_, _) => { if (!p.Filling) Guard(() => RenderObservers(p)); };
        p.Limit.LostFocus += (_, _) => Guard(() => RenderObservers(p));
        p.Limit.KeyDown += (_, e) => { if (e.Key == System.Windows.Input.Key.Enter) { e.Handled = true; Guard(() => RenderObservers(p)); } };
        p.Root = Ui.Stack(Ui.Hint(L.T("obs.intro")),
            Ui.Row(Ui.Field(L.T("obs.a"), p.A), Ui.Field(L.T("obs.b"), p.B), Ui.Field(L.T("obs.tol"), p.Limit)),
            p.Summary, p.Table, Ui.Text(L.T("obs.defsTitle"), 14, true), p.Definitions, Ui.Hint(L.T("obs.hint")),
            Ui.Row(Btn("obs.demo", () => { var (a, b) = AddObserverDemo(); FillObservers(p, a, b); })));
        return p;
    }

    /// <summary>Listeyi doldurur: A seçili etüt, B aynı videonun başka ölçümü (yoksa sıradaki). İş örneklemesi girmez.</summary>
    private void FillObservers(ObserverPanel p, Guid? preferA = null, Guid? preferB = null)
    {
        p.List = studyList.Where(s => !s.IsSampling).ToList();
        var a = p.List.FirstOrDefault(s => s.Id == (preferA ?? selectedStudyId)) ?? p.List.FirstOrDefault();
        var others = p.List.Where(s => s.Id != a?.Id).ToList();
        var b = others.FirstOrDefault(s => s.Id == preferB) ?? others.FirstOrDefault(s => a != null && Observers.VideoOf(s) == Observers.VideoOf(a)) ?? others.FirstOrDefault();
        p.Filling = true;
        try
        {
            foreach (var (box, selected) in new[] { (p.A, a), (p.B, b) })
            {
                box.Items.Clear();
                foreach (var s in p.List)
                {
                    string who = s.Info.GetValueOrDefault("Observer", "");
                    box.Items.Add($"{s.Code} · {s.Name}" + (who.Length > 0 ? " · " + who : ""));
                }
                box.SelectedIndex = selected is null ? -1 : p.List.IndexOf(selected);
            }
        }
        finally { p.Filling = false; }
        RenderObservers(p);
    }

    private static void RenderObservers(ObserverPanel p)
    {
        p.Definitions.Children.Clear();
        if (p.A.SelectedIndex < 0 || p.B.SelectedIndex < 0 || p.A.SelectedIndex == p.B.SelectedIndex)
        {
            p.Table.ItemsSource = null;
            p.Summary.Text = L.T("obs.needTwo");
            return;
        }
        double limit = Number(p.Limit.Text, "obs.tol");
        long tolerance = limit > 0 ? (long)Math.Round(limit * 1000, MidpointRounding.AwayFromZero) : 500;
        if (limit <= 0) p.Limit.Text = L.Num(tolerance / 1000d, 3);
        var c = Observers.Agreement(p.List[p.A.SelectedIndex], p.List[p.B.SelectedIndex], tolerance);
        static string S3(double? v) => v is null ? "—" : L.Num3(v);
        static string Signed(double? v) => v is double d ? (d > 0 ? "+" : "") + L.Num3(d) : "";
        p.Table.ItemsSource = c.Rows.Select(r => new ObserverViewRow(r.Step, S3(r.MeanA), S3(r.MeanB), L.Pct(r.DiffPercent, 1, true), S3(r.StartDiff), S3(r.EndDiff),
            $"{r.Pairs} / {Math.Max(r.CountA, r.CountB)}", r.Ok ? "✓ " + L.T("obs.ok") : "⚠ " + string.Join(", ", r.Reasons.Select(x => L.T("obs.reason." + x))))).ToList();
        p.Summary.Text = (c.SameVideo ? "" : L.T("obs.otherVideo") + " ") + L.T("obs.summary", ("k", c.Rows.Count - c.Checked), ("n", c.Rows.Count),
            ("m", S3(c.MeanBoundary)), ("tol", L.Num3(c.TolMs / 1000d)), ("pct", c.TolPct));
        static string Text(string? note) => note is null ? L.T("obs.noStep") : note.Length > 0 ? $"“{note}”" : L.T("obs.undefined");
        foreach (var r in c.Rows.Where(r => !r.Ok))
        {
            // Eşleşen ölçüm yoksa fark da yoktur: boş sayılı cümle yerine nedeni yazılır.
            if (r.Pairs == 0) { p.Definitions.Children.Add(Ui.Box(Ui.Text(L.T("obs.noPair", ("step", r.Step)), 13, true))); continue; }
            var d = r.Definition;
            string start = d.Prev is null ? L.T("obs.cycleStart") : L.T("obs.prevEnd", ("prev", d.Prev));
            p.Definitions.Children.Add(Ui.Box(Ui.Stack(
                Ui.Text(L.T("obs.line", ("step", r.Step), ("s", Signed(r.StartSigned)), ("e", Signed(r.EndSigned))), 13, true),
                Ui.Text(L.T("obs.startDef", ("start", start)) + (d.Prev is null ? "" : " " + L.T("obs.ab", ("a", Text(d.StartA)), ("b", Text(d.StartB)))), 13),
                Ui.Text(L.T("obs.endDef") + " " + L.T("obs.ab", ("a", Text(d.EndA)), ("b", Text(d.EndB))), 13),
                Ui.Text(d.Same ? L.T(string.IsNullOrEmpty(d.EndA) ? "obs.writeDef" : "obs.sameDef") : L.T("obs.diffDef"), 13))));
        }
        if (c.Checked == 0) p.Definitions.Children.Add(Ui.Text(L.T("obs.allOk"), 13));
    }

    private void ShowObservers()
    {
        CommitPendingEdits();
        var panel = BuildObserverPanel();
        FillObservers(panel);
        ShowPanel(L.T("obs.title"), panel.Root, 980, 760);
    }

    /// <summary>İçeriği kaydırılabilir, Esc ile kapanan pencere; ekrandan büyük açılmaz.</summary>
    private Window ShowPanel(string title, FrameworkElement content, double width, double height, params Button[] actions)
    {
        var close = new Button { Content = L.T("dialog.close"), IsCancel = true, MinWidth = 90 };
        var foot = Ui.Row(actions.Append(close).ToArray<UIElement?>());
        foot.HorizontalAlignment = HorizontalAlignment.Right;
        DockPanel.SetDock(foot, Dock.Bottom);
        var body = new DockPanel { Margin = new Thickness(16) };
        body.Children.Add(foot);
        body.Children.Add(new ScrollViewer { Content = content, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled });
        var window = new Window
        {
            Title = title, Owner = this, Content = body, Background = Ui.Brush("#F0F4F8"), WindowStartupLocation = WindowStartupLocation.CenterOwner,
            Width = Math.Min(width, SystemParameters.WorkArea.Width), Height = Math.Min(height, SystemParameters.WorkArea.Height)
        };
        close.Click += (_, _) => window.Close();
        window.ShowDialog();
        return window;
    }

    /// <summary>
    /// Demo: aynı videonun ikinci gözlemci ölçümü (tarayıcıdaki "observer-demo" ile aynı). B, ilk adımı 0,7 sn sonra bitirir ve
    /// tanımı farklıdır; öteki sınırlarda ±0,05 sn el titremesi. Kod …-B; varsa yeniden oluşturulmaz.
    /// </summary>
    private (Guid A, Guid B) AddObserverDemo()
    {
        var demo = DemoFiles;
        string package = Path.Combine(DemoDirectory, demo.Package);
        if (!File.Exists(package)) throw Error("msg.demoMissing", ("path", DemoDirectory));
        var a = studyList.FirstOrDefault(s => s.Code == demo.Code && s.VideoLabel == demo.Video);
        if (a is null)
        {
            a = StudyTransfer.Import(package);
            AttachDemoVideo(a);
            a.Modules ??= new();
            store.Save(a);
        }
        var b = studyList.FirstOrDefault(s => s.Code == demo.Code + "-B" && s.VideoLabel == demo.Video);
        if (b is null)
        {
            b = StudyTransfer.ImportBytes(StudyTransfer.ExportBytes(a)); // bağımsız kopya, yeni kimlik
            var names = StudyRules.DeriveSteps(a).Select(x => x.Name).ToList();
            string? first = names.FirstOrDefault(), second = names.ElementAtOrDefault(1);
            b.Code = demo.Code + "-B";
            b.Name = a.Name + " · " + L.T("obs.demoName");
            b.Info["Observer"] = L.T("obs.b");
            b.Steps = StudyRules.CleanSteps(StudyRules.DeriveSteps(a).Select(x => { var copy = x.Copy(); if (copy.Name == first) copy.Note = L.T("obs.demoNote"); return copy; }));
            int[] jitter = { 0, 50, -50, 0, 50, -50, 0 };
            for (int i = 0; i < b.Observations.Count; i++)
            {
                var o = b.Observations[i];
                o.StartMs = Math.Max(0, o.StartMs + (o.Step == second ? 700 : jitter[i % 7]));
                o.EndMs += o.Step == first ? 700 : jitter[(i + 3) % 7];
                if (o.EndMs <= o.StartMs) o.EndMs = o.StartMs + 100;
            }
            b.Updated = DateTime.Now;
            store.Save(b);
        }
        ReloadStudies();
        return (a.Id, b.Id);
    }

    // ------------------------------------------------------------ yetersiz adımın gözlemleri

    /// <summary>"Neden bu kadar gözlem gerekir": adımın gözlemleri, hedef sayı ve gözlemi videoda açma (tarayıcı: stepDetail).</summary>
    private (FrameworkElement Root, DataGrid Table) BuildStepDetail(StepResult row)
    {
        var study = current!;
        int need = StudyRules.RequiredObservations(row, study.Settings);
        var list = study.Observations.Where(o => o.Step == row.Step).OrderBy(o => o.StartMs).ToList();
        int excluded = list.Count(o => o.Excluded);
        var table = Ui.Table();
        Ui.Columns(table, (L.T("step.col.cycle"), "Cycle", true), (L.T("step.col.time"), "Time", true), (L.T("step.col.status"), "Status", false));
        table.MaxHeight = 360;
        table.ItemsSource = list.Select(o => new StepObservationRow(o, o.Cycle.ToString(), L.Num3(o.Seconds),
            L.T(o.Excluded ? "step.excluded" : "step.included") + (string.IsNullOrEmpty(o.Note) ? "" : " · " + o.Note))).ToList();
        if (list.Count > 0) table.SelectedIndex = 0;
        var root = Ui.Stack(Ui.Title(row.Step), Ui.Text(L.T("step.summary", ("c", row.Count), ("n", need), ("m", Math.Max(0, need - row.Count)))),
            Ui.Hint(L.T("step.why", ("conf", L.Num(study.Settings.Confidence)), ("err", L.Num(study.Settings.TargetError)))), table,
            Ui.Hint(excluded > 0 ? L.T("step.excludedNote", ("k", excluded)) : L.T("step.noExcluded")));
        return (root, table);
    }

    private void ShowStepDetail(StepResult row)
    {
        var (root, table) = BuildStepDetail(row);
        Action? after = null;
        void Leave(Action next) { after = next; Window.GetWindow(table)?.Close(); }
        void Open() { if (table.SelectedItem is StepObservationRow r) Leave(() => OpenObservation(r.Source)); }
        table.MouseDoubleClick += (_, _) => Guard(Open);
        ShowPanel(row.Step, root, 640, 600, Btn("step.open", Open, primary: true), Btn("step.measure", () => Leave(() => tabs.SelectedIndex = TabMeasure)));
        if (after != null) Guard(after);
    }

    private void OpenObservation(Observation o)
    {
        ShowRecords();
        SelectRow(o);
        if (ready || StudyRules.ClipOf(o.StartMs) != clip) Seek(o.StartMs);
        else SetStatus(L.T("step.noVideo"));
        RefreshObservations();
    }

    /// <summary>Özet kartında yetersiz adım satırı: basınca gözlemleri açılır.</summary>
    private Button NeedStepButton(string text, StepResult row)
    {
        var button = new Button
        {
            Content = new TextBlock { Text = text + " ›", FontSize = 12, TextWrapping = TextWrapping.Wrap, TextDecorations = TextDecorations.Underline, Foreground = Ui.Accent },
            HorizontalContentAlignment = HorizontalAlignment.Left, Background = Brushes.Transparent, BorderThickness = new Thickness(0), Padding = new Thickness(0, 2, 0, 2),
            Cursor = System.Windows.Input.Cursors.Hand, MinHeight = 24
        };
        System.Windows.Automation.AutomationProperties.SetName(button, text);
        button.Click += (_, _) => Guard(() => ShowStepDetail(row));
        return button;
    }

    // ------------------------------------------------------------ öz-deneme erişimi

    internal (string Summary, List<ObserverViewRow> Rows, string Definitions, FrameworkElement Root) TestObservers(bool demo, string? limit = null)
    {
        var p = BuildObserverPanel();
        if (demo) { var (a, b) = AddObserverDemo(); FillObservers(p, a, b); } else FillObservers(p);
        if (limit != null) { p.Limit.Text = limit; RenderObservers(p); }
        string defs = string.Join(" | ", p.Definitions.Children.OfType<object>().SelectMany(x => x is Border { Child: StackPanel s } ? s.Children.OfType<TextBlock>() : x is TextBlock t ? new[] { t } : Array.Empty<TextBlock>()).Select(t => t.Text));
        return (p.Summary.Text, (p.Table.ItemsSource as IEnumerable<ObserverViewRow>)?.ToList() ?? new(), defs, p.Root);
    }
    internal (FrameworkElement Root, int Rows)? TestStepDetail(string step)
    {
        if (Analysis.Steps(current!).FirstOrDefault(r => r.Step == step) is not StepResult row) return null;
        var (root, table) = BuildStepDetail(row);
        return (root, table.Items.Count);
    }
    internal void TestOpenObservation(int index) => Guard(() => OpenObservation(current!.Observations.OrderBy(o => o.StartMs).ThenBy(o => o.EndMs).ElementAt(index)));
    internal int TestNeedStepButtons => summary.Children.OfType<Border>().Select(b => b.Child).OfType<StackPanel>().Sum(s => s.Children.OfType<Button>().Count());
    internal void TestImport(string path) => Guard(() => ImportPackage(path));
    internal void TestRowCycle(int index, string cycle)
    {
        SelectRow(current!.Observations.OrderBy(o => o.StartMs).ThenBy(o => o.EndMs).ElementAt(index));
        rowCycle.Text = cycle;
        Guard(EditRow);
    }
}
