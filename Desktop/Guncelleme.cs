using System.IO;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;

namespace VideoZamanEtudu;

/// <summary>
/// Yeni sürüm haberi: başlığın altında ince bir şerit (pencere açmaz, ölçümü bölmez).
/// Program kendiliğinden ağa çıkmaz. Önce sorar; kullanıcı "Evet, bak" demeden ya da "Güncellemeleri denetle"ye basmadan bağlantı
/// kurulmaz. İzin varsa UpdateRules.IntervalDays günde bir GitHub'dan yalnız son sürümün numarası OKUNUR; etüt, video ya da kullanım
/// bilgisi gönderilmez. Program kendini değiştirmez, indirme sayfasını önerir.
/// Kurum ayarı: VideoZamanEtudu.exe yanına ya da %LOCALAPPDATA%\VideoZamanEtudu klasörüne guncelleme.json → { "kapali": true }
/// soruyu, denetimi ve düğmeyi tümüyle kaldırır.
/// </summary>
public partial class MainWindow
{
    private const string ReleasePage = "https://github.com/" + FeedbackRepo + "/releases/latest";
    private const string ReleaseApi = "https://api.github.com/repos/" + FeedbackRepo + "/releases/latest";

    private readonly TextBlock updateText = new() { TextWrapping = TextWrapping.Wrap, Foreground = Ui.Ink, VerticalAlignment = VerticalAlignment.Center };
    private readonly StackPanel updateButtons = new() { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
    private Border updateBar = null!;
    private bool updateBusy;

    /// <summary>Son sürüm etiketini okur; öz-deneme ağ yerine sahte yanıt verir.</summary>
    internal static Func<Task<string?>> ReadLatestTag = ReadLatestTagFromGitHub;

    private static string LocalFolder => TestStoreDirectory ??
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "VideoZamanEtudu");
    private static string UpdateStateFile => Path.Combine(LocalFolder, "guncelleme-durum.json");

    private static bool UpdatesOff()
    {
        foreach (var folder in new[] { AppContext.BaseDirectory, LocalFolder })
        {
            try
            {
                var file = Path.Combine(folder, "guncelleme.json");
                if (File.Exists(file)) return UpdateRules.IsOff(File.ReadAllText(file));
            }
            catch (Exception) { /* okunamayan ayar dosyası atlanır */ }
        }
        return false;
    }

    private static UpdateState Updates
    {
        get
        {
            try { return File.Exists(UpdateStateFile) ? JsonSerializer.Deserialize<UpdateState>(File.ReadAllText(UpdateStateFile)) ?? new() : new(); }
            catch (Exception) { return new(); }
        }
        set
        {
            try { Directory.CreateDirectory(LocalFolder); File.WriteAllText(UpdateStateFile, JsonSerializer.Serialize(value)); }
            catch (Exception) { /* yazılamazsa sonraki açılışta yeniden sorulur */ }
        }
    }

    private static async Task<string?> ReadLatestTagFromGitHub()
    {
        // Kurum vekil sunucusu Windows ayarından, oturumun kendi kimliğiyle.
        using var handler = new HttpClientHandler { DefaultProxyCredentials = CredentialCache.DefaultCredentials };
        using var http = new HttpClient(handler) { Timeout = TimeSpan.FromSeconds(10), MaxResponseContentBufferSize = 1 << 20 };
        http.DefaultRequestHeaders.UserAgent.ParseAdd("VideoZamanEtudu");
        http.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
        return UpdateRules.Tag(await http.GetStringAsync(ReleaseApi));
    }

    private Border BuildUpdateBar()
    {
        var row = new DockPanel();
        DockPanel.SetDock(updateButtons, Dock.Right);
        row.Children.Add(updateButtons);
        row.Children.Add(updateText);
        updateBar = Ui.Box(row, Ui.Selected, Ui.Line);
        updateBar.Margin = new Thickness(0, 8, 0, 0);
        updateBar.Visibility = Visibility.Collapsed;
        return updateBar;
    }

    /// <summary>Açılıştan 8 sn sonra; ilk kullanım turu kapandıktan sonra başlar.</summary>
    private void StartUpdateCheck()
    {
        if (TestLog != null || UpdatesOff()) return;
        var timer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(8) };
        timer.Tick += async (_, _) => { timer.Stop(); if (IsLoaded) await UpdateOnStart(); };
        timer.Start();
    }

    private async Task UpdateOnStart()
    {
        var state = Updates;
        if (state.Allowed is null)
            ShowUpdateBar(L.T("up.ask"), ("up.yes", async () => await AllowUpdates(true)), ("up.no", async () => await AllowUpdates(false)));
        else if (state.Allowed == true && UpdateRules.IsDue(state.Last, DateTime.Now))
            await CheckForUpdates(false);
    }

    private async Task AllowUpdates(bool yes)
    {
        Updates = Updates with { Allowed = yes };
        if (yes) await CheckForUpdates(false);
    }

    private async Task CheckForUpdates(bool manual)
    {
        if (updateBusy) return;
        updateBusy = true;
        string? tag;
        try { tag = await ReadLatestTag(); }
        catch (Exception) { tag = null; }   // internet yok, vekil engelledi, süre doldu
        finally { updateBusy = false; }
        var latest = UpdateRules.Parse(tag);
        var mine = UpdateRules.Parse(AppVersion);
        // Elle denetimin sonucunda haftalık denetim de açılıp kapatılabilir (ayrı bir ayar ekranı yok).
        (string, Action) weekly = Updates.Allowed == true
            ? ("up.weeklyOff", () => Updates = Updates with { Allowed = false })
            : ("up.weeklyOn", () => Updates = Updates with { Allowed = true });
        if (latest is null || mine is null)
        {
            // Otomatik denetim sessiz geçer, tarih yazılmaz: internet gelince sonraki açılışta yeniden bakılır.
            if (manual) ShowUpdateBar(L.T("up.failed"), weekly, ("up.close", () => { }));
            return;
        }
        Updates = Updates with { Last = DateTime.Now.ToString("O") };
        if (latest > mine)
        {
            if (manual || Updates.Skipped != latest.ToString())
                ShowUpdateBar(L.T("up.new", ("latest", latest.ToString()), ("mine", AppVersion)),
                    ("up.open", () => { if (TestLog != null) TestLog("güncelleme sayfası " + ReleasePage); else OpenLink(ReleasePage); }),
                    ("up.later", () => { }),
                    ("up.skip", () => Updates = Updates with { Skipped = latest.ToString() }));
        }
        else if (manual) ShowUpdateBar(L.T("up.current", ("mine", AppVersion)), weekly, ("up.close", () => { }));
    }

    private void ShowUpdateBar(string text, params (string Key, Action Do)[] buttons)
    {
        updateText.Text = text;
        updateButtons.Children.Clear();
        foreach (var (key, run) in buttons)
        {
            var b = new Button { Content = L.T(key), Padding = new Thickness(10, 3, 10, 3), Margin = new Thickness(8, 0, 0, 0) };
            b.Click += (_, _) => { updateBar.Visibility = Visibility.Collapsed; Guard(run); };
            updateButtons.Children.Add(b);
        }
        updateBar.Visibility = Visibility.Visible;
    }
}
