using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using Microsoft.Win32;

namespace VideoZamanEtudu;

/// <summary>
/// Analiz ve rapor bölümü (tarayıcıdaki v1.5–v1.7 ile aynı): ayarlar yazıldıkça uygulanır, tolerans kalemleri,
/// takt, özet kartları, grafikler, süreç sırasında adım tablosu, adıma özel sıklık ve tempo, çevrim değişkenliği,
/// Excel, yazdır / PDF ve önce / sonra karşılaştırması.
/// </summary>
public partial class MainWindow
{
    private readonly TextBox confidence = Ui.Input(70);
    private readonly TextBox target = Ui.Input(70);
    private readonly TextBox pace = Ui.Input(70);
    private readonly TextBox allowance = Ui.Input(70);
    private readonly TextBox groupMs = Ui.Input(70);
    private readonly TextBox takt = Ui.Input(90);
    private readonly ComboBox method = new() { Width = 250, MinHeight = 28 };
    /// <summary>v2.3 pay yöntemi: 0 = normal sürenin yüzdesi (× (1 + p)), 1 = vardiyanın yüzdesi (÷ (1 − p)).</summary>
    private readonly ComboBox allowanceMethod = new() { Width = 250, MinHeight = 28 };
    private readonly TextBlock cyclesNote = Ui.Hint("");
    private readonly TextBlock timesNote = Ui.Hint("");
    private readonly CheckBox stable = new() { VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(4, 0, 0, 8) };
    private readonly Dictionary<string, TextBox> allowanceParts = new();
    private readonly Expander allowanceBox = new() { Margin = new Thickness(0, 2, 0, 6) };
    private readonly TextBlock allowanceSum = new() { Foreground = Ui.Soft };
    private readonly TextBlock settingsError = Ui.Text("", 13.5, true, Ui.Danger);
    private readonly TextBlock analysisStatus = Ui.Hint("");
    private readonly Dictionary<string, TextBox> infoBoxes = new();
    private readonly Border emptyState = new();
    private readonly Expander settingsBox = new() { Margin = new Thickness(0, 4, 0, 6) };
    // v2.4: tempo ve tolerans ayrı adım; onaylanana kadar sonuç "standart süre" diye gösterilmez
    private readonly Expander basisBox = new();
    private readonly Border basisFrame = Ui.Box(new TextBlock());
    private readonly TextBlock basisSummary = new() { Foreground = Ui.Soft };
    private readonly TextBlock basisLead = Ui.Text("");
    private readonly TextBlock allowanceMissing = new() { TextWrapping = TextWrapping.Wrap };
    private Border allowanceMissingFrame = null!;
    // v2.5.3: tempo kaynak ölçeğin (50–150) dışındaysa uyarı (H2-3); ILO önerisi ÷ (1 − p) etütte uyarısı (H3-1)
    private readonly TextBlock paceWarn = Ui.Text("", 12.5, false, Ui.Brush("#7A4B00"));
    private readonly TextBlock allowanceShiftWarn = Ui.Text("", 12.5, false, Ui.Brush("#7A4B00"));
    private readonly TextBlock analysisGuide = Ui.Hint("");
    private WrapPanel basisButtons = null!;
    private FrameworkElement taktField = null!;
    private StackPanel groupsBox = null!;
    private readonly TextBox machineRate = Ui.Input(110);
    private UIElement machineRateBox = null!;
    // v2.5: tolerans önerisi (ILO payları); yalnız alanları doldurur, onayı kullanıcı verir
    private readonly Dictionary<string, ComboBox> allowanceQuestions = new();
    private readonly ListBox allowanceWeight = new() { MaxHeight = 220, HorizontalAlignment = HorizontalAlignment.Left, MinWidth = 300 };
    private readonly TextBlock allowanceResult = new() { TextWrapping = TextWrapping.Wrap, Foreground = Ui.Ink, VerticalAlignment = VerticalAlignment.Center };
    private readonly TextBlock allowanceLines = new() { TextWrapping = TextWrapping.Wrap, Foreground = Ui.Ink, FontSize = 13, Margin = new Thickness(0, 0, 0, 4) };
    private readonly TextBlock allowanceNote = Ui.Text("", 12.5, false, Ui.Brush("#7A4B00"));
    private readonly TextBox allowancePersonal = Ui.Input(80);
    private readonly StackPanel analysisBody = new();
    private readonly WrapPanel summary = new();
    private readonly WrapPanel charts = new();
    private readonly DataGrid results = Ui.Table();
    private readonly DataGrid cycles = Ui.Table();
    private readonly DataGrid groups = Ui.Table();
    private readonly DataGrid calc = Ui.Table();
    private readonly TextBlock calcNote = Ui.Hint("");
    private readonly StackPanel seenPanel = new();
    private Border seenFrame = null!;
    private readonly TextBlock selStep = new() { FontWeight = FontWeights.SemiBold, FontSize = 15, Foreground = Ui.Ink, Margin = new Thickness(0, 2, 16, 8) };
    private readonly TextBox every = Ui.Input(90);
    private readonly TextBox stepTimes = Ui.Input(90);
    private readonly TextBox stepPace = Ui.Input(80);
    private Button applyStep = null!;
    private string? selectedResult;
    private bool loadingSettings;

    private UIElement BuildAnalysis()
    {
        // 0 ortalama, 1 en düşük tekrar eden süre (v2.5.3), 2 en sık görülen süre (v2.5.2 kuralı; alanı olmayan etüt)
        method.Items.Add(L.T("method.mean"));
        method.Items.Add(L.T("method.lowest"));
        method.Items.Add(L.T("method.repeated"));
        allowanceMethod.Items.Add(L.T("alm.normal"));
        allowanceMethod.Items.Add(L.T("alm.shift"));
        stable.Content = L.T("check.stable");

        foreach (var box in new[] { confidence, target, pace, allowance, machineRate, groupMs, takt, sampleError }) box.LostFocus += (_, _) => ApplySettingsInline();
        method.SelectionChanged += (_, _) => { if (!loadingSettings) ApplySettingsInline(); };
        allowanceMethod.SelectionChanged += (_, _) => { if (!loadingSettings) ApplySettingsInline(); };
        stable.Checked += (_, _) => { if (!loadingSettings) ApplySettingsInline(); };
        stable.Unchecked += (_, _) => { if (!loadingSettings) ApplySettingsInline(); };

        var partsRow = new WrapPanel();
        foreach (var name in StudyRules.AllowancePartNames)
        {
            var box = Ui.Input(70);
            box.LostFocus += (_, _) => ApplySettingsInline();
            box.TextChanged += (_, _) => SyncAllowanceField();
            allowanceParts[name] = box;
            partsRow.Children.Add(Ui.Field(L.T("al." + name), box));
        }
        var partsHead = new StackPanel { Orientation = Orientation.Horizontal };
        partsHead.Children.Add(new TextBlock { Text = L.T("al.title") + " · " });
        partsHead.Children.Add(allowanceSum);
        allowanceBox.Header = partsHead;
        allowanceBox.Content = Ui.Stack(Ui.Hint(L.T("al.hint")), partsRow);

        settingsError.Visibility = Visibility.Collapsed;
        var goMeasure = Btn("btn.goMeasure", () => tabs.SelectedIndex = TabMeasure, primary: true);
        goMeasure.HorizontalAlignment = HorizontalAlignment.Left;
        emptyState.Child = Ui.Stack(Ui.Text(L.T("analysis.emptyLead")), goMeasure);
        emptyState.Background = Ui.Paper;
        emptyState.BorderBrush = Ui.Line;
        emptyState.BorderThickness = new Thickness(1);
        emptyState.CornerRadius = new CornerRadius(6);
        emptyState.Padding = new Thickness(16);
        emptyState.Visibility = Visibility.Collapsed;

        Ui.Columns(results, (L.T("th.r.step"), "Step", false), (L.T("th.r.n"), "Count", true), (L.T("th.r.excluded"), "Excluded", true),
            (L.T("th.r.mean"), "Mean", true), (L.T("th.r.median"), "Median", true), (L.T("th.r.min"), "Min", true), (L.T("th.r.max"), "Max", true),
            (L.T("th.r.sd"), "Deviation", true), (L.T("th.r.t"), "CriticalT", true), (L.T("th.r.error"), "ErrorPercent", true),
            (L.T("th.r.sufficiency"), "Sufficiency", false), (L.T("th.r.base"), "Base", true), (L.T("th.r.pace"), "Pace", true),
            (L.T("th.r.normal"), "Normal", true), (L.T("th.r.standard"), "Standard", true), (L.T("th.r.every"), "Every", true),
            (L.T("th.r.contribution"), "Contribution", true), (L.T("th.r.method"), "Method", false));
        Ui.Columns(cycles, (L.T("th.c.cycle"), "Cycle", true), (L.T("th.c.elapsed"), "Elapsed", true), (L.T("th.c.workload"), "Workload", true), (L.T("th.c.concurrent"), "Concurrent", true), (L.T("th.c.diff"), "Diff", true));
        Ui.Columns(groups, (L.T("th.g.mean"), "Seconds", true), (L.T("th.g.count"), "Count", true));
        results.MaxHeight = 380;
        cycles.MaxHeight = 260;
        groups.MaxHeight = 260;
        results.SelectionChanged += (_, _) =>
        {
            if (suppressSelection || results.SelectedItem is not ResultRow row) return;
            selectedResult = row.Source.Step;
            FillStepSettings(row.Source);
            groups.ItemsSource = row.Source.Groups.Select(g => new GroupRow(L.Num3(g.Seconds), g.Count.ToString())).ToList();
            selStep.Text = row.Source.Step;
            applyStep.IsEnabled = true;
        };
        // Çift tıklama: adımın kayıtları Ölçüm sekmesinde süzülmüş açılır.
        results.MouseDoubleClick += (_, _) => Guard(() =>
        {
            if (results.SelectedItem is not ResultRow row) return;
            ShowRecords();
            RefreshObservations();
            filterStep.SelectedItem = row.Source.Step;
        });
        applyStep = Btn("btn.applyStep", ApplyStep);
        var stepSettings = Ui.Box(Ui.Stack(
            Ui.Row(Ui.Field(L.T("sel.label"), selStep), Ui.Field(L.T("field.every"), Ui.WithPlaceholder(every, L.T("placeholder.stepTimes"))), Ui.Field(L.T("field.stepTimes"), Ui.WithPlaceholder(stepTimes, L.T("placeholder.stepTimes"))), applyStep),
            new Expander { Header = L.T("w.advanced"), Margin = new Thickness(0, 0, 0, 6), Content = Ui.Field(L.T("field.stepPace"), Ui.WithPlaceholder(stepPace, L.T("placeholder.stepPace"))) },
            Ui.Hint(L.T("sel.hint"))));
        cycles.MaxHeight = 520;
        allowanceMissingFrame = Ui.Box(Ui.Stack(allowanceMissing, Ui.Row(Btn("al.write", () => { basisBox.IsExpanded = true; allowance.Focus(); }))), Ui.NoteBack, Ui.NoteLine);
        seenFrame = Ui.Box(seenPanel, Ui.NoteBack, Ui.NoteLine);
        var calcHead = L.T("calc.head").Split('|');
        var calcFields = new[] { "Step", "Base", "Pace", "Normal", "Rate", "Standard", "Times", "Every", "Contribution", "Note" };
        Ui.Columns(calc, calcFields.Select((f, i) => (calcHead[i], f, f is not ("Step" or "Rate" or "Note"))).ToArray());
        charts.SizeChanged += (_, e) => { if (Math.Abs(e.NewSize.Width - e.PreviousSize.Width) > 40 && current != null) RenderCharts(); };

        // v2.2: alt sekmeler — Özet · Adım tablosu · Çevrimler · Dağılım ve aykırılar
        void Sub(string key, UIElement content) => analysisTabs.Items.Add(new TabItem { Header = L.T(key), Content = content });
        var help = Ui.Help(L.T("help.analysis.title"), L.T("help.analysis.body"));
        ((StackPanel)help.Content).Children.Insert(0, analysisGuide);
        groupsBox = Ui.Stack(Ui.Text(L.T("h.groups"), 14, true), groups);
        Sub("sub.sum", Ui.Stack(Ui.Title(L.T("h.results")), allowanceMissingFrame, seenFrame, summary, new Expander { Header = L.T("calc.title"), Margin = new Thickness(0, 2, 0, 8), Content = Ui.Stack(calc, calcNote) }, charts, help));
        Sub("sub.steps", Ui.Stack(Ui.Title(L.T("h.stepTable")), stepSettings, results, timesNote, groupsBox));
        Sub("sub.cycles", Ui.Stack(Ui.Title(L.T("h.cycles")), Ui.Hint(L.T("cycles.hint")), cycles, cyclesNote));
        Sub("sub.dist", BuildDistSection());
        analysisTabs.SelectionChanged += (_, e) => { if (ReferenceEquals(e.Source, analysisTabs) && current != null) Guard(RefreshAnalysis); };
        analysisBody.Children.Add(analysisTabs);

        // Zaman etüdüne özgü alanlar örneklemede gizlenir; örneklemede hedef mutlak hata görünür.
        FrameworkElement T(FrameworkElement e) { timeOnly.Add(e); return e; }
        var sampleErrorField = Ui.Field(L.T("field.sampleError"), Ui.WithPlaceholder(sampleError, L.T("placeholder.sampleError")));
        samplingOnly.Add(sampleErrorField);
        sampleErrorField.Visibility = Visibility.Collapsed;
        // Üst çubuk: etüt durumu ve onay (solda), Çıktı al menüsü (sağda).
        var toolbar = new DockPanel { Margin = new Thickness(0, 0, 0, 2) };
        var output = BuildOutputButton();
        DockPanel.SetDock(output, Dock.Right);
        toolbar.Children.Add(output);
        toolbar.Children.Add(BuildStatusRow());
        // Ayarlar katlı; başlıkta geçerli ayarların tek satırlık özeti.
        var settingsHead = new StackPanel { Orientation = Orientation.Horizontal };
        settingsHead.Children.Add(new TextBlock { Text = L.T("h.settings"), FontWeight = FontWeights.SemiBold });
        settingsHead.Children.Add(settingsSummary);
        settingsBox.Header = settingsHead;
        taktField = Ui.Field(L.T("field.takt"), Ui.WithPlaceholder(takt, L.T("placeholder.takt")));
        var tTable = Btn("btn.tTable", ShowStatistics);
        tTable.HorizontalAlignment = HorizontalAlignment.Left;
        settingsBox.Content = Ui.Stack(
            Ui.Row(Ui.Field(L.T("field.confidence"), confidence), T(Ui.Field(L.T("field.target"), target)), taktField, sampleErrorField),
            T(new Expander
            {
                Header = L.T("w.advanced"), Margin = new Thickness(0, 0, 0, 6),
                Content = Ui.Stack(Ui.Row(Ui.Field(L.T("field.method"), method), Ui.Field(L.T("field.group"), groupMs), Ui.Field(L.T("field.allowanceMethod"), allowanceMethod), stable), tTable)
            }));
        // Tempo ve tolerans: onaylanana kadar açık, onaylanınca tek satır.
        var basisHead = new StackPanel { Orientation = Orientation.Horizontal };
        basisHead.Children.Add(new TextBlock { Text = L.T("w.basis.title") + " · ", FontWeight = FontWeights.SemiBold });
        basisHead.Children.Add(basisSummary);
        basisBox.Header = basisHead;
        basisLead.Text = L.T("w.basis.lead");
        StackPanel Value(string label, FrameworkElement input, string hint)
        {
            var field = Ui.Field(L.T(label), input);
            input.HorizontalAlignment = field.HorizontalAlignment = HorizontalAlignment.Left;
            var part = Ui.Stack(field, Ui.Hint(L.T(hint)));
            part.Width = 360;
            part.Margin = new Thickness(0, 0, 20, 0);
            return part;
        }
        basisButtons = Ui.Row(Btn("w.basis.ok", ConfirmBasis, primary: true), Btn("w.basis.skip", SkipBasis));
        var values = new WrapPanel();
        var paceValue = Value("field.pace", pace, "w.basis.pace");
        paceValue.Children.Add(Ui.Hint(L.T("w.pace.fixed")));
        values.Children.Add(paceValue);
        values.Children.Add(Value("field.allowance", Ui.WithPlaceholder(allowance, L.T("w.basis.allowancePh")), "w.basis.allowance"));
        allowance.Width = 110;
        machineRateBox = Value("w.machine.rate", Ui.WithPlaceholder(machineRate, "0"), "w.machine.rateHint");
        basisBox.Content = Ui.Stack(basisLead, values, paceWarn, allowanceBox, BuildAllowanceHelp(), machineRateBox, basisButtons);
        basisFrame.Child = basisBox;
        basisFrame.Visibility = Visibility.Collapsed;
        var page = Ui.Stack(
            toolbar,
            basisFrame,
            settingsError,
            settingsBox,
            analysisStatus,
            emptyState,
            analysisBody,
            BuildSamplingBody());
        page.Margin = new Thickness(12);
        return new ScrollViewer { Content = page, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled };
    }

    // ------------------------------------------------------------ etüt bilgileri

    private void LoadInfo()
    {
        if (current == null) return;
        foreach (var (field, box) in infoBoxes) box.Text = current.Info.GetValueOrDefault(field, "");
    }

    private void SaveInfo()
    {
        if (current == null) return;
        var info = StudyRules.CleanInfo(infoBoxes.ToDictionary(p => p.Key, p => p.Value.Text));
        if (info.Count == current.Info.Count && info.All(p => current.Info.GetValueOrDefault(p.Key) == p.Value)) return;
        current.Info = info;
        Save();
    }

    // ------------------------------------------------------------ ayarlar

    private void LoadSettings()
    {
        if (current == null) return;
        loadingSettings = true;
        var s = current.Settings;
        confidence.Text = L.Num(s.Confidence, 6);
        target.Text = L.Num(s.TargetError, 6);
        pace.Text = L.Num(s.Pace, 6);
        // Onay beklerken girilmemiş tolerans boş görünür: %0 bir karar gibi durmasın.
        bool pending = StudyRules.StandardPending(current);
        allowance.Text = StudyRules.AllowanceMissing(current) ? "" : L.Num(s.Allowance, 6);
        basisBox.IsExpanded = pending;
        groupMs.Text = s.GroupMs.ToString();
        method.SelectedIndex = !s.RepeatedLow ? 0 : s.Rule == "lowest" ? 1 : 2;
        allowanceMethod.SelectedIndex = s.Method == "normal" ? 0 : 1;
        stable.IsChecked = s.Stable;
        machineRate.Text = s.MachineRate is double mr ? L.Num(mr, 6) : "";
        takt.Text = current.Takt is double t ? L.Num(t, 6) : "";
        balanceTakt.Text = takt.Text;
        sampleError.Text = current.SampleError is double se ? L.Num(se, 6) : "";
        var parts = StudyRules.MatchingParts(current.AllowanceParts, s.Allowance);
        foreach (var (name, box) in allowanceParts) box.Text = parts.TryGetValue(name, out var v) ? L.Num(v, 6) : "";
        allowanceBox.IsExpanded = parts.Count > 0;
        settingsError.Visibility = Visibility.Collapsed;
        loadingSettings = false;
        SyncAllowanceField();
        UpdateSettingsSummary();
    }

    /// <summary>Ayarlar alan değiştikçe uygulanır; geçersiz değer ekranda gösterilir, önceki geçerli ayar kalır.</summary>
    private void ApplySettings()
    {
        if (current == null) return;
        settingsError.Visibility = Visibility.Collapsed;
        bool wasPending = StudyRules.StandardPending(current);
        bool blankAllowance = allowance.Text.Trim().Length == 0;
        var settings = new Settings
        {
            Confidence = Number(confidence.Text, "name.confidence"), TargetError = Number(target.Text, "name.target"),
            Pace = Number(pace.Text, "name.pace"), Allowance = blankAllowance ? 0 : Number(allowance.Text, "name.allowance"),
            GroupMs = PositiveInt(groupMs.Text, "name.group"), RepeatedLow = method.SelectedIndex > 0, Stable = stable.IsChecked == true,
            // v2.5.3: tekrar kuralı; ortalama seçiliyken önceki kural korunur
            RepeatedRule = method.SelectedIndex == 1 || (method.SelectedIndex == 0 && current.Settings.RepeatedRule == "lowest") ? "lowest" : null,
            // v2.3: pay yöntemi açıkça saklanır (seçim yapılınca eski etüt de seçilen yönteme geçer)
            AllowanceMethod = allowanceMethod.SelectedIndex switch { 0 => "normal", 1 => "shift", _ => current.Settings.AllowanceMethod },
            MachineAllowance = current.Settings.MachineAllowance // yalnız eski sonucu göstermek için saklanır
        };
        double rate = machineRate.Text.Trim().Length == 0 ? 0 : Number(machineRate.Text, "name.machineRate");
        if (rate is < 0 or >= 100) throw Error("set.err.machineRate");
        settings.MachineRate = rate;
        // Kalem girildiyse toplam tolerans kalemlerden gelir.
        var parts = new Dictionary<string, double>();
        foreach (var (name, box) in allowanceParts)
        {
            if (box.Text.Trim().Length == 0) continue;
            double v = Number(box.Text, "al." + name);
            if (v < 0 || v >= 100) throw Error("msg.partInvalid", ("name", L.T("al." + name)));
            if (v > 0) parts[name] = v;
        }
        if (parts.Count > 0) settings.Allowance = StudyRules.AllowanceSum(parts);
        settings.AllowanceEntered = !blankAllowance; // bilerek yazılan 0 ile boş ayrılır; pay 0 değilse saklanmaz
        settings.Validate();
        string taktText = takt.Text.Trim();
        double? taktValue = taktText.Length == 0 ? null : StudyRules.CleanTakt(Number(taktText, "name.takt"));
        if (taktText.Length > 0 && taktValue is null) throw Error("msg.taktInvalid");
        string errText = sampleError.Text.Trim();
        double? errValue = errText.Length == 0 ? null : StudyRules.CleanSampleError(Number(errText, "field.sampleError"));
        if (errText.Length > 0 && errValue is null) throw Error("msg.sampleErrorInvalid");
        // C12: standart süreyi etkileyen ayar ya da pay değiştiyse onaylı etütte önce sorulur; vazgeçilirse alanlar geri yüklenir.
        var old = current.Settings;
        bool settingsChanged = old.Confidence != settings.Confidence || old.TargetError != settings.TargetError || old.Pace != settings.Pace
            || old.RepeatedLow != settings.RepeatedLow || old.Rule != settings.Rule || old.GroupMs != settings.GroupMs || old.Stable != settings.Stable;
        var newParts = StudyRules.CleanAllowanceParts(parts);
        var oldParts = StudyRules.CleanAllowanceParts(current.AllowanceParts);
        bool allowanceChanged = old.Allowance != settings.Allowance || old.Method != settings.Method || old.MachineRate != settings.MachineRate
            || newParts.Count != oldParts.Count || newParts.Any(p => !oldParts.TryGetValue(p.Key, out var ov) || ov != p.Value);
        if ((settingsChanged || allowanceChanged) && !AllowChange(settingsChanged ? "settings" : "allowance")) { LoadSettings(); return; }
        // Beklemedeki etütte değer girmek onay sayılmaz; "Onayla" düğmesi gerekir.
        if (wasPending) current.Basis = "pending";
        current.Settings = settings;
        current.Takt = taktValue;
        current.SampleError = errValue;
        current.AllowanceParts = StudyRules.CleanAllowanceParts(parts);
        if (!blankAllowance || settings.Allowance != 0) allowance.Text = L.Num(settings.Allowance, 6);
        balanceTakt.Text = takt.Text;
        SyncAllowanceField();
        UpdateSettingsSummary();
        Save();
        RefreshAnalysis();
    }

    private void ApplySettingsInline()
    {
        if (loadingSettings || current == null) return;
        try { ApplySettings(); }
        catch (Exception error)
        {
            settingsError.Text = L.ErrorText(error);
            settingsError.Visibility = Visibility.Visible;
            // Hatalı alan tempo/tolerans kutusunda da ayarlarda da olabilir; ikisi de açılır.
            settingsBox.IsExpanded = basisBox.IsExpanded = true;
        }
    }

    private UIElement BuildAllowanceHelp()
    {
        // v2.6: kişisel ihtiyaç (tablonun sütunu) en üstte; sorular Bedensel / Ortam / Zihinsel başlıklarında, her birinin altında depodan örnek.
        StackPanel Question(string key, UIElement input)
        {
            var field = Ui.Field(L.T("w.al." + key), input);
            field.Width = 250;
            var example = Ui.Hint(L.T($"w.al.{key}.ex"));
            example.FontSize = 12; example.Margin = new Thickness(0, 2, 0, 0);
            field.Children.Add(example);
            System.Windows.Automation.AutomationProperties.SetHelpText(input, example.Text);
            return field;
        }
        allowancePersonal.TextChanged += (_, _) => RenderAllowanceHelp();
        var personalRow = new WrapPanel();
        personalRow.Children.Add(Question("Personal", allowancePersonal));
        ((FrameworkElement)personalRow.Children[0]).Width = 520;
        var groups = new StackPanel();
        foreach (var (group, keys) in StudyRules.AllowanceGroups)
        {
            var questions = new WrapPanel();
            foreach (var key in keys)
            {
                if (key == "Weight") continue; // aşağıda, kapalı duran isteğe bağlı tablo
                var combo = new ComboBox { MinWidth = 150, MinHeight = 28 };
                for (int i = 0; i < StudyRules.AllowanceFactors[key].Length; i++) combo.Items.Add(L.T($"w.al.{key}.{i}"));
                combo.SelectedIndex = 0;
                combo.SelectionChanged += (_, _) => RenderAllowanceHelp();
                allowanceQuestions[key] = combo;
                questions.Children.Add(Question(key, combo));
            }
            UIElement content = questions;
            if (keys.Contains("Weight"))
            {
                var head = L.T("w.al.wt.head").Split('|');
                allowanceWeight.Items.Clear();
                allowanceWeight.Items.Add(L.T("w.al.wt.none"));
                foreach (var (pounds, percent) in StudyRules.WeightTable)
                    allowanceWeight.Items.Add($"{head[0]}: {pounds}   {head[1]}: {L.Num(pounds * StudyRules.PoundKg, 2)}   {head[2]}: {percent}");
                allowanceWeight.SelectedIndex = 0;
                System.Windows.Automation.AutomationProperties.SetName(allowanceWeight, L.T("w.al.Weight"));
                content = Ui.Stack(questions, new Expander { Header = L.T("w.al.Weight"), Margin = new Thickness(0, 4, 0, 0),
                    Content = Ui.Stack(Ui.Hint(L.T("w.al.Weight.ex")), allowanceWeight, Ui.Hint(L.T("w.al.wt.source"))) });
            }
            groups.Children.Add(new GroupBox { Header = L.T("w.al.g." + group), Content = content, Margin = new Thickness(0, 4, 0, 4), Padding = new Thickness(6, 4, 6, 4) });
        }
        allowanceWeight.SelectionChanged += (_, _) => RenderAllowanceHelp();
        var apply = Btn("w.al.apply", ApplyAllowanceHelp);
        apply.VerticalAlignment = VerticalAlignment.Center;
        apply.Margin = new Thickness(12, 0, 0, 0);
        var row = new DockPanel();
        DockPanel.SetDock(apply, Dock.Right);
        row.Children.Add(apply);
        row.Children.Add(Ui.Stack(allowanceLines, allowanceResult, allowanceNote));
        RenderAllowanceHelp();
        allowanceShiftWarn.Text = L.T("w.al.shiftWarn");
        return new Expander { Header = L.T("w.al.title"), Margin = new Thickness(0, 2, 0, 6), Content = Ui.Stack(personalRow, groups, allowanceShiftWarn, Ui.Box(row, Ui.Brush("#ECF5F8")), Ui.Hint(L.T("w.al.source")), Ui.Hint(L.T("w.al.noMental"))) };
    }

    private Dictionary<string, double> AllowanceAnswers()
    {
        var answers = new Dictionary<string, double> { ["Personal"] = PersonalAnswer() ?? 0 };
        foreach (var (key, combo) in allowanceQuestions) answers[key] = combo.SelectedIndex;
        answers["Weight"] = allowanceWeight.SelectedIndex > 0 ? StudyRules.WeightTable[allowanceWeight.SelectedIndex - 1].Pounds * StudyRules.PoundKg : 0;
        return answers;
    }

    /// <summary>Kullanıcının yazdığı kişisel ihtiyaç oranı; boş ya da geçersizse null.</summary>
    private double? PersonalAnswer() => double.TryParse(allowancePersonal.Text.Trim().Replace(',', '.'), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var v)
        && StudyRules.PersonalValid(v) ? v : null;

    private AllowanceSuggestion SuggestedAllowance() => StudyRules.SuggestAllowance(AllowanceAnswers(), column2: false);

    private void RenderAllowanceHelp()
    {
        var s = SuggestedAllowance();
        allowanceLines.Text = string.Join("\n", s.Lines.Select(line => "• " + L.T("w.al.lineValue", ("label", StudyExport.AllowanceLineLabel(line, L.Lang)), ("v", L.Num(line.Value)))));
        allowanceResult.Text = PersonalAnswer() is null ? L.T("w.al.resultBlank", ("f", s.Fatigue)) : L.T("w.al.result", ("total", L.Num(s.Total)), ("p", L.Num(s.Personal)), ("f", s.Fatigue));
        allowanceNote.Visibility = Visibility.Collapsed;
    }

    private void ApplyAllowanceHelp()
    {
        if (PersonalAnswer() is null)
        {
            allowanceNote.Text = L.T("w.al.needPersonal");
            allowanceNote.Visibility = Visibility.Visible;
            allowancePersonal.Focus();
            return;
        }
        var s = SuggestedAllowance();
        // H3-1: ILO oranları normal sürenin yüzdesidir (Niebel & Freivalds 2009, s. 367 ve 371; Kanawaty 1992: ST = NT × (1 + Σpay)).
        // Etüt ÷ (1 − p) ile hesaplıyorsa önce pay yöntemini × (1 + p) yapmak sorulur; hayırda hiçbir şey değişmez (tarayıcıyla aynı).
        bool switching = current != null && current.Settings.Method == "shift";
        if (switching)
        {
            double diff = (1 / (1 - s.Total / 100d) / (1 + s.Total / 100d) - 1) * 100;
            if (!Ask(L.T("w.al.switchAsk", ("total", L.Num(s.Total)), ("diff", L.Num(Math.Round(diff, 2, MidpointRounding.AwayFromZero), 2))), L.T("w.al.switchTitle"), kind: "alMethod")) return;
            loadingSettings = true;
            allowanceMethod.SelectedIndex = 0;
            loadingSettings = false;
        }
        allowanceParts["Personal"].Text = L.Num(s.Personal, 6);
        allowanceParts["Fatigue"].Text = s.Fatigue.ToString();
        // v2.6: cevaplar etütte saklanır (Excel'de kalem kalem); yalnız kalemler öneriyle aynı kaldıkça kullanılır.
        if (current != null) current.AllowanceAnswers = StudyRules.CleanAllowanceAnswers(AllowanceAnswers());
        allowanceBox.IsExpanded = true;
        allowance.Text = allowanceParts.Values.Sum(b => double.TryParse(b.Text.Trim().Replace(',', '.'), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var v) ? v : 0).ToString("0.######", L.Culture);
        ApplySettingsInline();
        if (switching && current?.Settings.Method == "normal") analysisStatus.Text = L.T("w.al.switched", ("total", L.Num(s.Total)));
    }

    /// <summary>v2.5.3 (H2-3): kaynak ölçeğin (50–150; Niebel &amp; Freivalds 2009, s. 362) dışındaki tempolar için uyarı satırları. Web: paceLines.</summary>
    internal static List<string> PaceLines(Study study)
    {
        var w = StudyRules.PaceWarnings(study);
        var lines = new List<string>();
        if (w.General is double g) lines.Add(L.T("w.pace.scale", ("v", L.Num(g))));
        if (w.OverMax && w.General is double big) lines.Add(L.T("w.pace.max", ("v", L.Num(big)), ("x", L.Num(Math.Round(big) / 100))));
        if (w.Steps.Count > 0) lines.Add(L.T("w.pace.steps", ("list", string.Join(", ", w.Steps.Select(x => $"{x.Step} %{L.Num(x.Pace)}")))));
        if (w.Records > 0) lines.Add(L.T("w.pace.records", ("n", w.Records)));
        // Karar 19 Aralık 2026: pay %40 üstü uyarısı (web: al-high-warn ve özet kartı); hesap değişmez
        if (StudyRules.AllowanceHigh(study.Settings)) lines.Add(L.T("w.al.high", ("v", L.Num(study.Settings.Allowance))));
        return lines;
    }

    /// <summary>v2.5.3 (H2-2): yeterlilik ortalamanın güven aralığıdır; baz tekrar eden süreyse "(ortalamaya göre)". Web: sufficiencyText.</summary>
    internal static string SufficiencyText(StepResult r, Settings s) =>
        s.RepeatedLow && r.Sufficiency != "Hesaplanamıyor" ? L.T("suff.ofMean", ("s", L.Result(r.Sufficiency))) : L.Result(r.Sufficiency);

    private void SyncBasis(Study study)
    {
        bool pending = StudyRules.StandardPending(study), any = study.Observations.Count > 0;
        basisFrame.Visibility = any && !study.IsSampling ? Visibility.Visible : Visibility.Collapsed;
        basisFrame.Background = pending ? Ui.NoteBack : Ui.Paper;
        basisFrame.BorderBrush = pending ? Ui.Brush("#E0A526") : Ui.Line;
        basisLead.Visibility = basisButtons.Visibility = pending ? Visibility.Visible : Visibility.Collapsed;
        basisSummary.Text = pending ? L.T("w.basis.pending") : StudyRules.AllowanceMissing(study) ? L.T("al.notEntered", ("pace", L.Num(study.Settings.Pace))) : L.T("w.basis.summary", ("pace", L.Num(study.Settings.Pace)), ("al", L.Num(study.Settings.Allowance)));
        machineRateBox.Visibility = study.Steps.Any(x => x.Type == "Machine") ? Visibility.Visible : Visibility.Collapsed;
        // Tek hatırlatma sonucun üstünde: pay girilmediyse; tempo ve tolerans da onaylanmadıysa aynı satırda
        allowanceMissing.Text = L.T(pending ? "al.missingPending" : "al.missing");
        allowanceMissingFrame.Visibility = any && StudyRules.AllowanceMissing(study) ? Visibility.Visible : Visibility.Collapsed;
        var paceLines = PaceLines(study);
        paceWarn.Text = string.Join(" ", paceLines);
        paceWarn.Visibility = paceLines.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
        allowanceShiftWarn.Visibility = study.Settings.Method == "shift" ? Visibility.Visible : Visibility.Collapsed;
        improvePending.Visibility = pending && any ? Visibility.Visible : Visibility.Collapsed;
    }

    private void ConfirmBasis()
    {
        if (current is not Study study) return;
        ApplySettingsInline();
        if (settingsError.Visibility == Visibility.Visible || current != study) return;
        study.Basis = "confirmed";
        basisBox.IsExpanded = false;
        Save();
        RefreshAnalysis();
    }

    /// <summary>"Bilmiyorum": kutu kapanır, sonuç ortalama süre olarak kalır.</summary>
    private void SkipBasis()
    {
        ApplySettingsInline();
        if (settingsError.Visibility != Visibility.Visible) basisBox.IsExpanded = false;
    }

    /// <summary>Kalemler doluysa toplam alanı salt okunur olur ve toplamı gösterir.</summary>
    private void SyncAllowanceField()
    {
        bool used = allowanceParts.Values.Any(b => b.Text.Trim().Length > 0);
        allowance.IsReadOnly = used;
        allowance.Background = used ? Ui.Brush("#EEF2F5") : Brushes.White;
        allowance.ToolTip = used ? L.T("al.sumHint") : null;
        double sum = allowanceParts.Values.Sum(b => double.TryParse(b.Text.Trim().Replace(',', '.'), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var v) ? v : 0);
        allowanceSum.Text = used ? L.T("al.sum", ("sum", L.Num(Math.Round(sum, 6), 6))) : L.T("al.none");
    }

    private void FillStepSettings(StepResult r)
    {
        every.Text = current != null && current.Frequency.TryGetValue(r.Step, out int f) ? f.ToString() : ""; // boş: kayıtlardan bulunur
        stepTimes.Text = current != null && current.StepTimes.TryGetValue(r.Step, out int n) ? n.ToString() : "";
        stepPace.IsEnabled = !r.Waiting; // beklemeye tempo uygulanmaz; önceden yazılmış değer saklanır
        stepPace.Text = current != null && current.StepPace.TryGetValue(r.Step, out var p) ? L.Num(p, 6) : "";
    }

    private void ApplyStep()
    {
        if (current == null || selectedResult is not string step) return;
        int? everyValue = every.Text.Trim().Length == 0 ? null : PositiveInt(every.Text, "name.frequency");
        string text = stepPace.Text.Trim();
        double? paceValue = null;
        if (text.Length > 0)
        {
            double value = Number(text, "name.stepPace");
            if (!StudyRules.PaceValid(value)) throw Error("msg.stepPaceInvalid");
            paceValue = value;
        }
        string timesText = stepTimes.Text.Trim();
        int? timesValue = timesText.Length == 0 ? null : int.TryParse(timesText, System.Globalization.NumberStyles.None, System.Globalization.CultureInfo.InvariantCulture, out int typed) ? typed : 0;
        if (timesValue is < 1 or > StudyRules.StepTimesMax) throw Error("msg.stepTimesInvalid");
        bool changed = (current.Frequency.TryGetValue(step, out int oldEvery) ? (int?)oldEvery : null) != everyValue
            || (current.StepPace.TryGetValue(step, out var oldPace) ? (double?)oldPace : null) != paceValue
            || (current.StepTimes.TryGetValue(step, out int oldTimes) ? (int?)oldTimes : null) != timesValue;
        if (changed && !AllowChange("settings")) { RefreshAnalysis(); return; }
        if (everyValue is int e) current.Frequency[step] = e; else current.Frequency.Remove(step);
        if (paceValue is double p) current.StepPace[step] = p; else current.StepPace.Remove(step);
        if (timesValue is int k) current.StepTimes[step] = k; else current.StepTimes.Remove(step);
        Save();
        RefreshAnalysis();
    }

    // ------------------------------------------------------------ sonuçlar

    private void RefreshAnalysis()
    {
        var study = current;
        if (study == null) return;
        SyncBasis(study);
        samplingBody.Visibility = study.IsSampling ? Visibility.Visible : Visibility.Collapsed;
        if (study.IsSampling)
        {
            emptyState.Visibility = Visibility.Collapsed;
            analysisBody.Visibility = Visibility.Collapsed;
            RefreshSampling();
            return;
        }
        var previous = selectedResult;
        var rows = StudyRules.InProcessOrder(study, Analysis.Steps(study));
        var selected = rows.FirstOrDefault(r => r.Step == previous) ?? rows.FirstOrDefault();
        selectedResult = selected?.Step;
        bool empty = study.Observations.Count == 0;
        emptyState.Visibility = empty ? Visibility.Visible : Visibility.Collapsed;
        analysisBody.Visibility = empty ? Visibility.Collapsed : Visibility.Visible;
        improveEmpty.Visibility = emptyState.Visibility;
        improveTabs.Visibility = analysisBody.Visibility;
        selStep.Text = selected?.Step ?? "—";
        applyStep.IsEnabled = selected != null;
        var view = rows.Select(r => new ResultRow(r, r.Step, r.Count.ToString(), r.Excluded.ToString(), L.Num3(r.Mean), L.Num3(r.Median), L.Num3(r.Min), L.Num3(r.Max),
            L.Num3(r.Deviation), L.Num3(r.CriticalT), L.Num3(r.ErrorPercent), SufficiencyText(r, study.Settings), L.Num3(r.Base),
            L.Num(r.Pace) + (study.StepPace.ContainsKey(r.Step) && !r.Waiting ? " *" : ""), L.Num3(r.Normal), L.Num3(r.Standard), r.EveryText(L.Culture),
            L.Num3(r.Contribution) + (r.Concurrent ? $" ({L.T("concurrent.short")})" : ""), L.Result(r.Method))).ToList();
        suppressSelection = true;
        results.ItemsSource = view;
        results.SelectedItem = view.FirstOrDefault(v => v.Source.Step == selectedResult);
        suppressSelection = false;
        if (selected != null && previous != selected.Step) FillStepSettings(selected);
        groupsBox.Visibility = study.Settings.RepeatedLow ? Visibility.Visible : Visibility.Collapsed;
        groups.ItemsSource = selected?.Groups.Select(g => new GroupRow(L.Num3(g.Seconds), g.Count.ToString())).ToList();
        var spread = StudyRules.StudyCycleSpread(study);
        cycles.ItemsSource = spread.Rows.Select(c => new CycleRow(c.Cycle.ToString(), L.Num3(c.Elapsed), L.Num3(c.Workload),
            c.Concurrent > 0 ? L.Num3(c.Concurrent) : "—", c.Incomplete ? L.T("cycles.incomplete") : (c.Outlier ? "⚠ " : "") + L.Pct(c.DiffPercent, 0, true))).ToList();
        cyclesNote.Text = CycleNote(study, spread.Rows);
        cyclesNote.Visibility = cyclesNote.Text.Length > 0 ? Visibility.Visible : Visibility.Collapsed;
        timesNote.Text = TimesNote(rows);
        timesNote.Visibility = timesNote.Text.Length > 0 ? Visibility.Visible : Visibility.Collapsed;
        RenderSeen(rows);
        // Hesap adımları: Analysis.Steps'in kendi ara değerleri, burada hesap yapılmaz (tarayıcı: renderCalc).
        calc.ItemsSource = rows.Select(r => new CalcRow(r.Step, L.Num3(r.Base), L.Num(r.Pace), L.Num3(r.Normal), L.T(r.Waiting ? "calc.waiting" : r.Machine ? "calc.machine" : "calc.human", ("p", L.Num(r.Rate))),
            L.Num3(r.Standard), L.Num(r.Times), r.EveryOnly(L.Culture), L.Num3(r.Contribution), StudyExport.CalcNote(r, L.Lang)))
            .Append(new CalcRow(L.T("calc.total"), "", "", "", "", "", "", "", L.Num3(StudyRules.TotalStandard(rows).Total), ""))
            .Concat(rows.Sum(r => r.Overrun) is > 0 and var over ? new[] { new CalcRow(L.T("calc.overrun"), "", "", "", "", "", "", "", L.Num3(over), "") } : Array.Empty<CalcRow>())
            .Concat(StudyRules.SplitTotal(rows) is var (work, wait) ? new[] { ("calc.work", work), ("calc.wait", wait) }.Select(x => new CalcRow(L.T(x.Item1), "", "", "", "", "", "", "", L.Num3(x.Item2), "")) : Array.Empty<CalcRow>()).ToList();
        calcNote.Text = string.Join(" ", MachineNotes(study, rows).Select(x => x + ".").Prepend(L.T("calc.method." + study.Settings.Method)));
        RenderSummary(study, rows);
        RenderCharts();
        RenderAdvanced(study, rows, selected);
        analysisGuide.Text = L.T(study.Settings.Stable ? "guide.stable" : "guide.general") + " " + L.T("guide.tail");
        analysisStatus.Text = "";
    }

    /// <summary>
    /// v2.3 (C3): iş yükü ile ölçülen geçen süre arasındaki fark açıklanır (tarayıcı: renderCycleNote). Eşzamanlı adımların
    /// süresi farkı kapatıyorsa açıklama, kapatmıyorsa (üst üste kayıt) uyarı.
    /// </summary>
    internal static string CycleNote(Study study, IEnumerable<CycleSpreadRow> rows)
    {
        var list = rows.ToList();
        var inner = StudyRules.ConcurrentSteps(study);
        var notes = new List<string>();
        if (inner.Count > 0 && list.Any(c => c.Concurrent > 0))
            notes.Add(L.T("cycles.explain", ("steps", string.Join(", ", StudyRules.StepOrder(study).Where(inner.Contains)))));
        int overlap = list.Count(c => c.Workload - c.Concurrent > c.Elapsed + 1e-6);
        if (overlap > 0) notes.Add(L.T("cycles.overlap", ("k", overlap)));
        return string.Join(" ", notes);
    }

    /// <summary>Makine adımına tempo ve tolerans uygulanmadığı: hesap adımlarının altında (tarayıcı: machineNotes).</summary>
    internal static List<string> MachineNotes(Study study, IReadOnlyList<StepResult> rows)
    {
        var s = study.Settings;
        var notes = new List<string>();
        bool pending = StudyRules.StandardPending(study);
        var machines = rows.Where(r => r.Machine && r.Count > 0).ToList();
        var plain = machines.Where(r => !study.StepPace.ContainsKey(r.Step) && r.Rated == 0).Select(r => r.Step).ToList();
        if (plain.Count > 0 && s.Pace != 100) notes.Add(L.T("w.machine.note", ("steps", string.Join(", ", plain))));
        if (!pending && s.Allowance > 0 && machines.Count > 0 && s.MachineRate is null) notes.Add(L.T("w.machine.noAllowance"));
        if (!pending && machines.Count > 0 && s.MachineRate is double rate) notes.Add(L.T("w.machine.withRate", ("m", L.Num(rate))));
        return notes;
    }

    private const int ShownSteps = 3; // bilgi satırlarında en çok bu kadar adım adıyla yazılır

    /// <summary>Tek çevrimde birden çok kez ölçülenler, az çevrimde görülen adımlar ile elle yazılanlar, ardından kaydı eksik olanlar (tarayıcı: renderSeen).</summary>
    private static List<StepResult>[] SeenLists(IReadOnlyList<StepResult> rows) => new[]
    {
        rows.Where(r => r.OneCycle).ToList(),
        rows.Where(r => r.SeenAs is "split" or "two" or "one" or "cut").Concat(rows.Where(r => r.SeenAs == "manual")).ToList(),
        rows.Where(r => r.SeenAs == "assumed").ToList()
    };
    private static string SeenLine(StepResult r, bool print) => $"{r.Step}: {StudyExport.SeenText(r, L.Lang)}." + (print || r.SeenAs == "manual" ? "" : " " + L.T("seen.write"));

    private static string TimesLine(StepResult r, bool print) => $"{r.Step}: {StudyExport.TimesText(r, L.Lang)}." + (print || r.TimesSet ? "" : " " + L.T("times.write"));

    /// <summary>Sonucun üstündeki bilgi satırları; Times: kutu "Çevrimde kaç kez?" sorar, değilse sıklık kutusu açılacak adım ("ve N adım daha" satırında null). Yazdırmada "yazın" çağrısı yoktur.</summary>
    private static List<(string Text, string? Step, bool Times)> SeenRows(IReadOnlyList<StepResult> rows, bool print)
    {
        var lines = new List<(string, string?, bool)>();
        foreach (var (list, i) in SeenLists(rows).Select((x, i) => (x, i)))
        {
            bool times = i == 0;
            lines.AddRange(list.Take(ShownSteps).Select(r => (times ? TimesLine(r, print) : SeenLine(r, print), (string?)r.Step, times)));
            if (list.Count > ShownSteps) lines.Add((print ? L.T("seen.more", ("n", list.Count - ShownSteps)) : times ? L.T("times.moreWhere", ("n", list.Count - ShownSteps)) : L.T("seen.moreWhere", ("n", list.Count - ShownSteps)), null, times));
        }
        return lines;
    }
    internal static List<string> SeenLines(IReadOnlyList<StepResult> rows, bool print = false) => SeenRows(rows, print).Select(x => x.Text).ToList();

    private void RenderSeen(IReadOnlyList<StepResult> rows)
    {
        var lines = SeenRows(rows, print: false);
        seenPanel.Children.Clear();
        foreach (var (line, named, times) in lines)
        {
            var text = new TextBlock { Text = line, TextWrapping = TextWrapping.Wrap, Margin = new Thickness(0, 2, 12, 2), VerticalAlignment = VerticalAlignment.Center };
            if (named is not string step) { seenPanel.Children.Add(text); continue; }
            string ask = times ? L.T("field.stepTimes") + "?" : L.T("seen.every");
            var box = Ui.Input(72, current != null && (times ? current.StepTimes : current.Frequency).TryGetValue(step, out int written) ? written.ToString() : "");
            System.Windows.Automation.AutomationProperties.SetName(box, ask + " " + step);
            void SaveBox() { if (times) SaveTimes(step, box); else SaveEvery(step, box); }
            box.LostFocus += (_, _) => Guard(SaveBox);
            box.KeyDown += (_, e) => { if (e.Key == System.Windows.Input.Key.Enter) { e.Handled = true; Guard(SaveBox); } };
            seenPanel.Children.Add(Ui.Stack(text, Ui.Row(new TextBlock { Text = ask, FontWeight = FontWeights.SemiBold, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(0, 0, 8, 0) }, box)));
        }
        seenFrame.Visibility = lines.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
    }

    /// <summary>Sonucun üstündeki "Çevrimde kaç kez?" kutusu; boş bırakılırsa kayıtlardan sayılır (tarayıcı: saveTimes).</summary>
    private void SaveTimes(string step, TextBox box)
    {
        if (current == null) return;
        int? old = current.StepTimes.TryGetValue(step, out int before) ? before : null;
        int? value;
        try
        {
            value = box.Text.Trim().Length == 0 ? null : PositiveInt(box.Text, "name.stepTimes");
            if (value > StudyRules.StepTimesMax) throw Error("msg.stepTimesInvalid");
        }
        catch { box.Text = old?.ToString() ?? ""; throw; }
        if (value == old) return;
        if (!AllowChange("settings")) { RefreshAnalysis(); return; }
        if (value is int n) current.StepTimes[step] = n; else current.StepTimes.Remove(step);
        if (selectedResult == step) stepTimes.Text = value?.ToString() ?? "";
        Save();
        RefreshAnalysis();
    }

    /// <summary>"Kaç çevrimde bir?" kutusundan sıklık; boş bırakılırsa kayıtlardan bulunur (tarayıcı: saveEvery).</summary>
    private void SaveEvery(string step, TextBox box)
    {
        if (current == null) return;
        int? old = current.Frequency.TryGetValue(step, out int before) ? before : null;
        int? value;
        try { value = box.Text.Trim().Length == 0 ? null : PositiveInt(box.Text, "name.frequency"); }
        catch { box.Text = old?.ToString() ?? ""; throw; }
        if (value == old) return;
        if (!AllowChange("settings")) { RefreshAnalysis(); return; }
        if (value is int n) current.Frequency[step] = n; else current.Frequency.Remove(step);
        if (selectedResult == step) every.Text = value?.ToString() ?? "";
        Save();
        RefreshAnalysis();
    }

    /// <summary>Çevrimdeki tekrarı kesin olmayan adımlar ve çevrimleri için tek satır not; Özet'te toplamın kartında da yazar (tarayıcı: times-note); yoksa boş.</summary>
    internal static string TimesNote(IEnumerable<StepResult> rows)
    {
        var steps = rows.Select(r => r.UnsureText(L.T("times.cycle"))).Where(x => x.Length > 0).ToList();
        return steps.Count == 0 ? "" : L.T("times.unsure", ("steps", string.Join(", ", steps)));
    }

    /// <summary>Sonucun neyi kapsadığı: kaç video, kaç operatör; tek operatörde ekip standardı için ne yapılacağı.</summary>
    private static List<string> ScopeNotes(Study study)
    {
        var (videos, operators) = StudyRules.MeasureScope(study);
        var notes = new List<string> { L.T(operators > 0 ? "w.scope" : "w.scope.noName", ("v", videos), ("o", operators)) };
        if (operators < 2) notes.Add(L.T("w.scope.more"));
        return notes;
    }

    /// <summary>Özet kartları: ekranda ve yazdırmada aynı içerik.</summary>
    private static List<(string Label, string Value, IReadOnlyList<string> Details)> SummaryCards(Study study, IReadOnlyList<StepResult> rows)
    {
        var cards = new List<(string, string, IReadOnlyList<string>)>();
        if (rows.Count == 0) return cards;
        var (total, missing) = StudyRules.TotalStandard(rows);
        var s = study.Settings;
        var parts = StudyRules.MatchingParts(study.AllowanceParts, s.Allowance);
        string basis = L.T("summary.basis", ("pace", L.Pct(s.Pace)), ("al", L.Pct(s.Allowance, 1))) +
            (parts.Count > 0 ? " (" + string.Join(" + ", StudyRules.AllowancePartNames.Where(parts.ContainsKey).Select(k => PrintReport.PartName(k) + " " + L.Num(parts[k]))) + ")" : "");
        var totalDetails = new List<string>();
        // Bekleme adımı varsa "40 sn: 30 iş, 10 bekleme" (tarayıcı: splitNote)
        if (StudyRules.SplitTotal(rows) is var (workPart, waitPart)) totalDetails.Add(L.T("summary.split", ("total", L.Num3(total)), ("work", L.Num3(workPart)), ("wait", L.Num3(waitPart))));
        if (missing) totalDetails.Add(L.T("summary.incomplete"));
        if (TimesNote(rows) is { Length: > 0 } unsure) totalDetails.Add(unsure);
        // v2.4: tempo ve tolerans onaylanmadan sayı "standart süre" diye gösterilmez; kapasite ve takt da hesaplanmaz.
        bool pending = StudyRules.StandardPending(study), plain = StudyRules.PlainAverage(study);
        if (pending) { if (!StudyRules.AllowanceMissing(study)) totalDetails.Add(L.T("w.summary.pending")); }
        else if (StudyRules.StudyCycleSpread(study).Count < StudyRules.RecommendedCycles(study).Floor || rows.Any(r => !r.Concurrent && r.Count > 0 && r.Sufficiency != "Yeterli")) totalDetails.Add(L.T("w.summary.few"));
        if (!pending || !plain) totalDetails.Add(basis);
        // v2.3: kullanılan pay formülü ve eşzamanlı (iç iş) süre
        if (!pending) totalDetails.Add(L.T("formula." + s.Method, ("al", L.Pct(s.Allowance, 1))));
        if (StudyRules.ConcurrentStandard(rows) is double inner) totalDetails.Add(L.T("summary.concurrent", ("s", L.Seconds(inner))));
        if (rows.Sum(r => r.Overrun) is > 0 and var over) totalDetails.Add(L.T("summary.overrun", ("s", L.Seconds(over)), ("steps", string.Join(", ", rows.Where(r => r.Overrun > 0).Select(r => r.Step)))));
        cards.Add((L.T(!pending ? "summary.total" : plain ? "w.summary.average" : "w.summary.provisional"), L.Seconds(total), totalDetails));
        if (!pending) cards.Add((L.T("summary.rate"), total > 0 ? L.T("summary.rateUnit", ("n", L.Num(3600 / total.Value, 0))) : "—", Array.Empty<string>()));
        // v2.5.3 (H1-1): takt doluluğu ve gereken operatör yalnız operatörün işiyle; makine adımı taktla ayrı (Rother & Harris 2001).
        var tc = Advanced.TaktCheck(rows, study.Takt);
        if (study.Takt is double takt && total > 0 && !pending && tc.Operator is double opTime)
        {
            double load = tc.Load!.Value;
            var taktLines = new List<string> { L.T(tc.Machines.Count > 0 ? "summary.taktDetailOp" : "summary.taktDetail", ("std", L.Num3(opTime)), ("takt", L.Num3(takt))),
                L.T("summary.operators", ("n", L.Num(tc.Operators!.Value, 2))) };
            taktLines.AddRange(tc.Machines.Select(m => L.T(tc.MachineOver.Contains(m.Step) ? "summary.machineOver" : "summary.machineOk", ("step", m.Step), ("s", L.Num3(m.Seconds)))));
            cards.Add((L.T("summary.takt"), L.T(load <= 100 ? "summary.taktOk" : "summary.taktOver", ("p", L.Pct(load)), ("over", L.Pct(load - 100))), taktLines));
        }
        var bad = rows.Where(r => r.Sufficiency == "Yetersiz").ToList();
        int na = rows.Count(r => r.Sufficiency == "Hesaplanamıyor" && r.Count > 0);
        var details = bad.Take(ShownSteps).Select(r => NeedLine(r, s)).ToList();
        if (bad.Count > ShownSteps) details.Add(L.T("seen.more", ("n", bad.Count - ShownSteps)));
        if (na > 0) details.Add(L.T("summary.na", ("k", na)));
        var spread = StudyRules.StudyCycleSpread(study);
        if (StudyRules.RecommendedCycles(study).Table is int table && table > spread.Count) details.Add(L.T("w.table.detail", ("n", table), ("c", spread.Count)));
        details.AddRange(ScopeNotes(study));
        if (s.RepeatedLow) details.Add(L.T("w.suff.repeated"));
        details.AddRange(PaceLines(study));
        // Hesaplanamayan adım varken "Tüm adımlar yeterli" denmez.
        cards.Add((L.T("summary.sufficiency"), bad.Count > 0 ? L.T("summary.need", ("k", bad.Count)) : na > 0 ? L.T("summary.undecided") : L.T("summary.allOk"), details));
        if (spread.Rows.Count > 1)
            cards.Add((L.T("summary.cycles"), L.T("summary.cyclesValue", ("n", spread.Count), ("cv", L.Pct(spread.Variation, 1))),
                spread.Rows.Where(c => c.Outlier).Select(c => L.T("summary.outlier", ("c", c.Cycle), ("d", L.Pct(c.DiffPercent, 0, true))))
                    .Concat(spread.Rows.Where(c => c.Incomplete).Select(c => L.T("summary.cycleIncomplete", ("c", c.Cycle)))).ToList()));
        var byVideo = StudyRules.VideoSpread(study).Where(x => x.Cycles > 0).ToList();
        if (byVideo.Count > 1)
        {
            double low = byVideo.Min(x => x.Mean!.Value), high = byVideo.Max(x => x.Mean!.Value);
            cards.Add((L.T("summary.videos"), L.T("summary.videosValue", ("d", Math.Round((high - low) / low * 100, MidpointRounding.AwayFromZero))),
                byVideo.Select(x => L.T("summary.videosRow", ("who", L.T("w.clip.short", ("n", x.Clip + 1)) + (x.Operator.Length > 0 ? " · " + x.Operator : "")), ("s", L.Seconds(x.Mean)), ("n", x.Cycles))).ToList()));
        }
        int outs = Advanced.Outliers(study).Sum(g => g.Rows.Count);
        if (outs > 0) cards.Add((L.T("summary.outliersLabel"), L.T("summary.outliers", ("n", outs)), new[] { L.T("summary.outliersDetail") }));
        // Kayıp NVA payındadır, hatanın ve güvenilmez kaydın süresi hiç sayılmaz; hepsi kartın altında ayrıca yazılır (C19, tarayıcıyla aynı).
        var (byClass, all, innerMs) = StudyRules.ClassShares(study);
        var marks = new[] { ("summary.loss", StudyRules.LossTime(study)), ("summary.unreliable", StudyRules.UnreliableTime(study)), ("summary.error", StudyRules.ErrorTime(study)) }.Where(x => x.Item2.Ms > 0)
            .Select(x => L.T(x.Item1, ("s", L.Seconds(x.Item2.Ms / 1000d)), ("steps", string.Join(", ", x.Item2.Steps)))).ToList();
        // v2.5.3 (H5-3): eşzamanlı adımın ev sahibinin içine düşen süresi bir kez sayılır; ne kadar olduğu ayrıca yazılır.
        if (innerMs > 0) marks.Add(L.T("summary.concurrentShare", ("s", L.Seconds(innerMs / 1000d))));
        // Hiç sınıf verilmediyse "sınıfsız %100" bir şey söylemez.
        bool classed = byClass["VA"] + byClass["SVA"] + byClass["NVA"] > 0;
        if (all > 0 && (classed || marks.Count > 0))
        {
            var shown = byClass.Where(x => x.Value > 0).OrderByDescending(x => x.Value).ToList();
            var rounded = StudyRules.RoundShares(shown.Select(x => (double)x.Value / all * 100).ToList());
            cards.Add((L.T("summary.classes"), string.Join(" · ", shown.Select((x, i) => (x.Key.Length > 0 ? x.Key : L.T("summary.noClass")) + " " + L.Pct(rounded[i]))), marks));
        }
        else if (all == 0 && marks.Count > 0)
            cards.Add((L.T("summary.classes"), L.T("summary.allError"), marks));
        return cards;
    }

    private static string NeedLine(StepResult r, Settings s) => L.T("summary.needDetail", ("step", r.Step), ("c", r.Count), ("n", StudyRules.RequiredObservations(r, s)));

    private void RenderSummary(Study study, IReadOnlyList<StepResult> rows)
    {
        summary.Children.Clear();
        foreach (var (label, value, details) in SummaryCards(study, rows))
        {
            var stack = Ui.Stack(new TextBlock { Text = label, Foreground = Ui.Soft, FontSize = 12.5 },
                new TextBlock { Text = value, FontSize = 19, FontWeight = FontWeights.SemiBold, Foreground = Ui.Ink, TextWrapping = TextWrapping.Wrap, Margin = new Thickness(0, 2, 0, 2) });
            // Yeterlilik kartının ilk satırları yetersiz adımlardır (SummaryCards ile aynı sıra): basınca gözlemleri açılır.
            var need = label == L.T("summary.sufficiency") ? rows.Where(r => r.Sufficiency == "Yetersiz").ToList() : new List<StepResult>();
            for (int i = 0; i < details.Count; i++)
            {
                int at = i, place = stack.Children.Count;
                stack.Children.Add(i < Math.Min(need.Count, ShownSteps) ? NeedStepButton(details[i], () => ShowStepDetail(need[at]))
                    : i == ShownSteps && need.Count > ShownSteps ? NeedStepButton(details[i], () =>
                    {
                        // "ve N adım daha": kalan adımlar düğmenin yerine açılır (tarayıcı: need-more)
                        stack.Children.RemoveAt(place);
                        for (int k = ShownSteps; k < need.Count; k++) { var row = need[k]; stack.Children.Insert(place + k - ShownSteps, NeedStepButton(NeedLine(row, study.Settings), () => ShowStepDetail(row))); }
                    })
                    : new TextBlock { Text = details[i], FontSize = 12, Foreground = Ui.Ink, TextWrapping = TextWrapping.Wrap });
            }
            var card = Ui.Box(stack);
            card.Width = 250;
            card.Margin = new Thickness(0, 0, 8, 8);
            summary.Children.Add(card);
        }
    }

    /// <summary>Grafik öğeleri: genişlik verilir (ekranda kutuya, yazdırmada sayfaya göre).</summary>
    private List<UIElement> ChartElements(double width, bool framed)
    {
        var list = new List<UIElement>();
        var study = current;
        if (study == null) return list;
        var rows = StudyRules.InProcessOrder(study, Analysis.Steps(study));
        var spread = StudyRules.StudyCycleSpread(study);
        string unit = L.Lang == "tr" ? "sn" : "s";
        var defs = study.Steps.GroupBy(x => x.Name).ToDictionary(g => g.Key, g => g.First().Classification);
        string ClassOf(string step) => defs.TryGetValue(step, out var c) ? c :
            study.Observations.Where(o => o.Step == step && o.Classification != "").GroupBy(o => o.Classification).OrderByDescending(g => g.Count()).Select(g => g.Key).FirstOrDefault() ?? "";
        var stepData = rows.Where(r => r.Contribution is not null && !r.Concurrent)
            .Select(r => new StepBar(r.Step, r.Contribution!.Value, ClassOf(r.Step), L.Num3(r.Contribution) + " " + unit)).ToList();
        UIElement Frame(string title, UIElement chart) => framed
            ? Ui.Box(Ui.Stack(Ui.Text(title, 13.5, true), chart))
            : Ui.Stack(Ui.Text(title, 12, true), chart);
        if (stepData.Count > 0)
            list.Add(Frame(L.T(StudyRules.StandardPending(study) ? "w.chart.steps" : "chart.steps"), Charts.StepChart(stepData, width, c => c.Length > 0 ? c : L.T("summary.noClass"))));
        if (spread.Rows.Count > 1)
            list.Add(Frame(L.T("chart.cycles"), Charts.CycleChart(
                spread.Rows.Select(c => new CycleBar(c.Cycle.ToString(), c.Elapsed, c.Outlier, L.Num3(c.Elapsed) + " " + unit + (c.Incomplete ? " · " + L.T("cycles.incomplete") : ""))).ToList(),
                width, spread.Mean, L.T("chart.mean", ("v", L.Num3(spread.Mean) + " " + unit)), L.T("th.c.cycle"),
                v => v.ToString(v < 10 ? "0.#" : "0", L.Culture))));
        return list;
    }

    private void RenderCharts()
    {
        charts.Children.Clear();
        double available = charts.ActualWidth > 0 ? charts.ActualWidth : 1100;
        // İki grafik yan yana sığarsa yan yana; değilse alt alta.
        double width = Math.Clamp(available >= 1000 ? available / 2 - 44 : available - 36, 300, 640);
        foreach (var chart in ChartElements(width, framed: true))
        {
            if (chart is FrameworkElement fe) fe.Margin = new Thickness(0, 0, 10, 10);
            charts.Children.Add(chart);
        }
    }

    // ------------------------------------------------------------ çıktılar

    private void ShowStatistics()
    {
        if (current == null) return;
        var s = current.Settings;
        var dfs = Enumerable.Range(1, 30).Concat(new[] { 40, 60, 120 });
        var values = dfs.Select(df => $"{df,4}    {MathNet.Numerics.Distributions.StudentT.InvCDF(0, 1, df, (1 + s.Confidence / 100) / 2).ToString("0.0000", L.Culture)}");
        var window = new Window { Title = L.T("tTable.title", ("c", L.Num(s.Confidence))), Width = 490, Height = 620, Owner = this };
        window.Content = new TextBox
        {
            IsReadOnly = true, Margin = new Thickness(12), VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
            FontFamily = new FontFamily("Consolas"), Text = L.T("tTable.formula") + "\n\n" + L.T("tTable.header") + "\n" + string.Join("\n", values)
        };
        window.ShowDialog();
    }

    private void Export()
    {
        if (current == null) return;
        ApplySettings();
        SaveInfo();
        var dialog = new SaveFileDialog
        {
            FileName = StudyTransfer.SuggestedFileName(current, ".xlsx", L.T("file.analysisSuffix")), Filter = $"{L.T("d.filter.excel")}|*.xlsx",
            DefaultExt = ".xlsx", AddExtension = true
        };
        if (dialog.ShowDialog(this) == true) StudyExport.Write(current, dialog.FileName, L.Lang);
    }

    private void Print()
    {
        if (current == null) return;
        ApplySettings();
        SaveInfo();
        if (current.IsSampling)
        {
            var r = Advanced.AnalyzeSampling(current);
            PrintReport.Print(this, current, SamplingCards(current), width => r.N > 0
                ? new List<UIElement> { Ui.Stack(Ui.Text(L.T("s.chart"), 12, true), Charts.SamplingChart(SamplingBars(r), Math.Min(width, 640))) }
                : new List<UIElement>());
            return;
        }
        var rows = StudyRules.InProcessOrder(current, Analysis.Steps(current));
        PrintReport.Print(this, current, SummaryCards(current, rows), width => ChartElements(Math.Min(width, 640), framed: false));
    }

    // ------------------------------------------------------------ önce / sonra

    private void ShowCompare()
    {
        if (studyList.Count < 2) throw Error("msg.compareNeedTwo");
        var before = new ComboBox { MinWidth = 300, MinHeight = 28 };
        var after = new ComboBox { MinWidth = 300, MinHeight = 28 };
        foreach (var s in studyList) { before.Items.Add($"{s.Code} · {s.Name}"); after.Items.Add($"{s.Code} · {s.Name}"); }
        int first = Math.Max(0, studyList.FindIndex(s => s.Id == selectedStudyId));
        before.SelectedIndex = first;
        after.SelectedIndex = first == 0 ? 1 : 0;
        var summaryText = Ui.Text("", 14, true);
        var pendingText = Ui.Text("", 13, false, Ui.Brush("#7A4B00"));
        var table = Ui.Table();
        Ui.Columns(table, (L.T("th.r.step"), "Step", false), (L.T("compare.thBefore"), "Before", true), (L.T("compare.thAfter"), "After", true),
            (L.T("compare.thDiff"), "Diff", true), (L.T("compare.thDiffPct"), "DiffPercent", true));
        table.MinHeight = 200;
        void Render()
        {
            if (before.SelectedIndex < 0 || after.SelectedIndex < 0) return;
            var c = StudyRules.Compare(studyList[before.SelectedIndex], studyList[after.SelectedIndex]);
            table.ItemsSource = c.Rows.Select(r => new CompareViewRow(r.Step, L.Num3(r.Before), L.Num3(r.After),
                r.Diff is double d ? (d > 0 ? "+" : "") + L.Num3(d) : "", L.Pct(r.DiffPercent, 1, true))).ToList();
            string Rate(double? x) => x > 0 ? L.Num(3600 / x.Value, 0) : "—";
            // Ortak adım yoksa iki toplamın farkı anlamsızdır: yüzde başlığı yerine uyarı.
            bool common = c.Rows.Any(r => r.Before is not null && r.After is not null);
            summaryText.Text = !common ? L.T("compare.noCommon")
                : c.Before is not null && c.After is not null
                ? L.T("compare.result", ("before", L.Seconds(c.Before)), ("after", L.Seconds(c.After)), ("d", L.Pct(c.DiffPercent, 1, true)), ("rb", Rate(c.Before)), ("ra", Rate(c.After)))
                : L.T("compare.incomplete");
            var waiting = new[] { studyList[before.SelectedIndex], studyList[after.SelectedIndex] }.Where(StudyRules.StandardPending).Select(s => s.Code).ToList();
            pendingText.Text = waiting.Count > 0 ? L.T("w.compare.pending", ("codes", string.Join(", ", waiting))) : "";
            pendingText.Visibility = waiting.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
        }
        // Yan yana video: iki etüdün videosu; adım seçilince ikisi de o adımın ilk kaydının başına gider.
        VideoOynatici Media() => new(muted: true) { Height = 220 };
        var mediaBefore = Media();
        var mediaAfter = Media();
        var capBefore = Ui.Hint("");
        var capAfter = Ui.Hint("");
        var stepCombo = new ComboBox { MinWidth = 200, MinHeight = 28 };
        var picked = new Dictionary<VideoOynatici, string>();
        Study? Side(VideoOynatici m) => m == mediaBefore ? (before.SelectedIndex >= 0 ? studyList[before.SelectedIndex] : null) : (after.SelectedIndex >= 0 ? studyList[after.SelectedIndex] : null);
        void LoadSide(VideoOynatici m, TextBlock cap)
        {
            var s = Side(m);
            string? path = picked.TryGetValue(m, out var p) ? p : s != null && System.IO.File.Exists(s.Video) ? s.Video : null;
            if (path is null) m.Close(); else m.Open(path);
            cap.Text = s is null ? "" : $"{s.Code} · {s.Name}" + (path is null ? " · " + L.T("cmp.noVideo") : "");
        }
        void FillSteps()
        {
            if (before.SelectedIndex < 0 || after.SelectedIndex < 0) return;
            var keep = stepCombo.SelectedItem as string;
            stepCombo.Items.Clear();
            foreach (var n in StudyRules.StepOrder(studyList[before.SelectedIndex]).Concat(StudyRules.StepOrder(studyList[after.SelectedIndex])).Distinct()) stepCombo.Items.Add(n);
            if (keep != null && stepCombo.Items.Contains(keep)) stepCombo.SelectedItem = keep;
            LoadSide(mediaBefore, capBefore);
            LoadSide(mediaAfter, capAfter);
        }
        stepCombo.SelectionChanged += (_, _) => Guard(() =>
        {
            if (stepCombo.SelectedItem is not string step) return;
            foreach (var (m, cap) in new[] { (mediaBefore, capBefore), (mediaAfter, capAfter) })
            {
                var s = Side(m);
                // Yan yana izlemede yalnız ilk video kullanılır.
                var first = s?.Observations.Where(o => StudyRules.ClipOf(o.StartMs) == 0 && o.Step == step && !o.Excluded && o.EndMs > o.StartMs).OrderBy(o => o.StartMs).FirstOrDefault();
                cap.Text = s is null ? "" : $"{s.Code} · {s.Name} · {step} · " + (first is null ? L.T("cmp.missing") : L.Clock(first.StartMs));
                if (first != null && m.HasSource) { m.Pause(); m.PositionMs = first.StartMs; }
            }
        });
        Button Pick(string key, VideoOynatici m, TextBlock cap)
        {
            var button = Btn(key, () =>
            {
                if (PickVideo() is not string path) return;
                picked[m] = path;
                LoadSide(m, cap);
            });
            return button;
        }
        var sideBySide = new Expander
        {
            Header = L.T("cmp.video.title"), Margin = new Thickness(0, 6, 0, 0),
            Content = Ui.Stack(Ui.Hint(L.T("cmp.video.hint")),
                Ui.Row(Pick("cmp.pickBefore", mediaBefore, capBefore), Pick("cmp.pickAfter", mediaAfter, capAfter), Ui.Field(L.T("th.r.step"), stepCombo),
                    Btn("cmp.play", () => { foreach (var m in new[] { mediaBefore, mediaAfter }) if (m.HasSource) m.Play(); }),
                    Btn("cmp.pause", () => { mediaBefore.Pause(); mediaAfter.Pause(); })),
                new UniformGrid2(Ui.Stack(capBefore, new Border { Background = Brushes.Black, Child = mediaBefore, Margin = new Thickness(0, 0, 6, 0) }),
                    Ui.Stack(capAfter, new Border { Background = Brushes.Black, Child = mediaAfter })))
        };
        before.SelectionChanged += (_, _) => Guard(() => { Render(); FillSteps(); });
        after.SelectionChanged += (_, _) => Guard(() => { Render(); FillSteps(); });
        var close = new Button { Content = L.T("dialog.close"), IsCancel = true, MinWidth = 90, HorizontalAlignment = HorizontalAlignment.Right };
        var body = new DockPanel { Margin = new Thickness(16) };
        var head = Ui.Stack(Ui.Row(Ui.Field(L.T("compare.before"), before), Ui.Field(L.T("compare.after"), after)), summaryText, pendingText, sideBySide);
        var foot = Ui.Stack(Ui.Hint(L.T("compare.hint")), close);
        DockPanel.SetDock(head, Dock.Top);
        DockPanel.SetDock(foot, Dock.Bottom);
        body.Children.Add(head);
        body.Children.Add(foot);
        body.Children.Add(table);
        var window = new Window
        {
            Title = L.T("compare.title"), Owner = this, Width = 820, Height = 600, Content = body,
            Background = Ui.Brush("#F0F4F8"), WindowStartupLocation = WindowStartupLocation.CenterOwner
        };
        close.Click += (_, _) => window.Close();
        window.Closed += (_, _) => { mediaBefore.Close(); mediaAfter.Close(); };
        window.Height = 820;
        Guard(Render);
        Guard(FillSteps);
        window.ShowDialog();
    }
}

/// <summary>İki eşit sütunlu basit ızgara (yan yana video).</summary>
internal sealed class UniformGrid2 : Grid
{
    public UniformGrid2(UIElement left, UIElement right)
    {
        ColumnDefinitions.Add(new ColumnDefinition());
        ColumnDefinitions.Add(new ColumnDefinition());
        Children.Add(left);
        SetColumn(right, 1);
        Children.Add(right);
    }
}
