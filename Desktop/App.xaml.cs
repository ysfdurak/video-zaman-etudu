using System.Threading;
using System.Windows;

namespace VideoZamanEtudu;

public partial class App : Application
{
    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        // Öz-deneme (CI): VideoZamanEtudu.exe --self-test <demo klasörü> <çıktı klasörü>
        if (e.Args.Length >= 3 && e.Args[0] == "--self-test")
        {
            ShutdownMode = ShutdownMode.OnExplicitShutdown;
            int code = SelfTest.Run(e.Args[1], e.Args[2]);
            Shutdown(code);
            return;
        }
        // Kullanıcı kararı (19 Aralık 2026): tek pencere. İkinci açılış yeni pencere açmaz, ilk pencereyi öne getirip kapanır;
        // iki pencere aynı etüdü açıp birbirinin kaydını ezemez. CI: windows.yml › "Tek pencere" adımı.
        if (!TekOrnek.Al())
        {
            TekOrnek.IlkiniOneGetir();
            Shutdown(TekOrnek.IkinciCikisKodu);
            return;
        }
        DispatcherUnhandledException += (_, args) =>
        {
            args.Handled = true;
            ShowError(args.Exception);
        };
        try
        {
            var window = new MainWindow();
            MainWindow = window;
            window.Show();
            TekOrnek.Dinle(() => Dispatcher.InvokeAsync(() =>
            {
                if (MainWindow is not { } w) return;
                if (w.WindowState == WindowState.Minimized) w.WindowState = WindowState.Normal;
                w.Show();
                w.Activate();
                w.Topmost = true;   // Windows odak çalmayı engeller; kısa süre en üste alıp bırakmak pencereyi görünür kılar
                w.Topmost = false;
                w.Focus();
            }));
        }
        catch (Exception ex)
        {
            ShowError(ex);
            Shutdown(1);
        }
    }

    /// <summary>Ham .NET mesajı yerine ne yapılacağını söyler; ayrıntı en altta kalır.</summary>
    internal static void ShowError(Exception ex)
    {
        var root = ex;
        while (root.InnerException != null && root is System.Reflection.TargetInvocationException or TypeInitializationException) root = root.InnerException;
        bool missing = root is System.IO.FileNotFoundException or System.IO.FileLoadException or DllNotFoundException or BadImageFormatException;
        string advice = missing
            ? "Uygulamanın yanındaki dosyalardan biri bulunamadı. ZIP'in içinden çalıştırıyorsanız önce ZIP'e sağ tıklayıp \"Tümünü ayıkla\" deyin ve ayıklanan klasördeki VideoZamanEtudu.exe dosyasını açın.\n\n" +
              "A file next to the application is missing. If you are running it from inside the ZIP, right-click the ZIP, choose \"Extract all\" and open VideoZamanEtudu.exe in the extracted folder."
            : "Beklenmeyen bir hata oluştu. Etütleriniz bu bilgisayarda kayıtlı kalır; uygulamayı yeniden açın. Sorun sürerse aşağıdaki ayrıntıyı bildirin.\n\n" +
              "An unexpected error occurred. Your studies stay saved on this computer; reopen the application. If it keeps happening, report the detail below.";
        MessageBox.Show(advice + "\n\n" + root.GetType().Name + ": " + root.Message, "Video İş Etüdü", MessageBoxButton.OK, MessageBoxImage.Error);
    }
}

/// <summary>
/// Tek örnek: kullanıcı oturumu başına bir Video İş Etüdü penceresi. Adlandırılmış mutex ilk açılışta alınır; ikinci açılış
/// adlandırılmış olayı tetikleyip kapanır, ilk pencere olayı duyunca öne gelir. "Local\" öneki oturuma özeldir
/// (aynı bilgisayardaki başka kullanıcı kendi penceresini açabilir).
/// </summary>
internal static class TekOrnek
{
    private const string MutexAdi = @"Local\VideoZamanEtudu.TekPencere", OlayAdi = @"Local\VideoZamanEtudu.OneGetir";
    /// <summary>İkinci açılışın çıkış kodu (CI bunu bekler).</summary>
    internal const int IkinciCikisKodu = 3;
    private static Mutex? mutex;
    private static EventWaitHandle? olay;

    internal static bool Al()
    {
        mutex = new Mutex(true, MutexAdi, out bool yeni);
        if (!yeni) { mutex.Dispose(); mutex = null; }
        return yeni;
    }

    internal static void IlkiniOneGetir()
    {
        try { if (EventWaitHandle.TryOpenExisting(OlayAdi, out var e)) using (e) e.Set(); }
        catch (Exception) { /* ilk pencere kapanmak üzere: öne getirecek pencere yok */ }
    }

    internal static void Dinle(Action oneGetir)
    {
        olay = new EventWaitHandle(false, EventResetMode.AutoReset, OlayAdi);
        ThreadPool.RegisterWaitForSingleObject(olay, (_, _) => oneGetir(), null, Timeout.Infinite, executeOnlyOnce: false);
    }
}
