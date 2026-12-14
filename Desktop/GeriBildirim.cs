using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace VideoZamanEtudu;

/// <summary>
/// "Geri bildirim ver" penceresi (portföy ortak deseni: ysfdurak.com/sablonlar/geri-bildirim).
/// Hiçbir veri göndermez: yalnız kullanıcının e-posta programını ya da GitHub'ı açar; etüt, video ve kayıt eklenmez.
/// Kurum ayarı: uygulama klasörüne (VideoZamanEtudu.exe yanına) ya da %LOCALAPPDATA%\VideoZamanEtudu klasörüne
/// geri-bildirim.json → { "adres": "kalite@kurum.example" } kurumun adresine yönlendirir ve GitHub düğmesini gizler;
/// { "kapali": true } düğmeyi kaldırır. Dosya yoksa geri bildirim geliştiriciye (iletisim@ / contact@ysfdurak.com) gider.
/// </summary>
public partial class MainWindow
{
    private const string FeedbackRepo = "ysfdurak/video-zaman-etudu";

    internal sealed record FeedbackSettings(string Address, bool Off);

    /// <summary>geri-bildirim.json'u uygulama klasöründe, sonra yerel veri klasöründe arar. Bozuk ya da yoksa varsayılan.</summary>
    internal static FeedbackSettings ReadFeedbackSettings()
    {
        var folders = new[]
        {
            AppContext.BaseDirectory,
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "VideoZamanEtudu"),
        };
        foreach (var folder in folders)
        {
            try
            {
                var file = Path.Combine(folder, "geri-bildirim.json");
                if (!File.Exists(file)) continue;
                using var doc = JsonDocument.Parse(File.ReadAllText(file));
                var root = doc.RootElement;
                var address = root.TryGetProperty("adres", out var a) && a.ValueKind == JsonValueKind.String ? a.GetString()!.Trim() : "";
                var off = root.TryGetProperty("kapali", out var k) && k.ValueKind == JsonValueKind.True;
                return new FeedbackSettings(address, off);
            }
            catch (Exception) { /* okunamayan ayar dosyası varsayılana düşer */ }
        }
        return new FeedbackSettings("", false);
    }

    private static string DefaultFeedbackAddress => L.Lang == "en" ? "contact@ysfdurak.com" : "iletisim@ysfdurak.com";

    private static string AppVersion =>
        typeof(MainWindow).Assembly.GetName().Version is { } v ? $"{v.Major}.{v.Minor}.{v.Build}" : "";

    private static bool OpenLink(string url)
    {
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); return true; }
        catch (Exception) { return false; }
    }

    private void ShowFeedback()
    {
        var settings = ReadFeedbackSettings();
        if (settings.Off) return;
        var org = settings.Address.Length > 0;
        var address = org ? settings.Address : DefaultFeedbackAddress;
        var body = L.T("fb.questions") + "\n\n\n— " + L.T("app.title") + " · " + L.T("fb.version") + " " + AppVersion + " · Windows";
        var mailto = "mailto:" + address + "?subject=" + Uri.EscapeDataString(L.T("fb.subject")) + "&body=" + Uri.EscapeDataString(body);
        var github = "https://github.com/" + FeedbackRepo + "/issues/new?title=" + Uri.EscapeDataString(L.T("fb.subject")) + "&body=" + Uri.EscapeDataString(body);

        TextBlock Para(string text, bool bold = false) => new()
        {
            Text = text, TextWrapping = TextWrapping.Wrap, MaxWidth = 460, Foreground = Ui.Ink,
            FontWeight = bold ? FontWeights.SemiBold : FontWeights.Normal, Margin = new Thickness(0, 0, 0, 10),
        };
        var status = Ui.Hint("");
        var email = new Button { Content = L.T("fb.email"), MinWidth = 120, IsDefault = true, Background = Ui.Accent, Foreground = Brushes.White, Margin = new Thickness(0, 0, 8, 0), Padding = new Thickness(10, 4, 10, 4) };
        var gh = new Button { Content = L.T("fb.github"), Margin = new Thickness(0, 0, 8, 0), Padding = new Thickness(10, 4, 10, 4) };
        var copy = new Button { Content = L.T("fb.copy"), Margin = new Thickness(0, 0, 8, 0), Padding = new Thickness(10, 4, 10, 4) };
        var close = new Button { Content = L.T("fb.close"), IsCancel = true, MinWidth = 80, Padding = new Thickness(10, 4, 10, 4) };

        var panel = new StackPanel { Margin = new Thickness(18) };
        panel.Children.Add(new TextBlock { Text = L.T("fb.title"), FontSize = 17, FontWeight = FontWeights.SemiBold, Foreground = Ui.Ink, Margin = new Thickness(0, 0, 0, 10) });
        if (org) panel.Children.Add(Para(L.T("fb.org")));
        else
        {
            panel.Children.Add(Para(L.T("fb.intro")));
            panel.Children.Add(Para(L.T("fb.privacy"), bold: true));
            panel.Children.Add(Para(L.T("fb.questions")));
        }
        panel.Children.Add(org ? Ui.Row(email, copy) : Ui.Row(email, gh, copy));
        panel.Children.Add(new TextBlock { Text = L.T("fb.address", ("address", address)), Foreground = Ui.Soft, TextWrapping = TextWrapping.Wrap, MaxWidth = 460, Margin = new Thickness(0, 10, 0, 4) });
        panel.Children.Add(status);
        panel.Children.Add(new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(0, 8, 0, 0), Children = { close } });

        var window = new Window
        {
            Title = L.T("fb.title"), Owner = this, SizeToContent = SizeToContent.WidthAndHeight, ResizeMode = ResizeMode.NoResize,
            WindowStartupLocation = WindowStartupLocation.CenterOwner, Background = Ui.Brush("#F0F4F8"), Content = panel,
        };
        email.Click += (_, _) => { if (!OpenLink(mailto)) status.Text = L.T("fb.openFailed", ("address", address)); };
        gh.Click += (_, _) => { if (!OpenLink(github)) status.Text = L.T("fb.openFailed", ("address", address)); };
        copy.Click += (_, _) =>
        {
            try { Clipboard.SetText(address); status.Text = L.T("fb.copied"); }
            catch (Exception) { /* pano meşgulse adres zaten ekranda yazılı */ }
        };
        if (TestLog != null) { TestLog("feedback " + (org ? "org " : "") + mailto[..Math.Min(mailto.Length, 60)]); return; }
        window.ShowDialog();
    }
}
