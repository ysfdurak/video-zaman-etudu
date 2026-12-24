# Video Zaman Etüdü: kurumda kurulum (Windows)

.NET (WPF) masaüstü uygulaması, Windows 10/11 x64; .NET çalışma ortamı paketle gelir. Sunucu, veritabanı ya da internet bağlantısı gerekmez; veri kullanıcının bilgisayarında kalır.

> **Kısaca:** [Sürümler](https://github.com/ysfdurak/video-zaman-etudu/releases) sayfasından `VideoZamanEtudu_Windows_x64.zip` (kurulumsuz, klasörü kopyalamak yeter) indirin,
> özetini doğrulayın, aşağıdaki sessiz kurulum komutuyla ya da Intune/SCCM ile dağıtın.

## 1. İndirip doğrulayın

```powershell
Get-FileHash .\VideoZamanEtudu_Windows_x64.zip -Algorithm SHA256
```

## 2. Tek bilgisayar

İndirilen dosyayı çalıştırın (ya da zip'i açıp `.exe`'yi başlatın). Kod imzası olmadığı için Windows SmartScreen
"Tanınmayan yayımcı" uyarısı verebilir: **Ek bilgi → Yine de çalıştır**. Kurumda bu uyarı yerine aşağıdaki yöntemle
özetine güvenerek izin verin.

Program her Windows oturumunda tek pencerede açılır (v2.7.0): ikinci açılış yeni pencere açmaz, açık pencereyi öne getirir.
Uzak masaüstü (RDS/Citrix) sunucusunda her kullanıcının oturumu ayrıdır; kullanıcılar birbirini engellemez.

## 3. Kurumsal dağıtım (Intune, SCCM, GPO)

```powershell
Expand-Archive VideoZamanEtudu_Windows_x64.zip -DestinationPath "C:\Program Files\VideoZamanEtudu"
# kısayol: "C:\Program Files\VideoZamanEtudu\VideoZamanEtudu.exe"
```

| Yöntem | Not |
|---|---|
| **Intune (Win32 uygulama)** | Paketi `IntuneWinAppUtil.exe -c <klasör> -s <dosya> -o <çıktı>` ile `.intunewin` yapın; yükleme komutu yukarıdaki satır, kaldırma `Remove-Item -Recurse "C:\Program Files\VideoZamanEtudu"`. Algılama kuralı: program dosyasının varlığı. |
| **SCCM / MECM** | Aynı komutlarla "Uygulama"; algılama: dosya varlığı ve sürüm. |
| **GPO** | Başlangıç betiğiyle zip'i ağ paylaşımından kopyalayın; masaüstü kısayolunu Tercihler → Kısayollar ile verin. |
| **AppLocker / WDAC** | Kod imzası yok: kuralı **dosya özetiyle** (SHA256) yazın; her yeni sürümde güncelleyin. |

## 4. BT için: veri nerede, dışarıya ne gider?

| Soru | Cevap |
|---|---|
| Veri nerede? | `%LOCALAPPDATA%\VideoZamanEtudu` (etüt dosyaları ve ayarlar); videolar kullanıcının seçtiği yerde kalır |
| Dışarıya ne gider? | Hiçbir veri. Kullanım ölçümü ya da sayaç yok. Yeni sürüm denetimi isteğe bağlıdır: kullanıcı ekrandaki soruya "Evet" demeden (ya da elle istemeden) ağ bağlantısı kurulmaz; izinle haftada bir `api.github.com`'dan yalnız son sürümün numarası **okunur** (etüt, video gönderilmez). Tümüyle kapatmak için `VideoZamanEtudu.exe` yanına `guncelleme.json` → `{"kapali": true}` koyun; soru, düğme ve denetim kalkar. |
| Güncelleme? | Kendiliğinden güncellenmez. Yeni sürüm aynı yolla dağıtılır; kullanıcı verisi korunur. |
| Yönetici hakkı? | Program Files'a kopyalamak için gerekir; kullanıcı klasörüne kopyalanırsa gerekmez. |

## 5. Kullanıyorsanız haber verin (isteğe bağlı)

Kurumunuzda kullanıyorsanız [bir e-posta](mailto:iletisim@ysfdurak.com?subject=Video%20Zaman%20Etüdü%20kurumda%20kullan%C4%B1l%C4%B1yor)
bizi sevindirir ve güvenlik güncellemelerinden haberdar olmanızı sağlar. Uygulama kendiliğinden bildirim göndermez.

## 6. Lisans

PolyForm Shield 1.0.0: kişisel, okul ve kurum içi kullanım ücretsizdir ve izin gerektirmez; satış ve rakip ürün yazılı
izne bağlıdır (`LICENSE.md`).

---

## English summary

Video Zaman Etüdü is a Windows desktop app; no server, database or internet connection needed, data stays on the PC
(`%LOCALAPPDATA%\VideoZamanEtudu`). Download from [Releases](https://github.com/ysfdurak/video-zaman-etudu/releases), verify the SHA256,
then deploy with the silent command above (Intune Win32 app, SCCM or GPO). The app is not code-signed: allow it by
file hash (AppLocker/WDAC). It sends no data out (no analytics). The weekly new-version check is opt-in: without the user's
"Yes" there is no network connection; with it, only the latest version number is read from api.github.com (studies, videos are never sent).
To remove it, put `guncelleme.json` with `{"kapali": true}` next to `VideoZamanEtudu.exe`. Licence: PolyForm Shield 1.0.0 (free for
personal, school and internal use).
