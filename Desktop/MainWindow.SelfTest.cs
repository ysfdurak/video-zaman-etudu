using System.Collections;
using System.Windows;
using System.Windows.Controls;

namespace VideoZamanEtudu;

/// <summary>Öz-deneme (SelfTest.cs) için iç erişim. Normal kullanımda TestLog boştur ve hiçbir şey değişmez.</summary>
public partial class MainWindow
{
    internal static string? TestStoreDirectory;
    internal static string? TestDemoDirectory;
    /// <summary>Doluysa iletiler kutu açmadan buraya yazılır ve sorular "evet" sayılır.</summary>
    internal static Action<string>? TestLog;
    internal void TestShowFeedback() => ShowFeedback();
    internal Task TestUpdateStart() => UpdateOnStart();
    internal Task TestUpdateManual() => CheckForUpdates(true);
    internal string TestUpdateBar => updateBar.Visibility == Visibility.Visible ? updateText.Text : "";
    internal void TestUpdateButton(string key) => updateButtons.Children.OfType<Button>().Single(b => (string)b.Content == L.T(key))
        .RaiseEvent(new RoutedEventArgs(System.Windows.Controls.Primitives.ButtonBase.ClickEvent));
    internal static UpdateState TestUpdates { get => Updates; set => Updates = value; }
    internal static bool TestUpdatesOff => UpdatesOff();

    internal string TestResultNote => resultNote.Visibility == Visibility.Visible ? resultNote.Text : "";
    internal void TestGuard(Action action) => Guard(action);
    internal void TestOpenDemo() => Guard(OpenDemo);
    internal void TestSelectTab(int index) => tabs.SelectedIndex = index;
    internal FrameworkElement TestTab(int index) => (FrameworkElement)((TabItem)tabs.Items[index]).Content;
    internal Study? TestCurrent => current;
    internal IReadOnlyList<Study> TestStudies => studyList;
    internal int TestStepChips => stepsPanel.Children.OfType<Button>().Count();
    internal string TestNow => nowStep.Text;
    internal string TestStatus => status.Text;
    internal bool TestReady => ready;
    internal int TestVideoWidth => video.VideoWidth;
    internal string TestVideoEngine => video.Engine;
    internal double TestVideoClock => video.PositionMs;
    internal void TestRelink(string path) { StudyRules.RelinkVideo(current!, path); LoadVideo(); }
    internal int TestObservationRows => (observations.ItemsSource as ICollection)?.Count ?? 0;
    internal int TestResultRows => (results.ItemsSource as ICollection)?.Count ?? 0;
    internal int TestSummaryCards => summary.Children.Count;
    internal int TestCharts => charts.Children.Count;
    internal string TestSettingsError => settingsError.Visibility == Visibility.Visible ? settingsError.Text : "";
    internal string TestAllowance => allowance.Text;
    internal void TestSelectStep(int index) => Guard(() => SelectStep(index));
    internal void TestAddStep(string name) { newStep.Text = name; Guard(AddStep); }
    internal void TestFilterStep(string step) => filterStep.SelectedItem = step;
    internal void TestSelectFirstRow() { if (observations.Items.Count > 0) observations.SelectedIndex = 0; }
    internal bool TestRowEditorVisible => rowEditor.Visibility == Visibility.Visible;
    internal double TestRecordsHeight => observations.ActualHeight;

    internal void TestSettings(double personal, double fatigue, double takt_)
    {
        allowanceParts["Personal"].Text = L.Num(personal, 6);
        allowanceParts["Fatigue"].Text = L.Num(fatigue, 6);
        takt.Text = L.Num(takt_, 6);
        ApplySettingsInline();
    }

    internal void TestStepPace(string step, double value)
    {
        selectedResult = step;
        stepPace.Text = L.Num(value, 6);
        Guard(ApplyStep);
    }

    internal IReadOnlyList<string> TestIdeaContributions => (ideasGrid.ItemsSource as IEnumerable<IdeaRow>)?.Select(r => r.Contribution).ToList() ?? new List<string>();

    internal List<(string Label, string Value, IReadOnlyList<string> Details)> TestCards() =>
        current == null ? new() : SummaryCards(current, StudyRules.InProcessOrder(current, Analysis.Steps(current)));

    // v2.1
    internal void TestStepField(int index, string field, string value) => Guard(() => SetStepFieldAt(index, field, value));

    // v2.2
    internal void TestCopySteps(Study source, bool replace) => Guard(() => CopyStepsFrom(source, replace));
    internal void TestModules(params string[] modules) => Guard(() =>
    {
        foreach (var (m, box) in moduleBoxes) box.IsChecked = modules.Contains(m);
    });
    internal bool TestImproveVisible => ((TabItem)tabs.Items[TabImprove]).Visibility == Visibility.Visible;
    internal int TestStepTableRows => stepTable.RowDefinitions.Count - 1;
    internal int TestSelectedTab => tabs.SelectedIndex;
    internal void TestStatus_(int index, string by)
    {
        approvedBy.Text = by;
        // Seçim değişmiyorsa (ör. adsız onay reddedildikten sonra) kaydetme elle tetiklenir (arayüzde LostFocus).
        if (studyStatus.SelectedIndex == index) Guard(SaveStatus);
        else studyStatus.SelectedIndex = index;
    }
    internal string TestApprovalError => approvedByError.Visibility == Visibility.Visible ? approvedByError.Text : "";
    internal void TestBulk(int count, string cls, string cycle)
    {
        observations.SelectedItems.Clear();
        foreach (var item in observations.Items.Cast<object>().Take(count)) observations.SelectedItems.Add(item);
        bulkClass.SelectedItem = bulkClass.Items.Cast<ComboBoxItem>().First(i => i.Tag as string == cls);
        bulkCycle.Text = cycle;
        Guard(BulkApply);
    }
    internal bool TestBulkVisible => bulkEditor.Visibility == Visibility.Visible;
    internal string TestStudyStatusLabel(Study s) => StatusLabel(s);
    internal string TestStudyState(Study s) => StudyState(s);
    // C12: kayıt düzenleyicide kapsam dışı işaretini değiştirip Güncelle (onaylı etütte önce sorulur)
    internal void TestToggleExcluded(int index)
    {
        if (current == null) return;
        SelectRow(current.Observations.OrderBy(o => o.StartMs).ThenBy(o => o.EndMs).ElementAt(index));
        Ui.SetTag(rowMark, Ui.TagOf(rowMark) == "" ? "loss" : "");
        Guard(EditRow);
    }
    internal string TestInfoNote => infoBoxes.TryGetValue("Note", out var box) ? box.Text : "";
    internal bool TestApprovedNoteVisible => approvedNoteBox.Visibility == Visibility.Visible;

    // v2.5
    internal int TestClip => clip;
    internal bool TestClipRowVisible => clipRow.Visibility == Visibility.Visible;
    internal void TestAddClip(string path) => Guard(() => AddClip(path));
    internal void TestClipOperator(string name) { clipOperator.Text = name; Guard(SaveClipOperator); }
    internal void TestRemoveClip() => Guard(RemoveClip);
    internal void TestSelectRecord(int index) => observations.SelectedIndex = index;
    internal void TestMark(int index, string mark)
    {
        SelectRow(current!.Observations.OrderBy(o => o.StartMs).ThenBy(o => o.EndMs).ElementAt(index));
        Ui.SetTag(rowMark, mark);
        Guard(EditRow);
    }
    // VZE-02: seçili kaydın başlangıç ve bitişi elle yazılıp Güncelle'ye basılır
    internal void TestRowTimes(int index, string start, string end)
    {
        SelectRow(current!.Observations.OrderBy(o => o.StartMs).ThenBy(o => o.EndMs).ElementAt(index));
        rowStart.Text = start;
        rowEnd.Text = end;
        Guard(EditRow);
    }
    internal string TestRowStart => rowStart.Text;
    internal void TestStepType(int index, string type) => Guard(() => SetStepFieldAt(index, "Type", type));
    internal void TestPace(string text) { pace.Text = text; ApplySettingsInline(); }
    internal void TestAllowanceHelp(int posture, string kg, string personal = "5")
    {
        foreach (var combo in allowanceQuestions.Values) combo.SelectedIndex = 0;
        allowancePersonal.Text = personal;
        allowanceQuestions["Posture"].SelectedIndex = posture;
        double load = double.Parse(kg, System.Globalization.CultureInfo.InvariantCulture); // yükü kapsayan tablo satırı seçilir
        allowanceWeight.SelectedIndex = load <= 0 ? 0 : 1 + Array.FindIndex(StudyRules.WeightTable, x => load <= x.Pounds * StudyRules.PoundKg);
        ApplyAllowanceHelp();
    }
    internal string TestAllowanceNote => allowanceNote.Visibility == Visibility.Visible ? allowanceNote.Text : "";
    internal string TestMissing => allowanceMissingFrame.Visibility == Visibility.Visible ? allowanceMissing.Text : "";
    internal string TestAllowanceLines => allowanceLines.Text;
    internal bool TestAllowanceHasMental => allowanceQuestions.ContainsKey("MentalStrain") || allowanceQuestions.ContainsKey("Tediousness");
    internal string TestAllowanceResult => allowanceResult.Text;
    internal void TestMachineRate(string text) { machineRate.Text = text; ApplySettingsInline(); }
    internal void TestStepTimes(string step, string text) { selectedResult = step; stepTimes.Text = text; Guard(ApplyStep); }
    internal string TestCalcNote => calcNote.Text;
    internal string TestSeen => seenFrame.Visibility == Visibility.Visible ? string.Join("\n", SeenLines(StudyRules.InProcessOrder(current!, Analysis.Steps(current!)))) : "";
    internal void TestSeenEvery(int index, string text)
    {
        var boxes = seenPanel.Children.OfType<StackPanel>().SelectMany(p => p.Children.OfType<Panel>()).SelectMany(p => p.Children.OfType<TextBox>()).ToList();
        var row = SeenRows(StudyRules.InProcessOrder(current!, Analysis.Steps(current!)), print: false).Where(x => x.Step != null).ElementAt(index);
        boxes[index].Text = text; Guard(() => { if (row.Times) SaveTimes(row.Step!, boxes[index]); else SaveEvery(row.Step!, boxes[index]); });
    }
    internal IReadOnlyList<CalcRow> TestCalc => (calc.ItemsSource as IEnumerable<CalcRow>)?.ToList() ?? new List<CalcRow>();
    internal bool TestPaceNote => ((basisBox.Content as StackPanel)?.Children.OfType<WrapPanel>().First().Children[0] as StackPanel)?.Children.OfType<TextBlock>().Any(x => x.Text == L.T("w.pace.fixed")) == true;
    internal int TestSegments => segments.Children.Count;

    // v2.4
    internal void TestNew(string purpose, string video) => Guard(() => { purposes[purpose].IsChecked = true; SetNewVideo(video); CreateStudy(); });
    internal void TestShowRecords() => ShowRecords();
    internal void TestGoMeasure() => Guard(GoMeasure);
    internal string TestSetupError => setupErrorText.Visibility == Visibility.Visible ? setupErrorText.Text : "";
    internal void TestMeasure() => Guard(Measure);
    internal void TestPlay() => Guard(Play);
    internal void TestPause() => Pause();
    internal void TestSeek(long ms) => timeline.Value = ms;
    internal bool TestPlaying => playing;
    internal string TestMeasureLabel => measureLabel.Text;
    internal bool TestStopVisible => stopButton.Visibility == Visibility.Visible;
    internal string TestProgress => progressBox.Visibility == Visibility.Visible ? progressText.Text : "";
    internal string TestAllowanceText => allowance.Text;
    internal void TestConfirm(string allowanceText) { allowance.Text = allowanceText; Guard(ConfirmBasis); }
    internal void TestSkip() => Guard(SkipBasis);
    internal bool TestBasisOpen => basisBox.IsExpanded;
    internal void TestSampleAuto(int index) => sampleAuto.SelectedIndex = index;
    internal long TestPosition => PositionMs;
    internal void TestStepAdv(bool on) => showStepAdv.IsChecked = on;
    internal void TestSetupMore() => setupMore.IsExpanded = true;

    // v2.2.1
    internal string TestChip(int index) => stepsPanel.Children.OfType<Button>().ElementAtOrDefault(index) is { Content: StackPanel p }
        ? string.Join(" ", p.Children.OfType<FrameworkElement>().Select(e => e is TextBlock t ? t.Text : e is Border { Child: TextBlock bt } ? bt.Text : "")) : "";
    internal void TestKey(System.Windows.Input.Key key)
    {
        var args = new System.Windows.Input.KeyEventArgs(System.Windows.Input.Keyboard.PrimaryDevice, PresentationSource.FromVisual(this)!, 0, key) { RoutedEvent = System.Windows.Input.Keyboard.PreviewKeyDownEvent };
        OnShortcut(this, args);
    }
    internal bool TestExcludedNext => excludedNext.IsChecked == true;
    internal string TestFilterStepValue => filterStep.SelectedItem as string ?? "";
    internal void TestOpenResult(string step)
    {
        results.SelectedItem = (results.ItemsSource as IEnumerable<ResultRow>)?.FirstOrDefault(r => r.Source.Step == step);
        results.RaiseEvent(new System.Windows.Input.MouseButtonEventArgs(System.Windows.Input.Mouse.PrimaryDevice, 0, System.Windows.Input.MouseButton.Left) { RoutedEvent = Control.MouseDoubleClickEvent });
    }
    internal string TestSufficiencyCard() => TestCards().FirstOrDefault(c => c.Label == L.T("summary.sufficiency")).Value ?? "";
    internal bool TestResumeVisible => resumeLast.Visibility == Visibility.Visible;
    internal void TestAddSetupStep(string name) { setupNewStep.Text = name; Guard(() => AddStepFrom(setupNewStep, setupNewStepClass)); }
    internal void TestAutoBalance() => Guard(AutoBalanceStations);
    internal int TestYamazumi => yamazumiBox.Children.Count;
    internal int TestWork => workBox.Children.OfType<Border>().Count();
    internal int TestIdeas => (ideasGrid.ItemsSource as ICollection)?.Count ?? 0;
    internal int TestOutliers => (outlierGrid.ItemsSource as ICollection)?.Count ?? 0;
    internal static bool TestSharesSum(string text, double expected) =>
        Math.Abs(System.Text.RegularExpressions.Regex.Matches(text, @"%\s?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)%").Select(m => double.Parse((m.Groups[1].Success ? m.Groups[1] : m.Groups[2]).Value.Replace(',', '.'), System.Globalization.CultureInfo.InvariantCulture)).Sum() - expected) < 1e-9;
    internal string TestBalanceSummary => balanceSummary.Text;
    internal void TestLoadStory() => Guard(LoadStory);
    internal void TestRateRow(int index, double rating)
    {
        if (current == null || index >= current.Observations.Count) return;
        current.Observations.OrderBy(o => o.StartMs).ElementAt(index).Rating = rating;
        Save();
        RefreshObservations();
    }
    internal void TestOpenStudy(Study study) { store.Save(study); ReloadStudies(); OpenStudy(studyList.First(s => s.Id == study.Id)); }
    internal void TestRecordSample(int index) => Guard(() => RecordSample(index));
    internal void TestRandomMoment() => Guard(GoRandomMoment);
    internal void TestNextMoment(int seconds) { sampleStep.Text = seconds.ToString(); Guard(NextMoment); }
    internal void TestUndoSample() => Guard(UndoSample);
    internal int TestSamplingRows => (samplingGrid.ItemsSource as ICollection)?.Count ?? 0;
    internal string TestSamplingText => current is null ? "" : string.Join(" | ", SamplingCards(current).SelectMany(c => c.Details.Prepend(c.Value)));
    internal int TestSamplingCards => samplingSummary.Children.Count;
    internal bool TestSamplingVisible => samplingSide.Visibility == Visibility.Visible && timeSide.Visibility != Visibility.Visible;
}
