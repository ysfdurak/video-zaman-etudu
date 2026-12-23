using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace VideoZamanEtudu;

/// <summary>
/// Video oynatıcı. Önce Windows'un tarayıcı bileşeni (WebView2, Edge'in motoru) kullanılır; bileşen yoksa ya da dosyayı
/// tanımıyorsa (WMV, AVI) Windows Media Player'a dayanan MediaElement denenir.
///
/// Neden: MediaElement, Windows Media Player hiç kurulmamış ya da ilk açılışı tamamlanmamış bilgisayarda videoyu açamıyor;
/// sessiz videoda "açıldı" da "açılamadı" da demiyor ve program "Video açılıyor…" yazısında kalıyordu (23 Aralık 2026,
/// gerçek bilgisayarda deneme). Bu yüzden her iki yolda da süre sınırı vardır: sonuç gelmezse hata söylenir.
/// </summary>
internal sealed class VideoOynatici : Decorator
{
    internal static readonly TimeSpan AcilisSiniri = TimeSpan.FromSeconds(12);

    public event Action? Opened;
    public event Action? Ended;
    /// <summary>Teknik ayrıntı (dosya biçimi, hata kodu); kullanıcı iletisini ekran yazar.</summary>
    public event Action<string>? Failed;

    /// <summary>"web", "windows" ya da açık video yoksa boş.</summary>
    public string Engine { get; private set; } = "";
    public bool HasSource => path is not null;
    public int VideoWidth { get; private set; }
    /// <summary>Süre okunamadıysa 0.</summary>
    public double DurationMs { get; private set; }

    private readonly bool muted;
    private readonly DispatcherTimer sinir = new() { Interval = AcilisSiniri };
    private readonly Stopwatch saat = new();
    private WebView2? web;
    private bool webReady, webBroken;
    private MediaElement? media;
    private string? path;
    private int opening;          // kaçıncı açılış: eski videodan geç gelen ileti yok sayılır
    private bool opened, playing;
    private double lastMs, rate = 1;
    private int seekSent, seekDone;
    private bool playWhenOpen;

    public VideoOynatici(bool muted = false)
    {
        this.muted = muted;
        sinir.Tick += (_, _) => { sinir.Stop(); EngineFailed("zaman aşımı / timeout"); };
    }

    public void Open(string file)
    {
        Close();
        path = file;
        if (webBroken) OpenMedia(); else _ = OpenWeb();
    }

    public void Close()
    {
        opening++;
        sinir.Stop();
        path = null;
        Engine = "";
        opened = playing = playWhenOpen = false;
        VideoWidth = 0;
        DurationMs = lastMs = 0;
        seekSent = seekDone = 0;
        saat.Reset();
        if (webReady) Send(new { c = "close", n = opening });
        if (media is not null) { media.Close(); media.Source = null; }
    }

    /// <summary>Pencere kapanırken tarayıcı bileşenini bırakır.</summary>
    public void Dispose()
    {
        Close();
        webReady = false;
        webBroken = true;
        web?.Dispose();
        web = null;
    }

    public void Play()
    {
        if (!opened) { playWhenOpen = path is not null; return; }
        if (Engine == "windows") { media!.SpeedRatio = rate; media.Play(); playing = true; return; }
        lastMs = PositionMs;
        playing = true;
        saat.Restart();
        Send(new { c = "play", r = rate });
    }

    public void Pause()
    {
        playWhenOpen = false;
        if (!opened) return;
        if (Engine == "windows") { media!.Pause(); playing = false; return; }
        lastMs = PositionMs;
        playing = false;
        Send(new { c = "pause" });
    }

    /// <summary>Sondaki videoyu yeniden oynatılabilir yapar. Tarayıcı motorunda duraklatmak yeter; MediaElement Stop ister.</summary>
    public void Stop()
    {
        if (opened && Engine == "windows") { media!.Stop(); playing = false; } else Pause();
    }

    public double SpeedRatio
    {
        set
        {
            if (opened && Engine == "web" && playing) { lastMs = PositionMs; saat.Restart(); Send(new { c = "rate", r = value }); }
            rate = value;
            if (opened && Engine == "windows") media!.SpeedRatio = value;
        }
    }

    /// <summary>Tarayıcı motoru konumu her karede bildirir; iki bildirim arası saatle tamamlanır.</summary>
    public double PositionMs
    {
        get
        {
            if (Engine == "windows") return media!.Position.TotalMilliseconds;
            double at = playing && seekDone == seekSent ? lastMs + saat.Elapsed.TotalMilliseconds * rate : lastMs;
            return DurationMs > 0 ? Math.Min(at, DurationMs) : at;
        }
        set
        {
            if (!opened) return;
            if (Engine == "windows") { media!.Position = TimeSpan.FromMilliseconds(value); return; }
            lastMs = Math.Max(0, value);
            saat.Restart();
            Send(new { c = "seek", t = lastMs / 1000, s = ++seekSent });
        }
    }

    // ------------------------------------------------------------ tarayıcı motoru

    private async Task OpenWeb()
    {
        try
        {
            if (web is null)
            {
                // Devre dışı pencere fareyi ve klavyeyi almaz: kısayollar (Boşluk, Enter, oklar) programda kalır.
                web = new WebView2 { IsEnabled = false, DefaultBackgroundColor = System.Drawing.Color.Black };
                Child = web;
                var env = await WebMotoru.Ortam();
                if (env is null) throw new InvalidOperationException("WebView2");
                // Ekranda görünene kadar beklenebilir (ör. Hazırlık sekmesi açıkken); süre sınırı bu yüzden sonra başlar.
                await web.EnsureCoreWebView2Async(env);
                WebMotoru.Ayarla(web.CoreWebView2);
                web.CoreWebView2.WebMessageReceived += (_, e) => OnMessage(e.WebMessageAsJson);
                web.CoreWebView2.ProcessFailed += (_, _) => { webReady = false; webBroken = true; if (path is not null) { opened = false; EngineFailed("WebView2"); } };
                await WebMotoru.SayfayiAc(web.CoreWebView2);
                webReady = true;
            }
            else if (!webReady) return;   // ilk hazırlık sürüyor; bitince son seçilen video açılır
        }
        catch (Exception)
        {
            webBroken = true;
            if (path is not null) OpenMedia();
            return;
        }
        if (path is null) return;
        Child = web;
        Engine = "web";
        sinir.Start();
        Send(new { c = "open", u = new Uri(path).AbsoluteUri, m = muted, n = opening });
    }

    private void Send(object message)
    {
        if (web?.CoreWebView2 is { } core) core.PostWebMessageAsJson(JsonSerializer.Serialize(message));
    }

    private void OnMessage(string json)
    {
        using var doc = JsonDocument.Parse(json);
        var m = doc.RootElement;
        if (m.GetProperty("n").GetInt32() != opening || Engine != "web") return;
        string kind = m.GetProperty("k").GetString() ?? "";
        if (kind == "error") { EngineFailed(m.GetProperty("e").GetString() ?? ""); return; }
        seekDone = m.GetProperty("s").GetInt32();
        if (kind == "open")
        {
            VideoWidth = m.GetProperty("w").GetInt32();
            DurationMs = m.GetProperty("d").GetDouble() * 1000;
            // Sesi açılıp görüntüsü açılamayan dosya (ör. desteklenmeyen kodlama) öteki yolla denenir.
            if (VideoWidth == 0 && IsVideoFile(path!)) { EngineFailed("görüntü yok / no picture"); return; }
            Done();
            return;
        }
        if (seekDone == seekSent)
        {
            lastMs = m.GetProperty("t").GetDouble() * 1000;
            saat.Restart();
        }
        if (kind == "ended") { playing = false; lastMs = DurationMs; Ended?.Invoke(); }
    }

    // ------------------------------------------------------------ Windows Media (yedek yol)

    private void OpenMedia()
    {
        if (media is null)
        {
            // ScrubbingEnabled: duraklatılmışken konum değişince kare gösterilir.
            media = new MediaElement { LoadedBehavior = MediaState.Manual, UnloadedBehavior = MediaState.Manual, Stretch = Stretch.Uniform, ScrubbingEnabled = true, IsMuted = muted };
            media.MediaOpened += (_, _) =>
            {
                if (Engine != "windows" || opened) return;
                VideoWidth = media.NaturalVideoWidth;
                DurationMs = media.NaturalDuration.HasTimeSpan ? media.NaturalDuration.TimeSpan.TotalMilliseconds : 0;
                if (VideoWidth == 0 && IsVideoFile(path!)) { EngineFailed("görüntü yok / no picture"); return; }
                Done();
            };
            media.MediaFailed += (_, e) => { if (Engine == "windows") EngineFailed(e.ErrorException is { } ex ? $"0x{ex.HResult:X8}" : ""); };
            media.MediaEnded += (_, _) => { playing = false; Ended?.Invoke(); };
        }
        Child = media;
        Engine = "windows";
        sinir.Stop();
        sinir.Start();
        media.Source = new Uri(path!);
        media.Pause();
    }

    // ------------------------------------------------------------ ortak

    private void Done()
    {
        sinir.Stop();
        opened = true;
        bool play = playWhenOpen;
        playWhenOpen = false;
        Opened?.Invoke();
        if (play && opened) Play();
    }

    private string firstError = "";

    private void EngineFailed(string detail)
    {
        sinir.Stop();
        opened = playing = false;
        if (Engine == "web" && path is not null)
        {
            firstError = detail;
            Send(new { c = "close", n = opening });
            OpenMedia();
            return;
        }
        string all = string.Join(" · ", new[] { firstError, detail }.Where(x => x.Length > 0));
        firstError = "";
        Close();
        Failed?.Invoke(all);
    }

    internal static bool IsVideoFile(string file) =>
        System.IO.Path.GetExtension(file).ToLowerInvariant() is ".mp4" or ".m4v" or ".mov" or ".wmv" or ".avi" or ".mpg" or ".mpeg" or ".mkv" or ".webm";
}

/// <summary>WebView2 ortamı, oynatıcı sayfası ve ekranda görünmeden kare alma.</summary>
internal static class WebMotoru
{
    private static Task<CoreWebView2Environment?>? ortam;
    private static string Klasor => System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "VideoZamanEtudu", "oynatici");

    /// <summary>Bileşen yoksa null. Program internete çıkmaz: arka plan ağ işleri ve SmartScreen kapalıdır.</summary>
    internal static Task<CoreWebView2Environment?> Ortam() => ortam ??= Olustur();

    private static async Task<CoreWebView2Environment?> Olustur()
    {
        try
        {
            Directory.CreateDirectory(Klasor);
            await File.WriteAllTextAsync(System.IO.Path.Combine(Klasor, "oynatici.html"), Sayfa);
            // allow-file-access: sayfa da video da bu bilgisayardaki dosyadır; adım karesi alınabilsin diye gerekir.
            return await CoreWebView2Environment.CreateAsync(null, Klasor, new CoreWebView2EnvironmentOptions(
                "--allow-file-access-from-files --autoplay-policy=no-user-gesture-required --disable-background-networking " +
                "--disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-features=msSmartScreenProtection,CalculateNativeWinOcclusion"));
        }
        catch (Exception) { return null; }
    }

    internal static void Ayarla(CoreWebView2 core)
    {
        var s = core.Settings;
        s.AreDefaultContextMenusEnabled = s.AreDevToolsEnabled = s.IsStatusBarEnabled = s.IsZoomControlEnabled = false;
        s.AreBrowserAcceleratorKeysEnabled = false;
        // Yalnız kendi sayfası açılır.
        string own = new Uri(System.IO.Path.Combine(Klasor, "oynatici.html")).AbsoluteUri;
        core.NavigationStarting += (_, e) => { if (!string.Equals(e.Uri, own, StringComparison.OrdinalIgnoreCase)) e.Cancel = true; };
        core.NewWindowRequested += (_, e) => e.Handled = true;
    }

    internal static async Task SayfayiAc(CoreWebView2 core)
    {
        var loaded = new TaskCompletionSource<bool>();
        void Finished(object? _, CoreWebView2NavigationCompletedEventArgs e) => loaded.TrySetResult(e.IsSuccess);
        core.NavigationCompleted += Finished;
        core.Navigate(new Uri(System.IO.Path.Combine(Klasor, "oynatici.html")).AbsoluteUri);
        bool ok = await loaded.Task;
        core.NavigationCompleted -= Finished;
        if (!ok) throw new InvalidOperationException("WebView2");
    }

    /// <summary>
    /// Kareleri görünmeyen bir tarayıcı bileşeniyle alır (oynatıcının konumu değişmez). Bileşen yoksa ya da dosyayı
    /// açamıyorsa false döner; çağıran Windows Media yolunu dener.
    /// </summary>
    internal static bool Kareler(string path, IReadOnlyList<(string Name, long At)> frames, Dictionary<string, BitmapSource> result, int width, Action<Func<bool>, int> wait)
    {
        CoreWebView2Controller? controller = null;
        try
        {
            var env = Ortam();
            wait(() => env.IsCompleted, 10000);
            if (!env.IsCompleted || env.Result is null) return false;
            var making = env.Result.CreateCoreWebView2ControllerAsync(new IntPtr(-3));   // HWND_MESSAGE: ekranda görünmez
            wait(() => making.IsCompleted, 10000);
            if (!making.IsCompletedSuccessfully) return false;
            controller = making.Result;
            controller.Bounds = new System.Drawing.Rectangle(0, 0, 640, 360);
            Ayarla(controller.CoreWebView2);
            string kind = "", data = "";
            controller.CoreWebView2.WebMessageReceived += (_, e) =>
            {
                using var doc = JsonDocument.Parse(e.WebMessageAsJson);
                string k = doc.RootElement.GetProperty("k").GetString() ?? "";
                if (k is not ("open" or "error" or "frame")) return;
                if (k == "open" && doc.RootElement.GetProperty("w").GetInt32() == 0) k = "error";
                if (k == "frame") data = doc.RootElement.GetProperty("data").GetString() ?? "";
                kind = k;
            };
            var page = SayfayiAc(controller.CoreWebView2);
            wait(() => page.IsCompleted, 10000);
            if (!page.IsCompletedSuccessfully) return false;
            controller.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new { c = "open", u = new Uri(path).AbsoluteUri, m = true, n = 1 }));
            wait(() => kind.Length > 0, 10000);
            if (kind != "open") return false;
            foreach (var (name, at) in frames)
            {
                kind = data = "";
                controller.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new { c = "frame", t = at / 1000d, w = width }));
                wait(() => kind.Length > 0, 5000);
                int comma = data.IndexOf(',');
                if (kind != "frame" || comma < 0) return false;
                using var bytes = new MemoryStream(Convert.FromBase64String(data[(comma + 1)..]));
                var image = new BitmapImage();
                image.BeginInit();
                image.CacheOption = BitmapCacheOption.OnLoad;
                image.StreamSource = bytes;
                image.EndInit();
                image.Freeze();
                result[name] = image;
            }
            return true;
        }
        catch (Exception) { return false; }
        finally { controller?.Close(); }
    }

    private const string Sayfa = """
        <!doctype html><html><head><meta charset="utf-8"><title>Video</title>
        <style>html,body{margin:0;height:100%;background:#000;overflow:hidden}video{width:100%;height:100%;object-fit:contain;display:block}</style></head>
        <body><video id="v" preload="auto" playsinline disablepictureinpicture></video>
        <script>
        const v = document.getElementById('v'), h = window.chrome.webview;
        let n = 0, want = 0, done = 0, isOpen = false, frame = null;
        const say = (k, more) => h.postMessage(Object.assign({ k, n, t: v.currentTime || 0, s: done }, more || {}));
        const failed = text => { if (n && v.src) say('error', { e: text }); };
        h.addEventListener('message', ({ data: m }) => {
          if (m.c === 'open') { n = m.n; want = done = 0; isOpen = false; v.muted = m.m; v.src = m.u; v.load(); }
          else if (m.c === 'close') { v.pause(); isOpen = false; v.removeAttribute('src'); v.load(); n = m.n; }
          else if (m.c === 'play') { v.playbackRate = m.r; v.play().catch(e => { if (e.name !== 'AbortError') failed(e.name); }); }
          else if (m.c === 'pause') v.pause();
          else if (m.c === 'rate') v.playbackRate = m.r;
          else if (m.c === 'seek') { want = m.s; v.currentTime = m.t; }
          else if (m.c === 'frame') { frame = m; v.currentTime = m.t; }
        });
        v.addEventListener('loadeddata', () => {
          if (isOpen) return;
          isOpen = true;
          say('open', { w: v.videoWidth, d: Number.isFinite(v.duration) ? v.duration : 0 });
        });
        v.addEventListener('error', () => failed(v.error ? 'MEDIA_ERR ' + v.error.code : 'MEDIA_ERR'));
        v.addEventListener('seeked', () => {
          done = want;
          say('t');
          if (!frame) return;
          const c = document.createElement('canvas'), w = frame.w;
          frame = null;
          c.width = w; c.height = Math.max(1, Math.round(w * v.videoHeight / v.videoWidth));
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
          say('frame', { data: c.toDataURL('image/jpeg', 0.92) });
        });
        v.addEventListener('pause', () => { if (isOpen && !v.ended) say('t'); });
        v.addEventListener('timeupdate', () => { if (isOpen) say('t'); });
        v.addEventListener('ended', () => say('ended'));
        const tick = () => { if (isOpen && !v.paused) say('t'); requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
        </script></body></html>
        """;
}
