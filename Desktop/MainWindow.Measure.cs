using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Automation;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Shapes;

namespace VideoZamanEtudu;

/// <summary>
/// Video ve ölçüm bölümü (tarayıcıdaki v1.5–v1.7 akışı):
/// adım listesi, Başla/Ölç ile ardışık kayıt, otomatik sıradaki adım ve çevrim, kapsam dışı ara kayıt,
/// son kaydı geri alma, zaman çizgisinde ölçülen aralıklar, kayıt düzenleyici ve süzgeç.
/// Zaman çizgisinde gezinmek ölçümü kesmez; Ölç başlangıcın gerisindeyse kayıt eklenmez ve uyarı verilir.
/// </summary>
public partial class MainWindow
{
    private readonly VideoOynatici video = new();
    private readonly Slider timeline = new() { IsMoveToPointEnabled = true, IsEnabled = false, Margin = new Thickness(0, 2, 0, 4) };
    private readonly Canvas segments = new() { Height = 10, Background = Ui.Brush("#E3EAEE"), ClipToBounds = true, Margin = new Thickness(5, 6, 5, 0) };
    private readonly Rectangle liveSegment = new() { Height = 10, Fill = Ui.Brush("#17364A"), Opacity = 0.35, Visibility = Visibility.Collapsed };
    private readonly WrapPanel legend = new() { Margin = new Thickness(0, 2, 0, 4) };
    private readonly TextBlock position = new() { FontFamily = new FontFamily("Consolas"), FontSize = 15, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(0, 0, 10, 4), Foreground = Ui.Ink };
    private readonly TextBlock status = Ui.Text("", 14, true, Ui.Accent);
    private static readonly double[] Speeds = { 0.25, 0.5, 1, 1.5, 2 };
    private readonly ComboBox speed = new() { Width = 80, SelectedIndex = 2, MinHeight = 28 };
    private const long NudgeMaxMs = 1000;

    private readonly WrapPanel stepsPanel = new() { Margin = new Thickness(0, 2, 0, 4) };
    private readonly TextBox nowRating = Ui.Input(60);
    private readonly TextBox rowRating = Ui.Input(60);
    private readonly TextBox newStep = Ui.Input(220);
    private readonly ComboBox newStepClass = Ui.ClassCombo();
    private readonly CheckBox autoAdvance = new() { IsChecked = true, Margin = new Thickness(0, 4, 0, 2) };
    private readonly TextBox cycleBox = Ui.Input(55, "1");
    private readonly TextBlock nowStep = new() { FontSize = 16, FontWeight = FontWeights.SemiBold, Foreground = Ui.Ink };
    private readonly TextBlock nowNote = Ui.Hint("");
    private readonly TextBlock nowLive = Ui.Text("", 13, true, Ui.Accent);
    private readonly CheckBox excludedNext = new() { VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(12, 0, 0, 0) };
    private readonly Button measureButton = new() { MinWidth = 120, FontSize = 16, FontWeight = FontWeights.SemiBold, Background = Ui.Accent, Foreground = Brushes.White, Padding = new Thickness(18, 8, 18, 8) };

    // v2.4: ölçme ve kayıt düzeltme iki ayrı görünüm
    private readonly TabControl measureTabs = new();
    private readonly TabItem recordsTab = new();
    private readonly Expander addStepBox = new() { Margin = new Thickness(0, 2, 0, 0) };
    private readonly CheckBox autoPlay = new() { IsChecked = true, Margin = new Thickness(0, 4, 0, 2) };
    private readonly TextBlock measureLabel = new() { TextTrimming = TextTrimming.CharacterEllipsis, MaxWidth = 340 };
    private readonly TextBlock progressText = new() { TextWrapping = TextWrapping.Wrap, Foreground = Ui.Ink, VerticalAlignment = VerticalAlignment.Center };
    private Border progressBox = null!;
    private Button playButton = null!, stopButton = null!;

    private readonly DataGrid observations = Ui.Table();
    private readonly ComboBox filterStep = new() { MinWidth = 140, MinHeight = 28 };
    private readonly ComboBox filterCycle = new() { MinWidth = 80, MinHeight = 28 };
    private readonly TextBlock obsCount = Ui.Hint("");
    private readonly Border rowEditor = new();
    private readonly TextBox rowStep = Ui.Input(180);
    private readonly ComboBox rowClass = Ui.ClassCombo();
    private readonly TextBox rowCycle = Ui.Input(55);
    private readonly ComboBox rowMark = MarkCombo("mark.in");
    private readonly TextBox rowNote = Ui.Input(260);
    private readonly TextBox rowStart = Ui.Input(110), rowEnd = Ui.Input(110);

    private readonly MeasureFlow flow = new();
    private readonly List<(Observation Row, int StepIndex, int Cycle)> undo = new();
    private Observation? selectedRow;
    private long? anchor, selectedStart, resumeAt;
    /// <summary>Üst üste kayıt bu ölçüm oturumu için onaylandı mı? Ölçüm bitince sıfırlanır (tarayıcı: overlapOk).</summary>
    private bool overlapOk;
    // Açılışta duran (hiç oynatılmamış) MediaElement'e verilen konum ilk Play'de sıfırlanır;
    // kaldığı yer burada tutulur ve oynatma başlayınca yeniden uygulanır.
    private long? playFrom;
    private bool ready, playing, syncingTimeline, suppressSelection, fillingFilters;

    private double SelectedSpeed => speed.SelectedIndex >= 0 && speed.SelectedIndex < Speeds.Length ? Speeds[speed.SelectedIndex] : 1;
    private List<StepDef> StepList => current?.Steps ?? new List<StepDef>();
    private StepDef? CurrentStep => flow.Index >= 0 && flow.Index < StepList.Count ? StepList[flow.Index] : null;

    private UIElement BuildMeasure()
    {
        foreach (var s in new[] { "0.25", "0.5", "1", "1.5", "2" }) speed.Items.Add(L.T("speed." + s));
        speed.SelectedIndex = 2;
        speed.SelectionChanged += (_, _) => { if (playing) video.SpeedRatio = SelectedSpeed; };
        measureButton.Content = measureLabel;
        measureButton.Click += (_, _) => Guard(Measure);
        autoPlay.Content = new TextBlock { Text = L.T("w.autoPlay"), TextWrapping = TextWrapping.Wrap };
        autoAdvance.Content = new TextBlock { Text = L.T("check.autoAdvance"), TextWrapping = TextWrapping.Wrap };
        excludedNext.Content = new TextBlock { Text = L.T("check.excludedNext"), TextWrapping = TextWrapping.Wrap };
        excludedNext.Checked += (_, _) => UpdateNow();
        excludedNext.Unchecked += (_, _) => UpdateNow();
        cycleBox.TextChanged += (_, _) => UpdateNow();
        nowRating.ToolTip = L.T("title.rating");

        // Video
        video.Opened += () =>
        {
            ready = video.DurationMs > 0;
            timeline.IsEnabled = ready;
            if (ready) timeline.Maximum = Math.Max(1, video.DurationMs);
            SetStatus(ready ? (current?.IsSampling == true ? L.T("s.ready") : StepList.Count > 0 ? L.T("status.ready") : L.T("status.addSteps")) : L.T("status.noDuration"));
            if (ready && resumeAt is long at)
            {
                resumeAt = null;
                long target = StudyRules.ClipBase(clip) + ResumeTarget(StudyRules.LocalMs(at), (long)timeline.Maximum);
                video.PositionMs = StudyRules.LocalMs(target);
                playFrom = target;
                UpdatePosition();
                // İletide kaydın bittiği an yazılır; video ise oynatılabilsin diye birkaç kare önceye konur.
                if (CurrentStep is StepDef st) SetStatus(L.T("status.resume", ("at", L.Clock(Math.Min(at, VideoEnd))), ("step", st.Name), ("cycle", cycleBox.Text)));
            }
            if (ready && clipNote is string added) { SetStatus(added); clipNote = null; }
            // İş örneklemesi videonun başından değil rastgele bir andan başlar.
            if (ready && current is { IsSampling: true } && !ClipSamples.Any() && current.Categories.Count > 0) GoRandomMoment();
            RenderSegments();
        };
        video.Failed += detail =>
        {
            ready = playing = false;
            timeline.IsEnabled = false;
            StopMeasure();
            SetStatus(L.T("status.videoError") + (detail.Length > 0 ? $" ({detail})" : ""));
        };
        video.Ended += () => { Pause(); UpdatePosition(); };
        // Ölçerken çizgi sürüklenirse video durur: kullanıcı adımın bittiği kareyi arıyordur.
        timeline.ValueChanged += (_, e) =>
        {
            if (syncingTimeline || !ready) return;
            if (anchor.HasValue) Pause();
            Seek(StudyRules.ClipBase(clip) + (long)e.NewValue);
        };
        playButton = Btn("btn.play", () => { if (playing) Pause(); else Play(); });
        segments.SizeChanged += (_, _) => RenderSegments();
        var frame = new Border { Background = Brushes.Black, Child = video, MinHeight = 200 };
        var controls = Ui.Stack(segments, timeline,
            Ui.Row(position, playButton,
                Btn("btn.back", () => Nudge(-100), tipKey: "title.back"), Btn("btn.forward", () => Nudge(100), tipKey: "title.forward"),
                Ui.Field(L.T("field.speed"), speed), Btn("btn.relink", Relink)),
            legend, BuildClipRow());
        var player = new DockPanel { Margin = new Thickness(0, 0, 10, 0) };
        DockPanel.SetDock(controls, Dock.Bottom);
        player.Children.Add(controls);
        player.Children.Add(frame);

        // Adımlar: yalnız seçim ve hızlı ekleme; tanımlar Hazırlık sekmesindeki tablodan (v2.2).
        newStep.PreviewKeyDown += (_, e) => { if (e.Key == Key.Enter) { e.Handled = true; if (newStep.Text.Trim().Length > 0) Guard(AddStep); } };
        var editSteps = Btn("btn.editSteps", () => tabs.SelectedIndex = TabSetup);
        editSteps.Margin = new Thickness(10, 0, 0, 4);
        var stepsHead = new DockPanel();
        var stepsHint = Ui.Hint(L.T("steps.hint"));
        DockPanel.SetDock(stepsHint, Dock.Right);
        stepsHead.Children.Add(stepsHint);
        stepsHead.Children.Add(Ui.Text(L.T("h.steps"), 14, true));
        addStepBox.Header = L.T("w.addStep");
        addStepBox.Content = Ui.Row(Ui.Field(L.T("field.newStep"), Ui.WithPlaceholder(newStep, L.T("placeholder.newStep"))),
                Ui.Field(L.T("field.class"), newStepClass), Btn("btn.addStep", AddStep), editSteps);
        var stepsBox = Ui.Box(Ui.Stack(stepsHead, stepsPanel, addStepBox));

        // Sıradaki kayıt
        var cycleField = Ui.Field(L.T("field.cycle"), Ui.Row(Btn("d.minus", () => SetCycle(CycleValue() - 1), tipKey: "title.cycleDown"), cycleBox,
            Btn("d.plus", () => SetCycle(CycleValue() + 1), tipKey: "title.cycleUp")));
        var nowBox = Ui.Box(Ui.Row(
            Ui.Field(L.T("now.label"), Ui.Stack(nowStep, nowNote, nowLive)),
            excludedNext));

        // Kayıtlar
        Ui.Columns(observations, (L.T("th.start"), "Start", true), (L.T("th.end"), "End", true), (L.T("th.duration"), "Duration", true),
            (L.T("th.step"), "Step", false), (L.T("th.class"), "Class", false), (L.T("th.excluded"), "Excluded", false),
            (L.T("th.cycle"), "Cycle", true), (L.T("th.rating"), "Rating", true), (L.T("th.note"), "Note", false));
        observations.MinHeight = 140;
        // v2.2: Ctrl/Shift ile çoklu seçim → toplu düzenleme; tek seçim → kayıt düzenleyici.
        observations.SelectionMode = DataGridSelectionMode.Extended;
        observations.SelectionChanged += (_, _) =>
        {
            if (suppressSelection) return;
            var picked = observations.SelectedItems.OfType<ObservationRow>().Select(r => r.Source).ToList();
            bulkSelection.Clear();
            if (picked.Count > 1) foreach (var o in picked) bulkSelection.Add(o);
            UpdateBulk();
            if (picked.Count != 1) { if (selectedRow != null) SelectRow(null); return; }
            SelectRow(picked[0]);
            // Kaydın başına gider; süren ölçüm kesilmez.
            if (ready || StudyRules.ClipOf(picked[0].StartMs) != clip) Seek(picked[0].StartMs);
        };
        filterStep.SelectionChanged += (_, _) => { if (!fillingFilters) RefreshObservations(); };
        filterCycle.SelectionChanged += (_, _) => { if (!fillingFilters) RefreshObservations(); };
        var selectAll = Btn("bulk.all", () => { observations.Focus(); observations.SelectAll(); });
        var filterRow = Ui.Row(Ui.Field(L.T("filter.step"), filterStep), Ui.Field(L.T("filter.cycle"), filterCycle), obsCount, selectAll);

        // Alçak pencerede alanlar kendi içinde kayar: tablo ve düğmeler her zaman görünür.
        var rowFields = new ScrollViewer
        {
            VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled,
            Content = Ui.Stack(
                Ui.Row(Ui.Field(L.T("field.step"), rowStep), Ui.Field(L.T("field.class"), rowClass), Ui.Field(L.T("field.cycle"), rowCycle), Ui.Field(L.T("check.excluded"), rowMark), Ui.Field(L.T("field.rating"), Ui.WithPlaceholder(rowRating, L.T("placeholder.rating"))),
                    Ui.Field(L.T("field.rowNote"), Ui.WithPlaceholder(rowNote, L.T("placeholder.rowNote")))),
                Ui.Row(Ui.Field(L.T("th.start"), rowStart), PositionButton("btn.startAtPosition", rowStart), Ui.Field(L.T("th.end"), rowEnd), PositionButton("btn.endAtPosition", rowEnd)),
                Ui.Hint(L.T("row.timesHint")))
        };
        rowEditor.Child = Ui.Stack(
            Ui.Text(L.T("h.rowEditor"), 14, true),
            rowFields,
            Ui.Row(Btn("btn.editRow", EditRow, primary: true), Btn("btn.deleteRow", DeleteRow, danger: true),
                Btn("btn.rowClose", () => { SelectRow(null); RefreshObservations(); })));
        rowEditor.Background = Ui.Paper;
        rowEditor.BorderBrush = Ui.Line;
        rowEditor.BorderThickness = new Thickness(1);
        rowEditor.CornerRadius = new CornerRadius(6);
        rowEditor.Padding = new Thickness(12, 8, 12, 8);
        rowEditor.Margin = new Thickness(0, 8, 0, 0);
        rowEditor.Visibility = Visibility.Collapsed;
        // Gelişmiş: kayıt temposu, paralel aralık, adım görseli (adım kartları açıksa).
        frameButton = Btn("btn.stepFrame", SetStepFrame, tipKey: "title.stepFrame");
        frameButton.Margin = new Thickness(14, 0, 6, 4);
        var interval = new Expander
        {
            Header = L.T("w.advanced"), Margin = new Thickness(0, 2, 0, 6),
            Content = Ui.Stack(autoPlay, autoAdvance, cycleField,
                Ui.Row(Ui.Field(L.T("field.rating"), Ui.WithPlaceholder(nowRating, L.T("placeholder.rating"))), Ui.Hint(L.T("rating.hint"))),
                Ui.Hint(L.T("measure.hint")),
                Ui.Row(Btn("btn.markStart", MarkStart), Btn("btn.addMarked", AddMarked), frameButton))
        };

        stopButton = Btn("w.stop", () => { if (anchor.HasValue) { StopMeasure(); SetStatus(L.T("status.stopped")); } });
        stopButton.Visibility = Visibility.Collapsed;
        // İlerleme: kaç tam çevrim ölçüldü, önerilen en az sayı ve sonuca geçiş
        var goResult = Btn("w.goResult", () => { Pause(); tabs.SelectedIndex = TabAnalysis; });
        goResult.VerticalAlignment = VerticalAlignment.Center;
        goResult.Margin = new Thickness(12, 0, 0, 0);
        var progressRow = new DockPanel();
        DockPanel.SetDock(goResult, Dock.Right);
        progressRow.Children.Add(goResult);
        progressRow.Children.Add(progressText);
        progressBox = Ui.Box(progressRow, Ui.Brush("#ECF5F8"));
        progressBox.Visibility = Visibility.Collapsed;
        var recorder = Ui.Stack(nowBox,
            Ui.Row(measureButton, stopButton, Btn("btn.undo", UndoLast, tipKey: "title.undo")),
            progressBox, stepsBox, interval,
            KeysHelp("shortcuts", L.T("help.measure.body")));
        recorder.Margin = new Thickness(2, 8, 2, 0);
        var records = new DockPanel { Margin = new Thickness(2, 8, 2, 0) };
        var editors = Ui.Stack(rowEditor, BuildBulkEditor());
        DockPanel.SetDock(filterRow, Dock.Top);
        DockPanel.SetDock(editors, Dock.Bottom);
        records.Children.Add(filterRow);
        records.Children.Add(editors);
        records.Children.Add(observations);
        // 200: tablonun en az yüksekliği (başlık ve iki üç satır) ile düzenleyicinin başlığı, düğmeleri ve boşlukları
        records.SizeChanged += (_, _) => rowFields.MaxHeight = Math.Max(90, records.ActualHeight - filterRow.ActualHeight - 200);
        measureTabs.Items.Add(new TabItem
        {
            Header = L.T("w.sub.rec"),
            Content = new ScrollViewer { Content = recorder, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled }
        });
        recordsTab.Header = L.T("w.sub.list", ("n", 0));
        recordsTab.Content = records;
        measureTabs.Items.Add(recordsTab);
        var sideScroll = measureTabs;
        timeSide = sideScroll;
        samplingSide = BuildSamplingSide();
        var sideHost = new Grid();
        sideHost.Children.Add(sideScroll);
        sideHost.Children.Add(samplingSide);
        samplingSide.Visibility = Visibility.Collapsed;

        var split = new Grid();
        split.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(55, GridUnitType.Star) });
        split.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(45, GridUnitType.Star), MinWidth = 420 });
        split.Children.Add(player);
        Grid.SetColumn(sideHost, 1);
        split.Children.Add(sideHost);
        var root = new DockPanel { Margin = new Thickness(12) };
        approvedNoteBox = Ui.Box(approvedNote, Ui.NoteBack, Ui.NoteLine);
        approvedNoteBox.Visibility = Visibility.Collapsed;
        var head = Ui.Stack(status, approvedNoteBox);
        DockPanel.SetDock(head, Dock.Top);
        root.Children.Add(head);
        root.Children.Add(split);
        return root;
    }

    private void SetStatus(string text) => status.Text = text;

    /// <summary>"Kısayollar ve terimler": kısayol satırı ve terim açıklamaları tek yerde.</summary>
    private static Expander KeysHelp(string shortcutsKey, string terms)
    {
        var help = Ui.Help(L.T("w.keysHelp"), terms);
        ((StackPanel)help.Content).Children.Insert(0, Ui.Hint(L.T(shortcutsKey)));
        return help;
    }

    private void ShowRecorder() => measureTabs.SelectedIndex = 0;
    private void ShowRecords()
    {
        tabs.SelectedIndex = TabMeasure;
        measureTabs.SelectedIndex = 1;
    }

    /// <summary>Ölçüm düğmesi: ölçmeden önce "Başla", ölçerken biten adımın adı ("Koliyi al" bitti).</summary>
    private void SyncMeasure()
    {
        measureLabel.Text = anchor is null || CurrentStep is not StepDef st ? L.T("btn.start") : L.T("w.measureStep", ("step", st.Name));
        measureButton.ToolTip = measureLabel.Text;
        AutomationProperties.SetName(measureButton, measureLabel.Text);
        stopButton.Visibility = anchor.HasValue ? Visibility.Visible : Visibility.Collapsed;
    }

    private void RenderProgress()
    {
        bool any = current is { IsSampling: false } && current.Observations.Count > 0;
        progressBox.Visibility = any ? Visibility.Visible : Visibility.Collapsed;
        if (!any) return;
        int n = StudyRules.FullCycles(current!), min = 0;
        (min, int? table) = StudyRules.RecommendedCycles(current!);
        progressText.Text = L.T(n >= min ? "w.progress.enough" : "w.progress.more", ("n", n), ("min", min))
            + (table > Math.Max(min, n) ? " " + L.T("w.progress.table", ("n", table)) : "");
    }

    // ------------------------------------------------------------ v2.5: bir etütte birden çok video

    private int clip;              // oynatıcıdaki video (0: ilk video)
    private string? clipNote;      // video açılınca durum satırında gösterilecek ileti
    private bool fillingClips;
    private readonly ComboBox clipCombo = new() { MinWidth = 180, MaxWidth = 260, MinHeight = 28 };
    private readonly TextBox clipOperator = Ui.Input(130);
    private WrapPanel clipRow = null!;
    private Button clipRemove = null!;

    /// <summary>Oynatıcıdaki videonun sonu (etüt zamanında).</summary>
    private long VideoEnd => StudyRules.ClipBase(clip) + (long)timeline.Maximum;
    private IEnumerable<Observation> ClipObservations => (current?.Observations ?? new()).Where(o => StudyRules.ClipOf(o.StartMs) == clip);
    private IEnumerable<Sample> ClipSamples => (current?.Samples ?? new()).Where(x => StudyRules.ClipOf(x.AtMs ?? 0) == clip);
    /// <summary>Videonun bu bilgisayardaki yolu.</summary>
    private static string ClipPath(Study study, int clip) => clip == 0 ? study.Video : clip <= study.ExtraVideos.Count ? study.ExtraVideos[clip - 1].Path ?? "" : "";

    /// <summary>Kaydın hesaptaki yeri: ilk seçenek (etiketi first) "", ardından isteğe bağlı "in", "unreliable", "loss", "error".</summary>
    private static ComboBox MarkCombo(string first, bool withIn = false)
    {
        var items = new List<(string, string)>();
        if (withIn) items.Add(("in", L.T("mark.in")));
        items.Add(("unreliable", L.T("mark.unreliable")));
        items.Add(("loss", L.T("mark.loss")));
        items.Add(("error", L.T("mark.error")));
        var combo = Ui.TagCombo(items, 300);
        ((ComboBoxItem)combo.Items[0]).Content = L.T(first);
        return combo;
    }

    private UIElement BuildClipRow()
    {
        clipRemove = Btn("w.clip.remove", RemoveClip);
        clipRow = Ui.Row(Ui.Field(L.T("w.clip.label"), clipCombo), Ui.Field(L.T("w.clip.operator"), clipOperator), clipRemove);
        clipRow.Visibility = Visibility.Collapsed;
        clipCombo.SelectionChanged += (_, _) =>
        {
            if (fillingClips || current == null || clipCombo.SelectedIndex < 0) return;
            int next = clipCombo.SelectedIndex;
            var own = current.Observations.Where(o => StudyRules.ClipOf(o.StartMs) == next).Select(o => (long?)o.EndMs).DefaultIfEmpty(null).Max();
            Guard(() => SwitchClip(next, own));
        };
        clipOperator.LostFocus += (_, _) => Guard(SaveClipOperator);
        var add = Btn("w.clip.add", () => { if (current != null && PickVideo() is string path) AddClip(path); }, tipKey: "w.clip.addHint");
        add.HorizontalAlignment = HorizontalAlignment.Left;
        return Ui.Stack(clipRow, add);
    }

    private void RenderClips()
    {
        if (current is not Study study) return;
        fillingClips = true;
        clipCombo.Items.Clear();
        for (int i = 0; i < StudyRules.VideoCount(study); i++) clipCombo.Items.Add(L.T("w.clip.option", ("n", i + 1), ("name", StudyRules.ClipName(study, i))));
        clipCombo.SelectedIndex = clip;
        clipOperator.Text = StudyRules.ClipOperator(study, clip);
        clipRow.Visibility = study.ExtraVideos.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
        clipRemove.Visibility = clip > 0 ? Visibility.Visible : Visibility.Collapsed;
        fillingClips = false;
    }

    /// <summary>Başka videoya geçer (süren ölçüm biter); at verilirse video açılınca o konuma gider.</summary>
    private void SwitchClip(int next, long? at = null)
    {
        StopMeasure();
        selectedStart = null;
        clip = next;
        resumeAt = at;
        LoadVideo();
        RenderSegments();
    }

    private void SaveClipOperator()
    {
        if (current is not Study study || clipRow.Visibility != Visibility.Visible) return;
        string name = clipOperator.Text.Trim();
        if (name == StudyRules.ClipOperator(study, clip)) return;
        if (clip == 0)
        {
            study.Info = StudyRules.CleanInfo(new Dictionary<string, string>(study.Info) { ["Operator"] = name });
            LoadInfo();
        }
        else study.ExtraVideos[clip - 1].Operator = name.Length > 0 ? name[..Math.Min(name.Length, StudyRules.MaxText)] : null;
        Save();
    }

    private void AddClip(string path)
    {
        if (current is not Study study) return;
        if (StudyRules.VideoCount(study) >= StudyRules.MaxVideos) throw Error("w.clip.max", ("n", StudyRules.MaxVideos));
        Pause();
        study.ExtraVideos.Add(new ExtraVideo { Name = System.IO.Path.GetFileName(path), Path = path });
        // Yeni videoda ölçüm ilk adımdan ve yeni bir çevrimden başlar.
        flow.Index = 0;
        flow.Resume = null;
        if (study.Observations.Count > 0) SetCycle(study.Observations.Max(o => o.Cycle) + 1);
        RenderSteps();
        Save();
        clipNote = L.T(study.IsSampling ? "w.clip.addedS" : "w.clip.added", ("n", study.ExtraVideos.Count + 1), ("cycle", cycleBox.Text));
        SwitchClip(study.ExtraVideos.Count);
        clipOperator.Focus();
    }

    private void RemoveClip()
    {
        if (current is not Study study || clip == 0) return;
        int n = ClipObservations.Count() + ClipSamples.Count();
        if (n > 0) throw Error("w.clip.removeUsed", ("n", n));
        // Sonraki videoların kayıtları bir dilim geri kayar.
        int removed = clip;
        long Back(long ms) => StudyRules.ClipOf(ms) > removed ? ms - StudyRules.ClipMs : ms;
        foreach (var o in study.Observations) { o.StartMs = Back(o.StartMs); o.EndMs = Back(o.EndMs); }
        foreach (var x in study.Samples) if (x.AtMs is long at) x.AtMs = Back(at);
        foreach (var st in study.Steps) if (st.FrameMs is long f) st.FrameMs = StudyRules.ClipOf(f) == removed ? null : Back(f);
        study.ExtraVideos.RemoveAt(removed - 1);
        Save();
        SwitchClip(0);
        RefreshObservations();
        RenderSampling();
        SetStatus(L.T("w.clip.removed"));
    }

    // ------------------------------------------------------------ video

    private void LoadVideo()
    {
        RenderClips();
        Pause();
        video.Close();
        ready = false;
        timeline.IsEnabled = false;
        position.Text = L.Clock(0);
        syncingTimeline = true;
        timeline.Value = 0;
        syncingTimeline = false;
        segments.Children.Clear();
        string path = current is null ? "" : ClipPath(current, clip);
        if (current == null || !File.Exists(path))
        {
            string expected = current is null ? "" : StudyRules.ClipName(current, clip);
            SetStatus(string.IsNullOrEmpty(expected) ? L.T("status.noVideo") : L.T("status.noVideoExpected", ("name", expected)));
            return;
        }
        SetStatus(L.T("status.opening"));
        playFrom = null;
        video.Open(path);
    }

    private void Relink()
    {
        if (current == null || PickVideo() is not string path) return;
        string expected = StudyRules.ClipName(current, clip);
        bool used = ClipObservations.Any();
        string note = string.IsNullOrEmpty(expected) ? "" : L.T("relink.note", ("name", expected))
            + (clip == 0 && current.OriginalVideoName.Length > 0 ? L.T("relink.original", ("name", current.OriginalVideoName)) : "");
        string differs = !string.IsNullOrEmpty(expected) && !string.Equals(System.IO.Path.GetFileName(path), expected, StringComparison.OrdinalIgnoreCase)
            ? L.T("relink.differs", ("name", System.IO.Path.GetFileName(path))) : "";
        if (used && !Ask(L.T("relink.confirm", ("note", note), ("differs", differs)), L.T("title.relink"))) return;
        // Ölçüm yokken de farklı adlı dosya için sorulur (beklenen ad sessizce değişmesin; tarayıcıyla aynı, C51).
        if (!used && differs.Length > 0 &&
            !Ask(L.T("relink.differsOnly", ("name", System.IO.Path.GetFileName(path)), ("expected", expected)), L.T("title.relink"))) return;
        // İlk ad korunur: farklı adlı video bağlanınca beklenen adın yerine geçer ama ilk ad kaybolmaz (C51).
        if (clip == 0) StudyRules.RelinkVideo(current, path);
        else { current.ExtraVideos[clip - 1].Name = System.IO.Path.GetFileName(path); current.ExtraVideos[clip - 1].Path = path; }
        Save();
        StopMeasure();
        selectedStart = null;
        LoadVideo();
    }

    /// <summary>Kaldığın yere dönüş konumu: videonun tam sonu değil, son kareden biraz önce (sonda Oynat bir şey yapmıyordu).</summary>
    internal static long ResumeTarget(long at, long duration) => Math.Max(0, Math.Min(at, duration - EndMarginMs));
    private const long EndMarginMs = 250;

    private void Play()
    {
        if (!ready) return;
        long? from = playFrom;
        playFrom = null;
        // Video sona gelmişse Oynat baştan başlatır. Sondaki MediaElement Play() çağrısını yok sayar; önce Stop gerekir.
        if (from is null && PositionMs >= VideoEnd - EndMarginMs) from = StudyRules.ClipBase(clip);
        if (from is long f)
        {
            video.Stop();
            video.PositionMs = StudyRules.LocalMs(f);
        }
        video.SpeedRatio = SelectedSpeed;
        video.Play();
        playing = true;
        playButton.Content = L.T("btn.pause");
        // Yalnız Oynat'a basılırsa hiçbir şey kaydedilmez; bunu ekranda söyle.
        if (anchor is null && current is { IsSampling: false } && StepList.Count > 0) SetStatus(L.T("w.status.watching"));
    }

    private void Pause()
    {
        if (ready && playing) video.Pause();
        playing = false;
        if (playButton != null) playButton.Content = L.T("btn.play");
    }

    /// <summary>İnce konumlama: videoyu duraklatır ve en fazla 1 sn ileri/geri alır.</summary>
    private void Nudge(long deltaMs)
    {
        RequireVideo();
        deltaMs = Math.Clamp(deltaMs, -NudgeMaxMs, NudgeMaxMs);
        Pause();
        long target = Math.Clamp(PositionMs + deltaMs, StudyRules.ClipBase(clip), VideoEnd);
        playFrom = target;
        video.PositionMs = StudyRules.LocalMs(target);
        UpdatePosition();
        if (anchor is long start && target <= start) SetStatus(L.T("status.nudgeBehind", ("s", L.Num3(StudyRules.LocalMs(start) / 1000d))));
    }

    /// <summary>Etüt zamanındaki konum: videodaki konum + videonun dilimi.</summary>
    private long PositionMs => !playing && playFrom is long from ? from : StudyRules.ClipBase(clip) + (long)Math.Round(video.PositionMs);

    private void UpdatePosition()
    {
        if (!ready) return;
        long now = PositionMs;
        syncingTimeline = true;
        timeline.Value = StudyRules.LocalMs(now);
        syncingTimeline = false;
        position.Text = L.Clock(StudyRules.LocalMs(now));
        UpdateLive(now);
    }

    /// <summary>Konum değişikliği ardışık ölçümü kesmez; adımın bittiği kare bulunup Ölç'e basılabilir.</summary>
    private void Seek(long time)
    {
        // Kayıt başka bir videodaysa önce o videoya geçilir.
        if (StudyRules.ClipOf(time) != clip) { SwitchClip(StudyRules.ClipOf(time), time); return; }
        video.PositionMs = StudyRules.LocalMs(time);
        if (!playing) playFrom = time;
        position.Text = L.Clock(StudyRules.LocalMs(time));
        if (anchor is long start)
            SetStatus(L.T(time > start ? "status.measuring" : "status.nudgeBehind", ("s", L.Num3(StudyRules.LocalMs(start) / 1000d))));
        UpdateLive(time);
    }

    private void RequireVideo()
    {
        if (!ready || current == null) throw Error("msg.needVideo");
    }

    private void OnShortcut(object sender, KeyEventArgs e)
    {
        if (tabs.SelectedIndex != TabMeasure || current == null || Ui.IsTyping()) return;
        var modifiers = Keyboard.Modifiers;
        long step = modifiers.HasFlag(ModifierKeys.Shift) ? 1000 : modifiers.HasFlag(ModifierKeys.Control) ? 40 : 100;
        int digit = e.Key is >= Key.D1 and <= Key.D9 ? e.Key - Key.D1 : e.Key is >= Key.NumPad1 and <= Key.NumPad9 ? e.Key - Key.NumPad1 : -1;
        bool sampling = current.IsSampling;
        if (digit >= 0 && modifiers == ModifierKeys.None) { Guard(() => { if (sampling) RecordSample(digit); else SelectStep(digit); }); e.Handled = true; return; }
        if (sampling && e.Key == Key.Enter) { Guard(GoRandomMoment); e.Handled = true; return; }
        if (sampling && e.Key == Key.Z && modifiers == ModifierKeys.Control) { Guard(UndoSample); e.Handled = true; return; }
        switch (e.Key)
        {
            case Key.Space: Guard(() => { if (playing) Pause(); else Play(); }); break;
            case Key.Enter: Guard(Measure); break;
            case Key.Escape:
                if (anchor.HasValue) { StopMeasure(); SetStatus(L.T("status.stopped")); }
                break;
            case Key.Left: Guard(() => Nudge(-step)); break;
            case Key.Right: Guard(() => Nudge(step)); break;
            case Key.X when modifiers == ModifierKeys.None: excludedNext.IsChecked = excludedNext.IsChecked != true; break;
            case Key.Add or Key.OemPlus: Guard(() => SetCycle(CycleValue() + 1)); break;
            case Key.Subtract or Key.OemMinus: Guard(() => SetCycle(CycleValue() - 1)); break;
            case Key.Z when modifiers == ModifierKeys.Control: Guard(UndoLast); break;
            default: return;
        }
        e.Handled = true;
    }

    // ------------------------------------------------------------ zaman çizgisindeki ölçülen aralıklar

    private static readonly Brush ExcludedBrush = MakeHatch("#C7D0D6", "#8a979f");
    private static readonly Brush UnreliableBrush = MakeHatch("#F6EBD3", "#b7791f");
    private static readonly Brush LossBrush = MakeHatch("#FBE3DA", "#d95f3b");
    private static Brush MarkBrush(Observation o) => o.Mark switch { "loss" => LossBrush, "error" => ExcludedBrush, "unreliable" => UnreliableBrush, _ => Ui.ClassBrush(o.Classification) };
    private static Brush MakeHatch(string back, string line)
    {
        var group = new DrawingGroup();
        group.Children.Add(new GeometryDrawing(Ui.Brush(back), null, new RectangleGeometry(new Rect(0, 0, 6, 6))));
        group.Children.Add(new GeometryDrawing(null, new Pen(Ui.Brush(line), 1.4), new LineGeometry(new Point(0, 6), new Point(6, 0))));
        var brush = new DrawingBrush(group) { TileMode = TileMode.Tile, Viewport = new Rect(0, 0, 6, 6), ViewportUnits = BrushMappingMode.Absolute };
        brush.Freeze();
        return brush;
    }

    private void RenderSegments()
    {
        segments.Children.Clear();
        legend.Children.Clear();
        double total = timeline.Maximum, width = segments.ActualWidth;
        if (current == null || !ready || !(total > 0) || width <= 0) return;
        foreach (var x in current.IsSampling ? ClipSamples : Array.Empty<Sample>())
        {
            var tick = new Rectangle { Width = 2, Height = 10, Fill = Ui.ClassBrush(CategoryClass(x.Category)), ToolTip = $"{x.Category} · {L.Clock(x.AtMs ?? 0)}" };
            Canvas.SetLeft(tick, StudyRules.LocalMs(x.AtMs ?? 0) / total * width - 1);
            segments.Children.Add(tick);
        }
        foreach (var o in ClipObservations)
        {
            var seg = new Rectangle
            {
                Height = 10, Width = Math.Max(1, (o.EndMs - o.StartMs) / total * width),
                Fill = MarkBrush(o), Stroke = Ui.Paper, StrokeThickness = 0.5,
                ToolTip = $"{o.Step} · {L.Seconds(o.Seconds)} · {L.T("th.cycle")} {o.Cycle}"
            };
            Canvas.SetLeft(seg, StudyRules.LocalMs(o.StartMs) / total * width);
            segments.Children.Add(seg);
        }
        segments.Children.Add(liveSegment);
        var used = ClipObservations.Select(o => o.Mark.Length > 0 ? o.Mark : o.Classification).ToHashSet();
        foreach (var c in new[] { "VA", "SVA", "NVA", "", "loss", "unreliable", "error" }.Where(used.Contains))
        {
            var swatch = new Rectangle { Width = 10, Height = 10, Fill = c == "error" ? ExcludedBrush : c == "loss" ? LossBrush : c == "unreliable" ? UnreliableBrush : Ui.ClassBrush(c), Margin = new Thickness(0, 0, 4, 0), VerticalAlignment = VerticalAlignment.Center };
            legend.Children.Add(swatch);
            legend.Children.Add(new TextBlock { Text = c is "loss" or "unreliable" or "error" ? L.T("mark.short." + c) : c == "" ? L.T("summary.noClass") : c, Foreground = Ui.Soft, FontSize = 12, Margin = new Thickness(0, 0, 12, 0) });
        }
        UpdateLive(PositionMs);
    }

    /// <summary>Süren ölçüm: zaman çizgisinde açık aralık ve Sıradaki kayıt kutusunda geçen süre.</summary>
    private void UpdateLive(long now)
    {
        double total = timeline.Maximum, width = segments.ActualWidth;
        if (anchor is not long start)
        {
            liveSegment.Visibility = Visibility.Collapsed;
            nowLive.Visibility = Visibility.Collapsed;
            return;
        }
        nowLive.Visibility = Visibility.Visible;
        nowLive.Text = now > start ? L.T("now.live", ("s", L.Num3((now - start) / 1000d))) : L.T(now == start ? "now.liveAtStart" : "now.liveBehind");
        if (total > 0 && width > 0 && now > start)
        {
            liveSegment.Visibility = Visibility.Visible;
            liveSegment.Width = Math.Max(1, (now - start) / total * width);
            Canvas.SetLeft(liveSegment, StudyRules.LocalMs(start) / total * width);
        }
        else liveSegment.Visibility = Visibility.Collapsed;
    }

    // ------------------------------------------------------------ adım listesi

    private void RenderSteps()
    {
        stepsPanel.Children.Clear();
        var list = StepList;
        flow.Clamp(list.Count);
        if (list.Count == 0) stepsPanel.Children.Add(Ui.Hint(L.T("steps.empty")));
        // v2.2.1: adım düğmesinde yeterlilik göstergesi (geçerli ölçüm / gereken; yeterliyse ✓)
        Dictionary<string, StepResult> progress;
        try { progress = current is { IsSampling: false } ? Analysis.Steps(current).ToDictionary(r => r.Step) : new(); }
        catch (ArgumentException) { progress = new(); }
        for (int i = 0; i < list.Count; i++)
        {
            var st = list[i];
            bool on = i == flow.Index;
            var content = new StackPanel { Orientation = Orientation.Horizontal };
            content.Children.Add(new Border
            {
                Background = on ? Ui.Brush("#2E5168") : Ui.Brush("#E3EAEE"), CornerRadius = new CornerRadius(3), Padding = new Thickness(5, 0, 5, 0), Margin = new Thickness(0, 0, 6, 0),
                Child = new TextBlock { Text = i < 9 ? (i + 1).ToString() : "·", FontSize = 11.5, Foreground = on ? Brushes.White : Ui.Soft }
            });
            content.Children.Add(new TextBlock { Text = st.Name, Foreground = on ? Brushes.White : Ui.Ink });
            if (st.Classification.Length > 0)
                content.Children.Add(new Border
                {
                    BorderBrush = Ui.ClassBrush(st.Classification), BorderThickness = new Thickness(3, 0, 0, 0), Margin = new Thickness(6, 0, 0, 0), Padding = new Thickness(4, 0, 0, 0),
                    Child = new TextBlock { Text = st.Classification, FontSize = 11.5, FontWeight = FontWeights.SemiBold, Foreground = on ? Brushes.White : Ui.Ink }
                });
            // Düz düğme: seçili adım koyu zeminde (ToggleButton'ın sistem vurgusu açık mavide beyaz yazıyı okunmaz yapıyordu).
            string? tip = null;
            if (progress.TryGetValue(st.Name, out var pr) && pr.Count > 0)
            {
                string text;
                if (pr.Sufficiency == "Yeterli") { text = "✓ " + pr.Count; tip = L.T("steps.progressOk", ("n", pr.Count)); }
                else if (pr.Sufficiency == "Yetersiz") { int req = StudyRules.RequiredObservations(pr, current!.Settings); text = $"{pr.Count}/{req}"; tip = L.T("steps.progress", ("n", pr.Count), ("req", req)); }
                else { text = pr.Count.ToString(); tip = L.T("steps.progressNa", ("n", pr.Count)); }
                content.Children.Add(new Border
                {
                    Background = on ? Ui.Brush("#2E5168") : Ui.Brush("#EEF3F6"), CornerRadius = new CornerRadius(3), Padding = new Thickness(5, 0, 5, 0), Margin = new Thickness(6, 0, 0, 0),
                    Child = new TextBlock { Text = text, FontSize = 11.5, Foreground = on ? Brushes.White : pr.Sufficiency == "Yeterli" ? Ui.Brush("#12784A") : Ui.Soft }
                });
            }
            var chip = new Button
            {
                Content = content, Padding = new Thickness(10, 5, 10, 5), Margin = new Thickness(0, 0, 6, 6),
                Background = on ? Ui.Accent : Ui.Paper, BorderBrush = on ? Ui.Accent : Ui.Line,
                ToolTip = string.Join("\n", new[] { st.Note, tip }.Where(x => !string.IsNullOrEmpty(x))) is { Length: > 0 } t ? t : null
            };
            int index = i;
            chip.Click += (_, _) => Guard(() => SelectStep(index));
            chip.SetValue(AutomationProperties.NameProperty, st.Name + (on ? " ✓" : ""));
            stepsPanel.Children.Add(chip);
        }
        UpdateNow();
    }

    private void UpdateNow()
    {
        var st = CurrentStep;
        if (stopButton != null) SyncMeasure();
        string cycle = cycleBox.Text.Trim().Length > 0 ? cycleBox.Text.Trim() : "?";
        nowStep.Text = st is null ? L.T("now.none") : L.T("now.value", ("step", st.Name), ("cycle", cycle)) + (excludedNext.IsChecked == true ? " · " + L.T("now.excluded") : "");
        nowNote.Text = st?.Note is string note ? L.T("now.note", ("note", note)) : "";
        nowNote.Visibility = st?.Note is null ? Visibility.Collapsed : Visibility.Visible;
    }

    /// <summary>Elle adım seçimi. Önceki adım hatırlanır: araya giren kapsam dışı kayıttan sonra sıra oraya döner.</summary>
    private void SelectStep(int index)
    {
        flow.Select(index, StepList.Count);
        RenderSteps();
    }

    /// <summary>table: false iken Hazırlık tablosu yeniden çizilmez (alan değişikliğinde odak kaybolmasın).</summary>
    private void SaveSteps(bool table = true)
    {
        if (current == null) return;
        current.Steps = StudyRules.CleanSteps(current.Steps);
        RenderSteps();
        if (table) RenderStepTable();
        Save();
    }

    private void AddStep() => AddStepFrom(newStep, newStepClass);

    // ------------------------------------------------------------ çevrim

    private void SetCycle(int n)
    {
        cycleBox.Text = Math.Max(1, n).ToString();
        UpdateNow();
    }

    private int CycleValue() => PositiveInt(cycleBox.Text, "name.cycle");

    // ------------------------------------------------------------ ölçüm

    private void StopMeasure()
    {
        anchor = null;
        overlapOk = false;
        SyncMeasure();
        UpdateLive(0);
    }

    private void Measure()
    {
        RequireVideo();
        if (CurrentStep is not StepDef step) throw Error("msg.noSteps");
        long now = PositionMs;
        // Eşzamanlı (iç iş) adım başka kayıtların içinde olabilir; o adımların kayıtları da engel sayılmaz (tarayıcı v2.3).
        var inner = StudyRules.ConcurrentSteps(current!);
        if (anchor is not long start)
        {
            // Ölçülmüş bir aralığın içinden başlamak üst üste kayıt üretir: sor ya da son kaydın sonuna git (VZE-02).
            if (!inner.Contains(step.Name) && StudyRules.RecordAt(ClipObservations, now, inner) is Observation inside)
            {
                long last = ClipObservations.Max(o => o.EndMs);
                int choice = Choose(L.T("msg.overlapStart", RecordText(inside)), L.T("title.overlap"), "overlapStart", 1,
                    L.T("overlap.here"), L.T("overlap.toEnd", ("at", L.Clock(last))), L.T("dialog.cancel"));
                if (choice == 1)
                {
                    Pause();
                    Seek(Math.Min(last, VideoEnd));
                    SetStatus(L.T("status.movedToEnd", ("at", L.Clock(last))));
                    return;
                }
                if (choice != 0) return;
                overlapOk = true;
            }
            anchor = now;
            SyncMeasure();
            // Başla videoyu da oynatır (Gelişmiş'ten kapatılır); video sonundaysa oynatmak başa sarardı.
            if (autoPlay.IsChecked == true && !playing && now < VideoEnd - EndMarginMs) Play();
            SetStatus(L.T("status.started", ("s", L.Num3(StudyRules.LocalMs(now) / 1000d))));
            UpdateLive(now);
            return;
        }
        if (now == start) throw Error("msg.atStart", ("s", L.Num3(StudyRules.LocalMs(start) / 1000d)));
        if (now < start) throw Error("msg.behindStart", ("s", L.Num3(StudyRules.LocalMs(start) / 1000d)));
        if (!overlapOk && !OverlapAllowed(start, now, step.Name)) return;
        // C12: onaylı etütte ilk kayıttan önce bir kez sorulur (vazgeçilirse ölçüm sürer, kayıt eklenmez).
        if (!AllowChange("measure")) return;
        bool excluded = excludedNext.IsChecked == true;
        AddObservation(start, now);
        anchor = now;
        AfterRecord(excluded);
    }

    private static (string, object?)[] RecordText(Observation o) =>
        new (string, object?)[] { ("step", o.Step), ("cycle", o.Cycle), ("from", L.Clock(o.StartMs)), ("to", L.Clock(o.EndMs)) };

    /// <summary>Yeni aralık ölçülmüş bir kayıtla üst üste biniyorsa sorar; onay bu ölçüm oturumu için geçerlidir. Çakışma yoksa true.</summary>
    private bool OverlapAllowed(long start, long end, string step)
    {
        var inner = StudyRules.ConcurrentSteps(current!);
        if (inner.Contains(step) || StudyRules.OverlappingRecord(current!.Observations, start, end, inner) is not Observation hit) return true;
        if (Choose(L.T("msg.overlapEnd", RecordText(hit)), L.T("title.overlap"), "overlapEnd", 1, L.T("overlap.add"), L.T("dialog.cancel")) != 0) return false;
        if (anchor is not null) overlapOk = true;
        return true;
    }

    /// <summary>Kayıttan sonra sıra: kapsam dışı kayıt sırayı ilerletmez; normal kayıtta otomatik ilerleme açıksa sıradaki adım.</summary>
    private void AfterRecord(bool excluded)
    {
        flow.Cycle = CycleValue();
        flow.AfterRecord(excluded, autoAdvance.IsChecked == true, StepList.Count);
        SetCycle(flow.Cycle);
        RenderSteps();
    }

    private void MarkStart()
    {
        RequireVideo();
        selectedStart = PositionMs;
        SetStatus(L.T("status.markStart", ("s", L.Num3(StudyRules.LocalMs(selectedStart.Value) / 1000d))));
    }

    private void AddMarked()
    {
        RequireVideo();
        if (selectedStart is not long start) throw Error("msg.markFirst");
        if (CurrentStep is not StepDef step) throw Error("msg.noSteps");
        long end = PositionMs;
        if (end <= start) throw Error("msg.endAfterStart");
        if (!OverlapAllowed(start, end, step.Name)) return;
        if (!AllowChange("recordAdd")) return;
        AddObservation(start, end);
        selectedStart = null;
    }

    private void AddObservation(long start, long end)
    {
        if (end <= start) throw Error("msg.endAfterStart");
        var st = CurrentStep!;
        int cycle = CycleValue();
        var row = new Observation { StartMs = start, EndMs = end, Step = st.Name, Classification = st.Classification, Mark = excludedNext.IsChecked == true ? "loss" : "", Cycle = cycle, Rating = ReadRating(nowRating.Text) };
        if (current!.Observations.Any(x => x.StartMs == start && x.EndMs == end && x.Cycle == row.Cycle && x.Step == row.Step && x.Excluded == row.Excluded))
            throw Error("msg.duplicate");
        current.Observations.Add(row);
        undo.Add((row, flow.Index, cycle));
        // "Kayıp" işareti yalnız bir kayıt içindir.
        excludedNext.IsChecked = false;
        Save();
        RefreshObservations();
        UpdateNow();
        SetStatus(L.T(row.Excluded ? "status.savedExcluded" : "status.saved", ("step", row.Step), ("s", L.Num3(row.Seconds)), ("cycle", cycle)));
    }

    /// <summary>Son eklenen kaydı siler; adım, çevrim ve ölçüm başlangıcı o kaydın öncesine döner.</summary>
    private void UndoLast()
    {
        if (current == null) return;
        (Observation Row, int StepIndex, int Cycle)? last = null;
        while (undo.Count > 0)
        {
            var item = undo[^1];
            undo.RemoveAt(undo.Count - 1);
            if (current.Observations.Contains(item.Row)) { last = item; break; }
        }
        if (last is null) { SetStatus(L.T("status.nothingToUndo")); return; }
        if (!AllowChange("recordDelete")) { undo.Add(last.Value); return; }
        var (row, stepIndex, cycle) = last.Value;
        current.Observations.Remove(row);
        if (selectedRow == row) SelectRow(null);
        flow.Index = stepIndex;
        SetCycle(cycle);
        if (anchor == row.EndMs) anchor = row.StartMs;
        RenderSteps();
        Save();
        RefreshObservations();
        SetStatus(L.T("status.undone", ("step", row.Step), ("s", L.Num3(row.Seconds))));
    }

    // ------------------------------------------------------------ kayıtlar

    private void SelectRow(Observation? row)
    {
        selectedRow = row;
        rowEditor.Visibility = row is null ? Visibility.Collapsed : Visibility.Visible;
        if (row is null) return;
        rowStep.Text = row.Step;
        rowCycle.Text = row.Cycle.ToString();
        Ui.SetClass(rowClass, row.Classification);
        Ui.SetTag(rowMark, row.Mark);
        rowNote.Text = row.Note ?? "";
        rowRating.Text = row.Rating is double r ? L.Num(r, 6) : "";
        rowStart.Text = L.LocalClock(StudyRules.LocalMs(row.StartMs));
        rowEnd.Text = L.LocalClock(StudyRules.LocalMs(row.EndMs));
    }

    /// <summary>"Videodaki konumu al": kayıt başka bir videodaysa konum alınmaz.</summary>
    private Button PositionButton(string nameKey, TextBox target)
    {
        var button = Btn("btn.atPosition", () =>
        {
            RequireVideo();
            if (selectedRow is Observation row && StudyRules.ClipOf(row.StartMs) == clip) target.Text = L.LocalClock(StudyRules.LocalMs(PositionMs));
        });
        button.SetValue(AutomationProperties.NameProperty, L.T(nameKey));
        button.ToolTip = L.T(nameKey);
        button.VerticalAlignment = VerticalAlignment.Bottom;
        return button;
    }

    /// <summary>Başlangıç/bitiş alanı değiştiyse yeni değerler (doğrulanmış); değişmediyse null (tarayıcı: readRowTimes).</summary>
    private (long Start, long End)? ReadRowTimes(Observation row)
    {
        if (rowStart.Text == L.LocalClock(StudyRules.LocalMs(row.StartMs)) && rowEnd.Text == L.LocalClock(StudyRules.LocalMs(row.EndMs))) return null;
        int own = StudyRules.ClipOf(row.StartMs);
        long origin = StudyRules.ClipBase(own);
        long start = origin + StudyRules.ParseTime(rowStart.Text, L.T("th.start")), end = origin + StudyRules.ParseTime(rowEnd.Text, L.T("th.end"));
        if (end <= start) throw Error("msg.endAfterStart");
        if (ready && own == clip && end > VideoEnd) throw Error("msg.timeAfterVideo", ("at", L.Clock(VideoEnd)));
        // "3" ile "00:00:03.000" aynı konumdur: yazım değişikliği onaylı etütte düzeltme sayılmasın.
        return start == row.StartMs && end == row.EndMs ? null : (start, end);
    }

    /// <summary>Kayıt düzeltmede çevrim: 1 ile (en büyük çevrim + 1) arası; uzak bir numara ayrı, tek kayıtlık çevrim açardı (tarayıcı: editCycle).</summary>
    private int EditedCycle(string text)
    {
        int cycle = PositiveInt(text, "name.cycle"), max = StudyRules.EditableCycleMax(current!.Observations);
        return cycle <= max ? cycle : throw Error("msg.cycleRange", ("max", max));
    }

    private void EditRow()
    {
        if (selectedRow is not Observation row || current == null) return;
        string name = rowStep.Text.Trim();
        if (name.Length == 0) throw Error("msg.stepEmpty");
        int cycle = EditedCycle(rowCycle.Text);
        double? rating = ReadRating(rowRating.Text);
        // C12: yalnız not değiştiyse onay korunur; kapsam dışı işareti tek başına değiştiyse nedeni ayrı yazılır.
        var times = ReadRowTimes(row);
        bool edited = times is not null || row.Cycle != cycle || row.Step != name || row.Classification != Ui.ClassOf(rowClass) || row.Rating != rating;
        bool excludedChanged = row.Mark != Ui.TagOf(rowMark);
        if ((edited || excludedChanged) && !AllowChange(edited ? "recordEdit" : "excluded")) { SelectRow(row); return; }
        if (times is (long start, long end)) { row.StartMs = start; row.EndMs = end; }
        row.Cycle = cycle;
        row.Step = name;
        row.Classification = Ui.ClassOf(rowClass);
        row.Mark = Ui.TagOf(rowMark);
        row.Note = rowNote.Text;
        row.Rating = rating;
        if (!StepList.Any(x => x.Name == name)) { StepList.Add(new StepDef { Name = name, Classification = row.Classification }); RenderSteps(); }
        Save();
        RefreshObservations();
        SelectRow(row); // alanlar kaydedilen değeri aynı yazımla göstersin
        SetStatus(L.T("status.rowUpdated", ("step", row.Step)));
    }

    private void DeleteRow()
    {
        if (selectedRow is not Observation row || current == null) return;
        if (!Ask(L.T("msg.deleteRowConfirm"), L.T("title.deleteRow"))) return;
        if (!AllowChange("recordDelete")) return;
        current.Observations.Remove(row);
        SelectRow(null);
        Save();
        RefreshObservations();
    }

    /// <summary>Kayıt tablosu süzgeci: adım ve çevrim (yalnız görünümü daraltır, hesaplara etkisi yok).</summary>
    private static void FillFilter(ComboBox combo, IReadOnlyList<string> values)
    {
        string? keep = combo.SelectedIndex > 0 ? combo.SelectedItem as string : null;
        combo.Items.Clear();
        combo.Items.Add(L.T("filter.all"));
        foreach (var v in values) combo.Items.Add(v);
        combo.SelectedIndex = keep != null && values.Contains(keep) ? values.ToList().IndexOf(keep) + 1 : 0;
    }

    private void RefreshObservations()
    {
        var all = current?.Observations.OrderBy(x => x.StartMs).ThenBy(x => x.EndMs).ToList() ?? new List<Observation>();
        fillingFilters = true;
        FillFilter(filterStep, current == null ? new List<string>() : StudyRules.StepOrder(current).Where(n => all.Any(o => o.Step == n)).ToList());
        FillFilter(filterCycle, all.Select(o => o.Cycle).Distinct().Order().Select(c => c.ToString()).ToList());
        fillingFilters = false;
        string? fs = filterStep.SelectedIndex > 0 ? filterStep.SelectedItem as string : null;
        string? fc = filterCycle.SelectedIndex > 0 ? filterCycle.SelectedItem as string : null;
        var rows = all.Where(o => (fs == null || o.Step == fs) && (fc == null || o.Cycle.ToString() == fc)).ToList();
        recordsTab.Header = L.T("w.sub.list", ("n", all.Count));
        obsCount.Text = all.Count == 0 ? L.T("obs.empty")
            : rows.Count == all.Count ? L.T("filter.countAll", ("total", all.Count)) : L.T("filter.count", ("n", rows.Count), ("total", all.Count));
        var view = rows.Select(o => new ObservationRow(o, L.Clock(o.StartMs), L.Clock(o.EndMs), L.Num3(o.Seconds), o.Step, o.Classification,
            L.T("mark.short." + (o.Mark.Length > 0 ? o.Mark : "in")), o.Cycle.ToString(), o.Rating is double r ? L.Num(r, 6) : "", o.Note ?? "")).ToList();
        // Toplu seçim yalnız görünen kayıtlarda kalır (süzgeçle gizlenen kayıt yanlışlıkla değişmesin).
        bulkSelection.IntersectWith(rows);
        suppressSelection = true;
        observations.ItemsSource = view;
        RenderSteps();
        if (bulkSelection.Count > 1)
            foreach (var v in view.Where(v => bulkSelection.Contains(v.Source))) observations.SelectedItems.Add(v);
        else
            observations.SelectedItem = view.FirstOrDefault(v => v.Source == selectedRow);
        suppressSelection = false;
        UpdateBulk();
        RenderSegments();
        RenderProgress();
    }
}
